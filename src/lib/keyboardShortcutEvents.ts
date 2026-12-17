export const OPEN_KEYBOARD_SHORTCUTS_EVENT = "atheneum:open-keyboard-shortcuts";

export function openKeyboardShortcuts(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_KEYBOARD_SHORTCUTS_EVENT));
  }
}
