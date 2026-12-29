/**
 * The Android WebView ignores `<a download>`, so inside the app files are written
 * to the cache folder and handed to the system share sheet (Drive, Files, etc.).
 */
type Bridge = {
  isNativePlatform?: () => boolean;
  Plugins?: {
    Filesystem?: {
      writeFile(o: { path: string; data: string; directory: "CACHE" }): Promise<{ uri: string }>;
      appendFile(o: { path: string; data: string; directory: "CACHE" }): Promise<void>;
    };
    Share?: { share(o: { files: string[]; dialogTitle?: string }): Promise<unknown> };
  };
};

const bridge = () =>
  typeof window === "undefined"
    ? undefined
    : (window as unknown as { Capacitor?: Bridge }).Capacitor;

export const isNativeApp = () => Boolean(bridge()?.isNativePlatform?.());

// Large files are sent in pieces so the bridge does not run out of memory.
const CHUNK = 3 * 1024 * 1024;

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function saveWithShareSheet(blob: Blob, filename: string): Promise<void> {
  const { Filesystem, Share } = bridge()?.Plugins ?? {};
  if (!Filesystem || !Share) throw new Error("Saving files is not available in this app version.");

  const path = filename.replace(/[<>:"/\\|?*#%]/g, "_") || "download";
  const { uri } = await Filesystem.writeFile({
    path,
    data: await toBase64(blob.slice(0, CHUNK)),
    directory: "CACHE",
  });
  for (let start = CHUNK; start < blob.size; start += CHUNK) {
    const data = await toBase64(blob.slice(start, start + CHUNK));
    await Filesystem.appendFile({ path, data, directory: "CACHE" });
  }
  try {
    await Share.share({ files: [uri], dialogTitle: "Save or send your file" });
  } catch (err) {
    if (/cancel/i.test(err instanceof Error ? err.message : String(err))) {
      throw new Error("Save cancelled.");
    }
    throw err;
  }
}

/** Routes every other in-app download link through the share sheet. */
export function installNativeDownloads(): void {
  if (!isNativeApp()) return;

  const handle = (a: HTMLAnchorElement): boolean => {
    if (!a.hasAttribute("download") || !/^(blob|data):/.test(a.href)) return false;
    const name = a.download || "download";
    // fetch starts now, before the caller can revoke a blob: URL.
    fetch(a.href)
      .then((res) => res.blob())
      .then((blob) => saveWithShareSheet(blob, name))
      .catch((err: unknown) => {
        if (!(err instanceof Error && err.message === "Save cancelled.")) {
          window.alert("Could not save the file.");
        }
      });
    return true;
  };

  // Links the user taps.
  document.addEventListener(
    "click",
    (event) => {
      const a = (event.target as Element | null)?.closest?.("a");
      if (a && handle(a)) event.preventDefault();
    },
    true,
  );
  // Links clicked from code, including ones never added to the page.
  const nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    if (!handle(this)) nativeClick.call(this);
  };
}
