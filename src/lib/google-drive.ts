import { useState, useEffect, useCallback } from "react";
import { getActiveUserId } from "./userPrivateState";
import { saveLocalFile } from "./file-store";
import { connectGoogleWorkspace, getWorkspaceAccessToken } from "./workspaceAuth";
import firebaseConfig from "../../firebase-applet-config.json";

export const GOOGLE_DRIVE_SCOPE =
  "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly";
export const ATHENEUM_VAULT_FOLDER = "Atheneum";
export const KAMIMO_VAULT_SNAPSHOT_NAME = "kamimo-user-vault.json";

export interface GoogleDriveAccountInfo {
  displayName?: string;
  emailAddress?: string;
  photoLink?: string;
  storageLimit?: string;
  storageUsage?: string;
}

export interface GoogleDriveFileResult {
  id: string;
  name: string;
  webViewLink: string;
  webContentLink?: string;
  size?: string;
  mimeType?: string;
}

export interface GoogleDriveStatus {
  isConnected: boolean;
  activeProvider: "atheneum" | "google_drive";
  isLoading: boolean;
  folderId: string | null;
  folderName: string;
  folderWebViewLink: string | null;
  account: GoogleDriveAccountInfo | null;
  storageLimit: number | null;
  storageUsage: number | null;
  isFull: boolean;
  quotaWarning: string | null;
  error: string | null;
}

function getStorageKeys(userId: string) {
  return {
    folderKey: `atheneum_gdrive_vault_id_${userId}`,
    folderLinkKey: `atheneum_gdrive_vault_link_${userId}`,
    accountKey: `atheneum_gdrive_account_${userId}`,
    metaKey: `atheneum_gdrive_meta_${userId}`,
  };
}

interface LocalDriveMeta {
  connected: boolean;
  activeProvider: "atheneum" | "google_drive";
  folderId: string | null;
  folderName: string;
  folderWebLink: string | null;
  accountEmail: string | null;
  storageLimit: number | null;
  storageUsage: number | null;
  connectedAt: string | null;
}

function readLocalDriveMeta(userId: string): LocalDriveMeta | null {
  if (typeof window === "undefined") return null;
  const keys = getStorageKeys(userId);
  try {
    const raw = localStorage.getItem(keys.metaKey);
    if (raw) {
      return JSON.parse(raw) as LocalDriveMeta;
    }
    const folderId = localStorage.getItem(keys.folderKey);
    const folderWebLink = localStorage.getItem(keys.folderLinkKey);
    const accountRaw = localStorage.getItem(keys.accountKey);
    const account = accountRaw ? (JSON.parse(accountRaw) as GoogleDriveAccountInfo) : null;
    if (folderId || account?.emailAddress) {
      return {
        connected: true,
        activeProvider: "google_drive",
        folderId,
        folderName: ATHENEUM_VAULT_FOLDER,
        folderWebLink,
        accountEmail: account?.emailAddress || null,
        storageLimit: account?.storageLimit ? Number(account.storageLimit) : null,
        storageUsage: account?.storageUsage ? Number(account.storageUsage) : null,
        connectedAt: null,
      };
    }
  } catch {
    // ignore malformed local cache
  }
  return null;
}

