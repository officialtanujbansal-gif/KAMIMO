import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getActiveUserId } from "./userPrivateState";
import { saveLocalFile } from "./file-store";

export const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const ATHENEUM_VAULT_FOLDER = "Atheneum Vault";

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
  isLoading: boolean;
  folderId: string | null;
  folderName: string;
  folderWebViewLink: string | null;
  account: GoogleDriveAccountInfo | null;
  error: string | null;
}

// User-scoped cache keys helper
async function getCurrentUserId(): Promise<string> {
  return getActiveUserId();
}

function getStorageKeys(userId: string) {
  return {
    tokenKey: `atheneum_gdrive_token_${userId}`,
    expiryKey: `atheneum_gdrive_expiry_${userId}`,
    folderKey: `atheneum_gdrive_vault_id_${userId}`,
    folderLinkKey: `atheneum_gdrive_vault_link_${userId}`,
    accountKey: `atheneum_gdrive_account_${userId}`,
  };
}

// In-memory token cache keyed by userId (never persisted to localStorage or database)
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/** Get Google Client ID from environment */
export function getGoogleClientId(): string {
  const envId =
    (import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string | undefined) ||
    (typeof window !== "undefined" &&
      (window as unknown as { __GOOGLE_CLIENT_ID?: string }).__GOOGLE_CLIENT_ID) ||
    "";
  return envId.trim();
}

/** Ensure Google Identity Services (GIS) script is loaded */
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

/** Get active in-memory access token for user */
export async function getActiveDriveToken(userId?: string): Promise<string | null> {
  const uid = userId || (await getCurrentUserId());
  const cached = tokenCache.get(uid);
  if (cached && cached.expiresAt > Date.now() + 30000) {
    return cached.token;
  }
  return null;
}

/** Save acquired token strictly in runtime memory */
export async function setDriveToken(
  token: string,
  expiresInSeconds = 3500,
  userId?: string,
): Promise<void> {
  const uid = userId || (await getCurrentUserId());
  const expiresAt = Date.now() + expiresInSeconds * 1000;
  tokenCache.set(uid, { token, expiresAt });
}

/** Clear active in-memory token for user */
export async function clearDriveToken(userId?: string): Promise<void> {
  const uid = userId || (await getCurrentUserId());
  tokenCache.delete(uid);
}

/** Clear all in-memory Drive state across all users (e.g. on logout) */
export function resetAllDriveRuntimeState(): void {
  tokenCache.clear();
}

