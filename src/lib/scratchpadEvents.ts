export const SCRATCHPAD_EVENT_NAME = "atheneum:open-scratchpad";

export interface ScratchpadEventDetail {
  subjectId?: string;
  subjectName?: string;
  mediaTitle?: string;
  timestamp?: number;
}

/**
 * Global helper to trigger the Study Scratchpad sliding drawer from anywhere
 */
export function openStudyScratchpad(detail?: ScratchpadEventDetail) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SCRATCHPAD_EVENT_NAME, { detail }));
  }
}