function writeLocalDriveMeta(userId: string, meta: LocalDriveMeta | null): void {
  if (typeof window === "undefined") return;
  const keys = getStorageKeys(userId);
  try {
    if (!meta) {
      localStorage.removeItem(keys.metaKey);
    } else {
      localStorage.setItem(keys.metaKey, JSON.stringify(meta));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function getLocalActiveStorageProvider(userId?: string): "atheneum" | "google_drive" {
  const uid = userId || getActiveUserId();
  const meta = readLocalDriveMeta(uid);
  if (meta?.connected && meta.activeProvider === "google_drive") {
    return "google_drive";
  }
  return "atheneum";
}

export function isGoogleDriveConnectedLocally(userId?: string): boolean {
  const uid = userId || getActiveUserId();
  const meta = readLocalDriveMeta(uid);
  return Boolean(meta?.connected);
}

function computeDriveQuotaStatus(
  limit: number | null,
  usage: number | null,
): { isFull: boolean; quotaWarning: string | null } {
  if (!limit || usage === null || usage === undefined) {
    return { isFull: false, quotaWarning: null };
  }
  const remainingBytes = limit - usage;
  const usagePercent = Math.round((usage / limit) * 100);
  if (remainingBytes <= 0 || usagePercent >= 100) {
    return {
      isFull: true,
      quotaWarning:
        "Your Google Drive storage is full. Free up space in Google Drive or keep saving on your PC.",
    };
  }
  if (usagePercent >= 90) {
    return {
      isFull: false,
      quotaWarning: `Your Google Drive storage is ${usagePercent}% full (${Math.round(remainingBytes / (1024 * 1024))} MB remaining).`,
    };
  }
  return { isFull: false, quotaWarning: null };
}

// In-memory token cache keyed by userId (never persisted to localStorage or database)
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

export function getGoogleClientId(): string {
  const envId =
    (import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string | undefined) ||
    (firebaseConfig as { oAuthClientId?: string })?.oAuthClientId ||
    (typeof window !== "undefined" &&
      (window as unknown as { __GOOGLE_CLIENT_ID?: string }).__GOOGLE_CLIENT_ID) ||
    "";
  return envId.trim();
}

export function loadGoogleGsiScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Window is not available"));
      return;
    }

    if (
      (window as unknown as { google?: { accounts?: { oauth2?: unknown } } }).google?.accounts
        ?.oauth2
    ) {
      resolve();
      return;
    }

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error("Failed to load Google Identity script")),
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Google Identity Services"));
    document.head.appendChild(script);
  });
}

function sanitizeDriveErrorMessage(raw: string): string {
  return String(raw || "")
    .replace(/ya29\.[A-Za-z0-9\-_]+/g, "[REDACTED_GOOGLE_TOKEN]")
    .replace(/1\/\/[A-Za-z0-9\-_]+/g, "[REDACTED_GOOGLE_REFRESH]")
    .replace(/(Bearer\s+)[A-Za-z0-9\-_.~+/]+=*/gi, "$1[REDACTED]")
    .replace(
      /(["']?(?:access_token|refresh_token|client_secret|authorization)["']?\s*[:=]\s*["']?)[^"',\s}]+(["']?)/gi,
      "$1[REDACTED]$2",
    )
    .slice(0, 400);
}

export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  url?: string;
}

export function loadGooglePickerScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Window is not available"));
      return;
    }

    const w = window as unknown as {
      gapi?: { load: (lib: string, cb: () => void) => void };
      google?: { picker?: unknown };
    };

    if (w.google?.picker) {
      resolve();
      return;
    }

    const loadPickerModule = () => {
      if (!w.gapi?.load) {
        reject(new Error("Google API client failed to initialize."));
        return;
      }
      w.gapi.load("picker", () => {
        if (w.google?.picker) {
          resolve();
        } else {
          reject(new Error("Google Picker module did not load."));
        }
      });
    };

    if (w.gapi?.load) {
      loadPickerModule();
      return;
    }

    const existing = document.querySelector('script[src="https://apis.google.com/js/api.js"]');
    if (existing) {
      existing.addEventListener("load", loadPickerModule);
      existing.addEventListener("error", () =>
        reject(new Error("Failed to load Google API script.")),
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.defer = true;
    script.onload = loadPickerModule;
    script.onerror = () => reject(new Error("Failed to load Google Picker API script."));
    document.head.appendChild(script);
  });
}