interface GsiTokenResponse {
  access_token: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

/**
 * Fetch Google Drive User Account info (email, name, quota)
 */
export async function fetchGoogleDriveAccountInfo(
  token: string,
): Promise<GoogleDriveAccountInfo | null> {
  try {
    const res = await fetch(
      "https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink),storageQuota(limit,usage)",
      {
        headers: { Authorization: `Bearer ${token}` },
      },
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
  } catch (err) {
    console.warn("Could not fetch Google Drive account info:", err);
    return null;
  }
}

/**
 * Interactive OAuth 2.0 flow using Google Identity Services.
 * Requests the strict `https://www.googleapis.com/auth/drive.file` scope for the user's personal Google Drive.
 */
export async function requestGoogleDriveToken(
  promptOption: "" | "consent" | "select_account" = "",
  userEmailHint?: string,
): Promise<string> {
  const uid = await getCurrentUserId();
  const active = await getActiveDriveToken(uid);
  if (active && !promptOption) {
    return active;
  }

  await loadGoogleGsiScript();

  const clientId = getGoogleClientId();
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
    throw new Error("Google Identity Services not initialized.");
  }

  return new Promise((resolve, reject) => {
    try {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId || "google-drive-client",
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

            // Fetch and cache account information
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
      if (promptOption) {
        requestOptions["prompt"] = promptOption;
      }
      if (userEmailHint) {
        requestOptions["hint"] = userEmailHint;
      }

      client.requestAccessToken(
        Object.keys(requestOptions).length > 0 ? requestOptions : undefined,
      );
    } catch (err) {
      reject(err instanceof Error ? err : new Error("Failed to initialize Google token client"));
    }
  });
}

/**
 * Check if the designated 'Atheneum Vault' folder exists in this specific user's personal Google Drive.
 * If not, creates it. Saves the folderId to user profile metadata and local storage.
 */
export async function ensureAtheneumVaultFolder(
  token: string,
): Promise<{ folderId: string; webViewLink: string }> {
  const uid = await getCurrentUserId();
  const keys = getStorageKeys(uid);

  // 1. Check if the current user already has a known vault folder ID
  let existingFolderId: string | null = null;
  try {
    existingFolderId = typeof window !== "undefined" ? localStorage.getItem(keys.folderKey) : null;
  } catch {
    existingFolderId = null;
  }

  // If known, verify this specific folder exists and is accessible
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
      // Fall through to query or create
    }
  }

  // 2. Query for existing 'Atheneum Vault' folder in user's personal drive
  const query = encodeURIComponent(
    `name = '${ATHENEUM_VAULT_FOLDER}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,webViewLink)&spaces=drive`;

  const listRes = await fetch(listUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!listRes.ok) {
    const errorBody = await listRes.text();
    throw new Error(`Google Drive API error (${listRes.status}): ${errorBody}`);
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
    // 3. Folder does not exist: create 'Atheneum Vault'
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
          description: "Personal storage base for Atheneum study materials and documents.",
        }),
      },
    );

    if (!createRes.ok) {
      const errorBody = await createRes.text();
      throw new Error(
        `Could not create '${ATHENEUM_VAULT_FOLDER}' in personal Google Drive: ${errorBody}`,
      );
    }

    const created = (await createRes.json()) as { id: string; name: string; webViewLink?: string };
    folderId = created.id;
    webViewLink = created.webViewLink || `https://drive.google.com/drive/folders/${folderId}`;
  }

  // 4. Persist folderId scoped by user
  if (typeof window !== "undefined") {
    localStorage.setItem(keys.folderKey, folderId);
    localStorage.setItem(keys.folderLinkKey, webViewLink);
  }

  return { folderId, webViewLink };
}

/**
 * Uploads a physical file directly to the user's personal Google Drive
 * in the 'Atheneum Vault' folder via Drive v3 multipart upload.
 */
export async function uploadFileToGoogleDrive(
  file: File,
  options?: {
    token?: string;
    folderId?: string;
  },
): Promise<GoogleDriveFileResult> {
  const uid = await getCurrentUserId();
  const keys = getStorageKeys(uid);

  let token = options?.token || (await getActiveDriveToken(uid));
  if (!token) {
    // Prompt user to connect personal Google Drive
    token = await requestGoogleDriveToken("select_account");
  }

  let folderId =
    options?.folderId ||
    (typeof window !== "undefined" ? localStorage.getItem(keys.folderKey) : null);

  if (!folderId) {
    const vault = await ensureAtheneumVaultFolder(token);
    folderId = vault.folderId;
  }

  // Google Drive v3 Multipart Upload
  const metadata = {
    name: file.name,
    parents: [folderId],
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
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: multipartRequestBody,
  });

  if (!response.ok) {
    // If token expired or unauthorized, refresh with account selection
    if (response.status === 401) {
      await clearDriveToken(uid);
      const freshToken = await requestGoogleDriveToken("select_account");
      return uploadFileToGoogleDrive(file, { token: freshToken, folderId });
    }
    const errorText = await response.text();
    throw new Error(`Personal Google Drive upload failed (${response.status}): ${errorText}`);
  }

  const result = (await response.json()) as GoogleDriveFileResult;

  // Fallback webViewLink if not returned directly
  if (!result.webViewLink && result.id) {
    result.webViewLink = `https://drive.google.com/file/d/${result.id}/view`;
  }

  // Cache locally in IndexedDB for instant preview/reading without re-fetching
  void saveLocalFile(result.webViewLink, file, file.name);
  void saveLocalFile(result.id, file, file.name);

  return result;
}

