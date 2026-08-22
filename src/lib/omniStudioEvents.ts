export const OPEN_OMNI_STUDIO_EVENT = "atheneum:open-omni-studio";

export function openOmniStudioMatrix() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_OMNI_STUDIO_EVENT));
  }
}