export async function openGoogleDrivePicker(options: {
  token: string;
  developerKey?: string;
  multiSelect?: boolean;
}): Promise<PickedDriveFile[]> {
  await loadGooglePickerScript();

  const apiKey =
    options.developerKey?.trim() ||
    (import.meta.env["VITE_GOOGLE_PICKER_API_KEY"] as string | undefined)?.trim() ||
    (import.meta.env["VITE_GOOGLE_API_KEY"] as string | undefined)?.trim() ||
    "";

  const clientId = getGoogleClientId();
  const appId = clientId.includes("-") ? clientId.split("-")[0] : "";

  type PickerDoc = {
    id: string;
    name?: string;
    mimeType?: string;
    sizeBytes?: number;
    url?: string;
  };

  type PickerWindow = {
    google: {
      picker: {
        Action: { PICKED: string; CANCEL: string };
        ViewId: { DOCS: string };
        Feature: { MULTISELECT_ENABLED: string };
        DocsView: new (viewId: string) => {
          setIncludeFolders: (v: boolean) => unknown;
          setSelectFolderEnabled: (v: boolean) => unknown;
        };
        PickerBuilder: new () => {
          setOAuthToken: (t: string) => unknown;
          addView: (v: unknown) => unknown;
          setDeveloperKey: (k: string) => unknown;
          setAppId: (id: string) => unknown;
          enableFeature: (f: string) => unknown;
          setTitle: (t: string) => unknown;
          setCallback: (cb: (data: { action: string; docs?: PickerDoc[] }) => void) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
      };
    };
  };

  const pickerNs = (window as unknown as PickerWindow).google.picker;

  return new Promise((resolve, reject) => {
    try {
      const view = new pickerNs.DocsView(pickerNs.ViewId.DOCS);
      view.setIncludeFolders(false);
      view.setSelectFolderEnabled(false);

      const builder = new pickerNs.PickerBuilder();
      builder.setOAuthToken(options.token);
      builder.addView(view);
      builder.setTitle("Select study files from Google Drive");
      if (appId) builder.setAppId(appId);
      if (apiKey) builder.setDeveloperKey(apiKey);
      if (options.multiSelect !== false) {
        builder.enableFeature(pickerNs.Feature.MULTISELECT_ENABLED);
      }

      builder.setCallback((data) => {
        if (data.action === pickerNs.Action.PICKED) {
          const picked: PickedDriveFile[] = (data.docs || []).map((d) => ({
            id: d.id,
            name: d.name || "Google Drive File",
            mimeType: d.mimeType,
            sizeBytes: d.sizeBytes ? Number(d.sizeBytes) : undefined,
            url: d.url || `https://drive.google.com/file/d/${d.id}/view`,
          }));
          resolve(picked);
        } else if (data.action === pickerNs.Action.CANCEL) {
          resolve([]);
        }
      });

      const picker = builder.build();
      picker.setVisible(true);
    } catch (err) {
      reject(
        new Error(
          err instanceof Error ? sanitizeDriveErrorMessage(err.message) : "Google Picker failed",
        ),
      );
    }
  });
}

export async function getActiveDriveToken(userId?: string): Promise<string | null> {
  const uid = userId || getActiveUserId();
  const cached = tokenCache.get(uid);
  if (cached && cached.expiresAt > Date.now() + 30000) {
    return cached.token;
  }
  const wsToken = getWorkspaceAccessToken();
  if (wsToken) {
    return wsToken;
  }
  return null;
}

export async function setDriveToken(
  token: string,
  expiresInSeconds = 3500,
  userId?: string,
): Promise<void> {
  const uid = userId || getActiveUserId();
  const expiresAt = Date.now() + expiresInSeconds * 1000;
  tokenCache.set(uid, { token, expiresAt });
}

export async function clearDriveToken(userId?: string): Promise<void> {
  const uid = userId || getActiveUserId();
  tokenCache.delete(uid);
}

export function resetAllDriveRuntimeState(): void {
  tokenCache.clear();
}

export function extractGoogleDriveFileId(input?: string | null): string | null {
  const raw = (input || "").trim();
  if (!raw) return null;
  if (/^[A-Za-z0-9_-]{18,}$/.test(raw) && !raw.includes("/") && !raw.includes(".")) {
    return raw;
  }
  const filePathMatch = raw.match(
    /\/(?:file\/d|document\/d|spreadsheets\/d|presentation\/d)\/([A-Za-z0-9_-]+)/,
  );
  if (filePathMatch?.[1]) return filePathMatch[1];
  try {
    const u = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    const idParam = u.searchParams.get("id");
    if (idParam) return idParam;
  } catch {
    // ignore malformed URL
  }
  return null;
}

export interface DriveRemoteFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  parents?: string[];
  appProperties?: Record<string, string>;
}

