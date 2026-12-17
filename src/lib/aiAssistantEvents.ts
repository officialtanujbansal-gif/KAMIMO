export type AiContextPayload = {
  subject?: string;
  subjectId?: string;
  materialId?: string;
  documentName?: string;
  initialQuestion?: string;
  screenText?: string;
  action?: "chat" | "summarise_notes" | "make_quiz" | "make_flashcards" | "explain_simply";
};

export const OPEN_AI_ASSISTANT_EVENT = "atheneum-open-ai-assistant";

/**
 * Global helper to trigger the AthenAI sliding drawer with specific context
 */
export function openAiAssistant(payload?: AiContextPayload) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(OPEN_AI_ASSISTANT_EVENT, {
        detail: payload,
      }),
    );
  }
}

/**
 * Extracts on-screen content including user selections, document text,
 * subject materials, syllabus details, and active viewer pages.
 */
export function extractOnScreenContext(): {
  title: string;
  source: string;
  text: string;
  hasSelection: boolean;
} {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { title: "", source: "", text: "", hasSelection: false };
  }

  // 1. Check user highlighted selection
  const userSelection = window.getSelection()?.toString().trim();
  if (userSelection && userSelection.length > 3) {
    return {
      title: "Highlighted Selection",
      source: "User Selection on Screen",
      text: userSelection.slice(0, 4000),
      hasSelection: true,
    };
  }

  // 2. Check Document Viewer on screen
  const viewerTitleEl = document.querySelector(
    "[data-viewer-filename], #viewer-title, [data-document-title]",
  );
  const viewerBodyEl = document.querySelector(
    "#academic-reading-container, #document-rendered-content, .document-viewer-body, [data-viewer-content]",
  );

  if (viewerBodyEl) {
    const title =
      viewerTitleEl?.textContent?.trim() ||
      document.title.replace(" — Atheneum", "") ||
      "Active Study Document";
    const text = viewerBodyEl.textContent || "";
    if (text.trim().length > 20) {
      return {
        title,
        source: "Document Viewer (Active Manuscript)",
        text: text.trim().slice(0, 5000),
        hasSelection: false,
      };
    }
  }

  // 3. Check Subject Playlist or Active Video
  const playlistHero = document.querySelector("#subject-playlist-hero, [data-playlist-hero]");
  if (playlistHero) {
    const subjectHeading =
      document.querySelector("h1, h2")?.textContent?.trim() || "Active Subject";
    const text = playlistHero.textContent || "";
    return {
      title: subjectHeading,
      source: "Subject Video Curriculum",
      text: text.trim().slice(0, 3000),
      hasSelection: false,
    };
  }

  // 4. Fallback: Main app container text
  const mainEl = document.querySelector("main");
  if (mainEl) {
    const text = mainEl.textContent || "";
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean.length > 30) {
      return {
        title: document.title.replace(" — Atheneum", "") || "Current Study View",
        source: "Active Atheneum Viewport",
        text: clean.slice(0, 3000),
        hasSelection: false,
      };
    }
  }

  return { title: "", source: "", text: "", hasSelection: false };
}
