import mammothScriptUrl from "mammoth/mammoth.browser.min.js?url";

export interface MammothConvertResult {
  value: string;
  messages?: unknown[];
}

export type MammothConvertToHtml = (input: {
  arrayBuffer: ArrayBuffer;
}) => Promise<MammothConvertResult>;

type MammothGlobal = {
  convertToHtml?: MammothConvertToHtml;
};

let loadingPromise: Promise<MammothConvertToHtml | null> | null = null;

/**
 * Loads Mammoth's pre-bundled browser UMD script on demand so Rollup does not
 * spend build time parsing and tree-shaking a 622 KB Browserify bundle.
 */
export function loadMammothConvertToHtml(): Promise<MammothConvertToHtml | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }

  const existing = (window as unknown as { mammoth?: MammothGlobal }).mammoth;
  if (typeof existing?.convertToHtml === "function") {
    return Promise.resolve(existing.convertToHtml.bind(existing));
  }

  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = new Promise<MammothConvertToHtml | null>((resolve) => {
    const script = document.createElement("script");
    script.src = mammothScriptUrl;
    script.async = true;
    script.onload = () => {
      const api = (window as unknown as { mammoth?: MammothGlobal }).mammoth;
      if (typeof api?.convertToHtml === "function") {
        resolve(api.convertToHtml.bind(api));
      } else {
        loadingPromise = null;
        resolve(null);
      }
    };
    script.onerror = (err) => {
      console.warn("Mammoth browser script failed to load:", err);
      loadingPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return loadingPromise;
}