interface GsiTokenResponse {
  access_token: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

export async function fetchGoogleDriveAccountInfo(
  token: string,
): Promise<GoogleDriveAccountInfo | null> {
  try {
    const res = await fetch(
      "https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink),storageQuota(limit,usage)",
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      user?: { displayName?: string; emailAddress?: string; photoLink?: string };
      storageQuota?: { limit?: string; usage?: string };
    };

    return {
      displayName: data.user?.displayName,
      emailAddress: data.user?.emailAddress,
      photoLink: data.user?.photoLink,
      storageLimit: data.storageQuota?.limit,
      storageUsage: data.storageQuota?.usage,
    };
  } catch {
    return null;
  }
}

export async function requestGoogleDriveToken(
  promptOption: "" | "consent" | "select_account" = "",
  userEmailHint?: string,
): Promise<string> {
  const uid = getActiveUserId();
  const active = await getActiveDriveToken(uid);
  if (active && !promptOption) {
    return active;
  }

  const clientId = getGoogleClientId();
  // Prefer Firebase Google Workspace sign-in when no standalone GIS client ID is configured
  if (!clientId) {
    const res = await connectGoogleWorkspace();
    await setDriveToken(res.accessToken, 3000, uid);
    const account = await fetchGoogleDriveAccountInfo(res.accessToken);
    if (account && typeof window !== "undefined") {
      const keys = getStorageKeys(uid);
      localStorage.setItem(keys.accountKey, JSON.stringify(account));
    }
    return res.accessToken;
  }

  await loadGoogleGsiScript();

  const google = (
    window as unknown as {
      google: {
        accounts: {
          oauth2: {
            initTokenClient: (config: unknown) => { requestAccessToken: (opts?: unknown) => void };
          };
        };
      };
    }
  ).google;

  if (!google?.accounts?.oauth2) {
    const res = await connectGoogleWorkspace();
    await setDriveToken(res.accessToken, 3000, uid);
    return res.accessToken;
  }

  return new Promise((resolve, reject) => {
    try {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_DRIVE_SCOPE,
        hint: userEmailHint,
        callback: async (response: GsiTokenResponse) => {
          if (response.error) {
            reject(new Error(response.error_description || response.error));
            return;
          }
          if (response.access_token) {
            const expiresIn = response.expires_in || 3500;
            await setDriveToken(response.access_token, expiresIn, uid);
            const account = await fetchGoogleDriveAccountInfo(response.access_token);
            if (account && typeof window !== "undefined") {
              const keys = getStorageKeys(uid);
              localStorage.setItem(keys.accountKey, JSON.stringify(account));
            }
            resolve(response.access_token);
          } else {
            reject(new Error("No access token returned from Google."));
          }
        },
        error_callback: (err: unknown) => {
          reject(new Error(err ? String(err) : "Google OAuth authorization failed"));
        },
      });

      const requestOptions: Record<string, unknown> = {};
      if (promptOption) requestOptions["prompt"] = promptOption;
      if (userEmailHint) requestOptions["hint"] = userEmailHint;

      client.requestAccessToken(
        Object.keys(requestOptions).length > 0 ? requestOptions : undefined,
      );
    } catch (err) {
      reject(err instanceof Error ? err : new Error("Failed to initialize Google token client"));
    }
  });
}

export async function ensureAtheneumVaultFolder(
  token: string,
): Promise<{ folderId: string; webViewLink: string }> {
  const uid = getActiveUserId();
  const keys = getStorageKeys(uid);

  let existingFolderId: string | null = null;
  try {
    existingFolderId = typeof window !== "undefined" ? localStorage.getItem(keys.folderKey) : null;
  } catch {
    existingFolderId = null;
  }

  if (existingFolderId) {
    try {
      const getRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingFolderId)}?fields=id,name,webViewLink,trashed`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (getRes.ok) {
        const folderData = (await getRes.json()) as {
          id: string;
          name: string;
          webViewLink?: string;
          trashed?: boolean;
        };
        if (!folderData.trashed) {
          const webViewLink =
            folderData.webViewLink || `https://drive.google.com/drive/folders/${folderData.id}`;
          if (typeof window !== "undefined") {
            localStorage.setItem(keys.folderKey, folderData.id);
            localStorage.setItem(keys.folderLinkKey, webViewLink);
          }
          return { folderId: folderData.id, webViewLink };
        }
      }
    } catch {
      // fall through
    }
  }

  const query = encodeURIComponent(
    `name = '${ATHENEUM_VAULT_FOLDER}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,webViewLink)&spaces=drive`;

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!listRes.ok) {
    const errorBody = await listRes.text();
    throw new Error(
      `Google Drive API error (${listRes.status}): ${sanitizeDriveErrorMessage(errorBody)}`,
    );
  }

  const listData = (await listRes.json()) as {
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  };

  let folderId: string | null = null;
  let webViewLink = "";

  if (listData.files && listData.files.length > 0 && listData.files[0]?.id) {
    folderId = listData.files[0].id;
    webViewLink =
      listData.files[0].webViewLink || `https://drive.google.com/drive/folders/${folderId}`;
  } else {
    const createRes = await fetch(
      "https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: ATHENEUM_VAULT_FOLDER,
          mimeType: "application/vnd.google-apps.folder",
          description: "Storage folder for Atheneum study materials and documents.",
        }),
      },
    );

    if (!createRes.ok) {
      const errorBody = await createRes.text();
      throw new Error(
        `Failed to create Atheneum folder in Google Drive: ${sanitizeDriveErrorMessage(errorBody)}`,
      );
    }

    const createdFolder = (await createRes.json()) as { id: string; webViewLink?: string };
    folderId = createdFolder.id;
    webViewLink = createdFolder.webViewLink || `https://drive.google.com/drive/folders/${folderId}`;
  }

  if (typeof window !== "undefined") {
    localStorage.setItem(keys.folderKey, folderId);
    localStorage.setItem(keys.folderLinkKey, webViewLink);
  }

  return { folderId, webViewLink };
}