/**
 * Disconnect Google Drive for the current user
 */
export async function disconnectGoogleDrive(): Promise<void> {
  const uid = await getCurrentUserId();
  const keys = getStorageKeys(uid);
  await clearDriveToken(uid);

  if (typeof window !== "undefined") {
    localStorage.removeItem(keys.folderKey);
    localStorage.removeItem(keys.folderLinkKey);
    localStorage.removeItem(keys.accountKey);
  }
}

/**
 * React Hook for checking and managing Google Drive status per user across the app
 */
export function useGoogleDrive() {
  const [status, setStatus] = useState<GoogleDriveStatus>({
    isConnected: false,
    isLoading: true,
    folderId: null,
    folderName: ATHENEUM_VAULT_FOLDER,
    folderWebViewLink: null,
    account: null,
    error: null,
  });

  const checkConnection = useCallback(async () => {
    try {
      const uid = await getCurrentUserId();
      const keys = getStorageKeys(uid);

      const token = await getActiveDriveToken(uid);
      const localFolderId =
        typeof window !== "undefined" ? localStorage.getItem(keys.folderKey) : null;
      const folderId = localFolderId;

      let account: GoogleDriveAccountInfo | null = null;
      if (typeof window !== "undefined") {
        const savedAccount = localStorage.getItem(keys.accountKey);
        if (savedAccount) {
          try {
            account = JSON.parse(savedAccount);
          } catch {
            // ignore
          }
        }
      }

      if (token && !account) {
        account = await fetchGoogleDriveAccountInfo(token);
        if (account && typeof window !== "undefined") {
          localStorage.setItem(keys.accountKey, JSON.stringify(account));
        }
      }

      if (token && folderId) {
        setStatus({
          isConnected: true,
          isLoading: false,
          folderId,
          folderName: ATHENEUM_VAULT_FOLDER,
          folderWebViewLink:
            (typeof window !== "undefined" ? localStorage.getItem(keys.folderLinkKey) : null) ||
            `https://drive.google.com/drive/folders/${folderId}`,
          account,
          error: null,
        });
      } else if (folderId) {
        setStatus({
          isConnected: true,
          isLoading: false,
          folderId: folderId || null,
          folderName: ATHENEUM_VAULT_FOLDER,
          folderWebViewLink: `https://drive.google.com/drive/folders/${folderId}`,
          account,
          error: null,
        });
      } else {
        setStatus({
          isConnected: false,
          isLoading: false,
          folderId: null,
          folderName: ATHENEUM_VAULT_FOLDER,
          folderWebViewLink: null,
          account: null,
          error: null,
        });
      }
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
      const uid = await getCurrentUserId();
      const token = await requestGoogleDriveToken("select_account", emailHint);
      const vault = await ensureAtheneumVaultFolder(token);
      const account = await fetchGoogleDriveAccountInfo(token);

      if (account && typeof window !== "undefined") {
        const keys = getStorageKeys(uid);
        localStorage.setItem(keys.accountKey, JSON.stringify(account));
      }

      setStatus({
        isConnected: true,
        isLoading: false,
        folderId: vault.folderId,
        folderName: ATHENEUM_VAULT_FOLDER,
        folderWebViewLink: vault.webViewLink,
        account,
        error: null,
      });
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

  const disconnect = async () => {
    setStatus((prev) => ({ ...prev, isLoading: true }));
    await disconnectGoogleDrive();
    setStatus({
      isConnected: false,
      isLoading: false,
      folderId: null,
      folderName: ATHENEUM_VAULT_FOLDER,
      folderWebViewLink: null,
      account: null,
      error: null,
    });
  };

  return {
    ...status,
    connect,
    disconnect,
    refresh: checkConnection,
  };
}