export async function uploadFileToGoogleDrive(
  file: File,
  options?: { token?: string; folderId?: string },
): Promise<GoogleDriveFileResult> {
  const uid = getActiveUserId();
  const token =
    options?.token || (await getActiveDriveToken(uid)) || (await requestGoogleDriveToken());

  let folderId = options?.folderId;
  if (!folderId) {
    const vault = await ensureAtheneumVaultFolder(token);
    folderId = vault.folderId;
  }

  const metadata = {
    name: file.name,
    parents: [folderId],
    description: `Study document uploaded to Atheneum on ${new Date().toLocaleDateString()}`,
  };

  const boundary = "-------atheneum_vault_boundary_" + Date.now();
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody = new Blob(
    [
      delimiter,
      "Content-Type: application/json; charset=UTF-8\r\n\r\n",
      JSON.stringify(metadata),
      delimiter,
      `Content-Type: ${file.type || "application/octet-stream"}\r\n\r\n`,
      file,
      closeDelimiter,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  );

  const uploadUrl =
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,webContentLink,size,mimeType";

  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: multipartRequestBody,
  });

  if (!response.ok) {
    if (response.status === 401) {
      await clearDriveToken(uid);
      const freshToken = await requestGoogleDriveToken("select_account");
      return uploadFileToGoogleDrive(file, { token: freshToken, folderId });
    }
    const errorText = await response.text();
    throw new Error(
      `Personal Google Drive upload failed (${response.status}): ${sanitizeDriveErrorMessage(errorText)}`,
    );
  }

  const result = (await response.json()) as GoogleDriveFileResult;
  if (!result.webViewLink && result.id) {
    result.webViewLink = `https://drive.google.com/file/d/${result.id}/view`;
  }

  void saveLocalFile(result.webViewLink, file, file.name);
  void saveLocalFile(result.id, file, file.name);

  return result;
}

export async function verifySameGoogleUserDriveAccount(
  token: string,
  expectedUserEmail?: string | null,
): Promise<GoogleDriveAccountInfo> {
  const account = await fetchGoogleDriveAccountInfo(token);
  if (!account) {
    throw new Error(
      "Unable to verify Google Drive account identity. Please reconnect Google Drive.",
    );
  }
  const cleanExpected = expectedUserEmail?.trim().toLowerCase();
  const cleanActual = account.emailAddress?.trim().toLowerCase();
  if (cleanExpected && cleanActual && cleanExpected !== cleanActual) {
    throw new Error(
      `Google Drive is signed in as ${account.emailAddress}, which differs from your verified account (${expectedUserEmail}). Connect with ${expectedUserEmail} to access the same user's data.`,
    );
  }
  return account;
}

export async function listDriveVaultSnapshots(token: string): Promise<DriveRemoteFileItem[]> {
  const q = encodeURIComponent(
    `trashed = false and (name = '${KAMIMO_VAULT_SNAPSHOT_NAME}' or name = 'atheneum-vault-backup.json' or name contains 'atheneum-pc-backup-' or appProperties has { key='kamimoVault' and value='true' })`,
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=25&fields=files(id,name,mimeType,modifiedTime,size,webViewLink,parents,appProperties)&spaces=drive`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Could not list Drive backups (${res.status}): ${sanitizeDriveErrorMessage(errText)}`,
    );
  }
  const data = (await res.json()) as { files?: DriveRemoteFileItem[] };
  return data.files ?? [];
}

export async function listDriveFolderFiles(
  token: string,
  folderId: string,
): Promise<DriveRemoteFileItem[]> {
  const q = encodeURIComponent(
    `'${folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`,
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=100&fields=files(id,name,mimeType,modifiedTime,size,webViewLink,parents,appProperties)&spaces=drive`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Could not list Drive folder files (${res.status}): ${sanitizeDriveErrorMessage(errText)}`,
    );
  }
  const data = (await res.json()) as { files?: DriveRemoteFileItem[] };
  return data.files ?? [];
}

export async function downloadGoogleDriveFile(
  fileId: string,
  mimeType?: string,
  tokenOverride?: string,
): Promise<Blob> {
  const uid = getActiveUserId();
  const token =
    tokenOverride || (await getActiveDriveToken(uid)) || (await requestGoogleDriveToken());

  const isGoogleWorkspaceDoc = Boolean(mimeType?.startsWith("application/vnd.google-apps."));
  const downloadUrl = isGoogleWorkspaceDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=application/pdf`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;

  const res = await fetch(downloadUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401 && !tokenOverride) {
    await clearDriveToken(uid);
    const freshToken = await requestGoogleDriveToken("select_account");
    return downloadGoogleDriveFile(fileId, mimeType, freshToken);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Failed to download Drive file (${res.status}): ${sanitizeDriveErrorMessage(errText)}`,
    );
  }

  return await res.blob();
}

export async function upsertJsonSnapshotFileInDrive(params: {
  token: string;
  folderId: string;
  filename: string;
  jsonContent: string;
  existingFileId?: string;
  appProperties?: Record<string, string>;
}): Promise<GoogleDriveFileResult> {
  const metadata: Record<string, unknown> = {
    name: params.filename,
    mimeType: "application/json",
    description: `Kamimo scholar study vault snapshot updated ${new Date().toISOString()}`,
    ...(params.appProperties ? { appProperties: params.appProperties } : {}),
  };
  if (!params.existingFileId) {
    metadata["parents"] = [params.folderId];
  }

  const boundary = "-------kamimo_vault_json_" + Date.now();
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const body = new Blob(
    [
      delimiter,
      "Content-Type: application/json; charset=UTF-8\r\n\r\n",
      JSON.stringify(metadata),
      delimiter,
      "Content-Type: application/json; charset=UTF-8\r\n\r\n",
      params.jsonContent,
      closeDelimiter,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  );

  const endpoint = params.existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(params.existingFileId)}?uploadType=multipart&fields=id,name,webViewLink,size,mimeType`
    : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,size,mimeType";

  const response = await fetch(endpoint, {
    method: params.existingFileId ? "PATCH" : "POST",
    headers: { Authorization: `Bearer ${params.token}` },
    body,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to save vault snapshot to Google Drive (${response.status}): ${sanitizeDriveErrorMessage(errorText)}`,
    );
  }

  const result = (await response.json()) as GoogleDriveFileResult;
  if (!result.webViewLink && result.id) {
    result.webViewLink = `https://drive.google.com/file/d/${result.id}/view`;
  }
  return result;
}

export async function disconnectGoogleDrive(options?: {
  deleteDocuments?: boolean;
}): Promise<void> {
  const uid = getActiveUserId();
  const keys = getStorageKeys(uid);

  const activeToken = tokenCache.get(uid)?.token;
  if (activeToken) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(activeToken)}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
    } catch {
      // non-blocking revoke
    }
  }

  await clearDriveToken(uid);

  if (typeof window !== "undefined") {
    localStorage.removeItem(keys.folderKey);
    localStorage.removeItem(keys.folderLinkKey);
    localStorage.removeItem(keys.accountKey);
    writeLocalDriveMeta(uid, null);

    try {
      const docsKey = `atheneum_docs_${uid}`;
      const rawDocs = localStorage.getItem(docsKey);
      if (rawDocs) {
        const localDocs = JSON.parse(rawDocs) as Array<Record<string, unknown>>;
        if (Array.isArray(localDocs) && localDocs.length > 0 && options?.deleteDocuments) {
          const updatedDocs = localDocs.filter((d) => d["storage_provider"] !== "google_drive");
          localStorage.setItem(docsKey, JSON.stringify(updatedDocs));
        }
      }
    } catch {
      // ignore
    }
  }
}

export function useGoogleDrive() {
  const [status, setStatus] = useState<GoogleDriveStatus>({
    isConnected: false,
    activeProvider: "atheneum",
    isLoading: true,
    folderId: null,
    folderName: ATHENEUM_VAULT_FOLDER,
    folderWebViewLink: null,
    account: null,
    storageLimit: null,
    storageUsage: null,
    isFull: false,
    quotaWarning: null,
    error: null,
  });

  const checkConnection = useCallback(async () => {
    try {
      const uid = getActiveUserId();
      const localMeta = readLocalDriveMeta(uid);
      if (localMeta && localMeta.connected) {
        const quota = computeDriveQuotaStatus(localMeta.storageLimit, localMeta.storageUsage);
        setStatus({
          isConnected: true,
          activeProvider: localMeta.activeProvider || "google_drive",
          isLoading: false,
          folderId: localMeta.folderId,
          folderName: localMeta.folderName || ATHENEUM_VAULT_FOLDER,
          folderWebViewLink:
            localMeta.folderWebLink ||
            (localMeta.folderId
              ? `https://drive.google.com/drive/folders/${localMeta.folderId}`
              : null),
          account: localMeta.accountEmail
            ? {
                emailAddress: localMeta.accountEmail,
                storageLimit: localMeta.storageLimit ? String(localMeta.storageLimit) : undefined,
                storageUsage: localMeta.storageUsage ? String(localMeta.storageUsage) : undefined,
              }
            : null,
          storageLimit: localMeta.storageLimit,
          storageUsage: localMeta.storageUsage,
          isFull: quota.isFull,
          quotaWarning: quota.quotaWarning,
          error: null,
        });
        return;
      }

      setStatus({
        isConnected: false,
        activeProvider: "atheneum",
        isLoading: false,
        folderId: null,
        folderName: ATHENEUM_VAULT_FOLDER,
        folderWebViewLink: null,
        account: null,
        storageLimit: null,
        storageUsage: null,
        isFull: false,
        quotaWarning: null,
        error: null,
      });
    } catch {
      setStatus((prev) => ({ ...prev, isLoading: false }));
    }
  }, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  const connect = async (emailHint?: string) => {
    setStatus((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const uid = getActiveUserId();
      const token = await requestGoogleDriveToken("select_account", emailHint);
      const vault = await ensureAtheneumVaultFolder(token);
      const account = await fetchGoogleDriveAccountInfo(token);

      const storageLimit = account?.storageLimit ? Number(account.storageLimit) : null;
      const storageUsage = account?.storageUsage ? Number(account.storageUsage) : null;

      writeLocalDriveMeta(uid, {
        connected: true,
        activeProvider: "google_drive",
        folderId: vault.folderId,
        folderName: ATHENEUM_VAULT_FOLDER,
        folderWebLink: vault.webViewLink,
        accountEmail: account?.emailAddress || emailHint || null,
        storageLimit,
        storageUsage,
        connectedAt: new Date().toISOString(),
      });

      await checkConnection();
      return { ...vault, account };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Failed to connect Google Drive";
      setStatus((prev) => ({
        ...prev,
        isLoading: false,
        error: errorMsg,
      }));
      throw err;
    }
  };

  const switchProvider = async (provider: "atheneum" | "google_drive") => {
    setStatus((prev) => ({ ...prev, isLoading: true }));
    try {
      const uid = getActiveUserId();
      const localMeta = readLocalDriveMeta(uid);
      if (provider === "google_drive" && !localMeta?.connected && !status.isConnected) {
        throw new Error(
          "Please connect your Google Drive first before activating it as your storage option.",
        );
      }
      if (localMeta) {
        writeLocalDriveMeta(uid, { ...localMeta, activeProvider: provider });
      }
      await checkConnection();
    } finally {
      setStatus((prev) => ({ ...prev, isLoading: false }));
    }
  };

  const disconnect = async (options?: { deleteDocuments?: boolean }) => {
    setStatus((prev) => ({ ...prev, isLoading: true }));
    try {
      await disconnectGoogleDrive(options);
      await checkConnection();
    } finally {
      setStatus((prev) => ({ ...prev, isLoading: false }));
    }
  };

  return {
    ...status,
    connect,
    disconnect,
    switchProvider,
    refresh: checkConnection,
  };
}
