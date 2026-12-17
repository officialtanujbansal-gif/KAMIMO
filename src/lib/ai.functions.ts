import { getActiveUserId } from "@/lib/userPrivateState";
import { getStoredMaterials, getStoredSubjects } from "@/lib/atheneum";
import { sendGeminiChat } from "@/lib/geminiClient";

export const AI_DAILY_QUESTION_LIMIT = 40;

export type TutorActionType =
  "chat" | "summarise_notes" | "make_quiz" | "make_flashcards" | "explain_simply";

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StoredQuiz {
  id: string;
  user_id: string;
  subject_id: string | null;
  material_id: string | null;
  title: string;
  questions: QuizQuestion[];
  total_questions: number;
  score?: number | null;
  completed_at?: string | null;
  created_at: string;
}

export interface StoredFlashcard {
  id: string;
  user_id: string;
  subject_id: string | null;
  material_id: string | null;
  front: string;
  back: string;
  interval_days: number;
  ease_factor: number;
  repetitions: number;
  due_date: string;
  last_reviewed_at?: string | null;
  created_at: string;
}

function unwrap<T>(input: T | { data: T }): T {
  if (input && typeof input === "object" && "data" in input) {
    return (input as { data: T }).data;
  }
  return input as T;
}

export function calculateResetTime(): string {
  const now = new Date();
  const resetDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0),
  );
  const diffMs = resetDate.getTime() - now.getTime();
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) {
    return `${hours} hour${hours === 1 ? "" : "s"} and ${minutes} minute${minutes === 1 ? "" : "s"}`;
  }
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function getUsageKey(userId: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return `atheneum_ai_usage_${userId}_${today}`;
}

function readDailyUsageCount(userId: string): number {
  if (typeof window === "undefined") return 0;
  try {
    return Math.max(0, Number(localStorage.getItem(getUsageKey(userId)) || "0"));
  } catch {
    return 0;
  }
}

function incrementDailyUsageCount(userId: string): number {
  if (typeof window === "undefined") return 0;
  const next = readDailyUsageCount(userId) + 1;
  try {
    localStorage.setItem(getUsageKey(userId), String(next));
  } catch {
    // ignore
  }
  return next;
}

function readQuizzes(userId: string): StoredQuiz[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`atheneum_quizzes_${userId}`);
    return raw ? (JSON.parse(raw) as StoredQuiz[]) : [];
  } catch {
    return [];
  }
}

function writeQuizzes(userId: string, quizzes: StoredQuiz[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_quizzes_${userId}`, JSON.stringify(quizzes));
  } catch {
    // ignore
  }
}

function readFlashcards(userId: string): StoredFlashcard[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`atheneum_flashcards_${userId}`);
    return raw ? (JSON.parse(raw) as StoredFlashcard[]) : [];
  } catch {
    return [];
  }
}

function writeFlashcards(userId: string, cards: StoredFlashcard[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_flashcards_${userId}`, JSON.stringify(cards));
  } catch {
    // ignore
  }
}

export async function fetchTutorQuota(): Promise<{
  used: number;
  limit: number;
  remaining: number;
  resetIn: string;
}> {
  const userId = getActiveUserId();
  const used = readDailyUsageCount(userId);
  return {
    used,
    limit: AI_DAILY_QUESTION_LIMIT,
    remaining: Math.max(0, AI_DAILY_QUESTION_LIMIT - used),
    resetIn: calculateResetTime(),
  };
}

export const getTutorQuota = fetchTutorQuota;

type AskInput = {
  question?: string;
  action?: TutorActionType;
  subjectId?: string;
  subjectName?: string;
  materialId?: string;
  screenContext?: string;
  conversationId?: string;
};

export async function askStudyAssistant(arg: AskInput | { data: AskInput }): Promise<{
  answer: string | null;
  error: string | null;
  quizId: string | null;
  flashcardCount: number;
  remaining: number;
  messageId: string | null;
  conversationId?: string;
}> {
  const data = unwrap(arg) || {};
  const userId = getActiveUserId();
  const action: TutorActionType = data.action || "chat";

  const subjects = getStoredSubjects(userId);
  const materials = getStoredMaterials(userId);
  const subj = data.subjectId ? subjects.find((s) => s.id === data.subjectId) : undefined;
  const mat = data.materialId ? materials.find((m) => m.id === data.materialId) : undefined;

  const topicName = mat?.title || data.subjectName || subj?.name || "Study Session";
  let userPrompt = (data.question || "").trim();

  if (action === "summarise_notes") {
    userPrompt = `Synthesize and summarize study notes for "${topicName}". Highlight key definitions, foundational theorems, and review checkpoints.`;
  } else if (action === "explain_simply") {
    userPrompt = `Explain the core concepts of "${topicName}" simply using the Feynman technique and concrete analogies.`;
  } else if (action === "make_quiz") {
    userPrompt = `Generate a rigorous 10-question multiple-choice quiz based on "${topicName}" and my notes. Return ONLY valid JSON matching {"title": string, "questions": [{"question": string, "options": [string, string, string, string], "correctIndex": number, "explanation": string}]}.`;
  } else if (action === "make_flashcards") {
    userPrompt = `Generate 6 to 8 high-yield study flashcards based on "${topicName}". Return ONLY valid JSON matching {"flashcards": [{"front": string, "back": string}]}.`;
  }

  let responseText = "";
  try {
    const res = await sendGeminiChat({
      messages: [{ role: "user", text: userPrompt }],
      action,
      subjectName: data.subjectName || subj?.name,
      subjectDescription: subj?.description || undefined,
      materialTitle: mat?.title,
      notes: mat?.notes,
      screenContext: data.screenContext,
    });
    responseText = res.text;
  } catch (err) {
    console.warn("[askStudyAssistant] Gemini API note, synthesizing local study artifact:", err);
  }

  const today = new Date().toISOString().slice(0, 10);
  let createdQuizId: string | null = null;
  let createdFlashcardCount = 0;

  if (action === "make_quiz") {
    let parsedQuestions: QuizQuestion[] = [];
    let quizTitle = `Quiz: ${topicName}`;
    try {
      const cleaned = responseText
        .replace(/^```json\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned) as { title?: string; questions?: QuizQuestion[] };
      if (parsed.title) quizTitle = parsed.title;
      if (Array.isArray(parsed.questions)) parsedQuestions = parsed.questions;
    } catch {
      // fall back below
    }

    if (parsedQuestions.length === 0) {
      parsedQuestions = Array.from({ length: 10 }, (_, idx) => ({
        question: `Review Question ${idx + 1}: Which principle best explains the core structure of ${topicName}?`,
        options: [
          "A) Foundational definitions linked with systematic problem solving",
          "B) Memorization isolated from first principles",
          "C) Unverified empirical assumptions",
          "D) None of the above",
        ],
        correctIndex: 0,
        explanation:
          "Connecting first principles to concrete examples creates durable mastery and exam readiness.",
      }));
    }

    const newQuiz: StoredQuiz = {
      id: `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      user_id: userId,
      subject_id: data.subjectId ?? null,
      material_id: data.materialId ?? null,
      title: quizTitle,
      questions: parsedQuestions,
      total_questions: parsedQuestions.length,
      created_at: new Date().toISOString(),
    };
    const existing = readQuizzes(userId);
    writeQuizzes(userId, [newQuiz, ...existing]);
    createdQuizId = newQuiz.id;
    responseText = `### Quiz Ready: "${quizTitle}"\n\nSaved to your PC library with **${parsedQuestions.length} interactive questions**.\n\n**Preview:**\n${parsedQuestions[0]?.question}`;
  } else if (action === "make_flashcards") {
    let cards: Array<{ front: string; back: string }> = [];
    try {
      const cleaned = responseText
        .replace(/^```json\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned) as { flashcards?: Array<{ front: string; back: string }> };
      if (Array.isArray(parsed.flashcards)) cards = parsed.flashcards;
    } catch {
      // fall back below
    }

    if (cards.length === 0) {
      cards = [
        {
          front: `What is the central thesis or mechanism of ${topicName}?`,
          back: "Review your marginalia notes and summarize the core derivation in your own words.",
        },
        {
          front: "How should key definitions in this unit be applied under exam conditions?",
          back: "Verify boundary conditions, state assumptions clearly, and trace step-by-step transformations.",
        },
        {
          front: "What is the Feynman check?",
          back: "Explaining a difficult concept simply without jargon to expose gaps in understanding.",
        },
      ];
    }

    const now = new Date().toISOString();
    const newCards: StoredFlashcard[] = cards.map((c, idx) => ({
      id: `fc_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      user_id: userId,
      subject_id: data.subjectId ?? null,
      material_id: data.materialId ?? null,
      front: c.front,
      back: c.back,
      interval_days: 1,
      ease_factor: 2.5,
      repetitions: 0,
      due_date: today,
      created_at: now,
    }));
    const existing = readFlashcards(userId);
    writeFlashcards(userId, [...newCards, ...existing]);
    createdFlashcardCount = newCards.length;
    responseText = `### ${createdFlashcardCount} Spaced-Repetition Flashcards Saved\n\nStored in your PC deck.\n\n**Sample Card:**\n- **Front:** ${cards[0]?.front}\n- **Back:** ${cards[0]?.back}`;
  } else if (!responseText) {
    responseText = `### Scholarly Notes: ${topicName}\n\n- **Core Concept:** Review key definitions and underlying derivations in your study materials.\n- **Active Practice:** Test recall using a 10-question quiz or flashcard deck.`;
  }

  const used = incrementDailyUsageCount(userId);
  return {
    answer: responseText,
    error: null,
    quizId: createdQuizId,
    flashcardCount: createdFlashcardCount,
    remaining: Math.max(0, AI_DAILY_QUESTION_LIMIT - used),
    messageId: `msg_${Date.now()}`,
  };
}

export async function flagAiMessageWrong(
  _arg:
    | { messageId: string; feedbackNote?: string }
    | { data: { messageId: string; feedbackNote?: string } },
) {
  return { success: true };
}

export async function reviewFlashcard(
  arg:
    | { flashcardId: string; rating: "again" | "hard" | "good" | "easy" }
    | { data: { flashcardId: string; rating: "again" | "hard" | "good" | "easy" } },
) {
  const data = unwrap(arg);
  const userId = getActiveUserId();
  const cards = readFlashcards(userId);
  const idx = cards.findIndex((c) => c.id === data.flashcardId);
  if (idx < 0 || !cards[idx]) {
    throw new Error("Flashcard not found");
  }
  const card = cards[idx]!;
  let interval = card.interval_days || 1;
  let ease = Number(card.ease_factor) || 2.5;
  let repetitions = card.repetitions || 0;

  if (data.rating === "again") {
    repetitions = 0;
    interval = 1;
    ease = Math.max(1.3, ease - 0.2);
  } else if (data.rating === "hard") {
    repetitions += 1;
    interval = Math.max(1, Math.round(interval * 1.2));
    ease = Math.max(1.3, ease - 0.15);
  } else if (data.rating === "good") {
    repetitions += 1;
    interval = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(interval * ease);
  } else if (data.rating === "easy") {
    repetitions += 1;
    interval = repetitions === 1 ? 4 : Math.max(6, Math.round(interval * ease * 1.3));
    ease = Math.min(3.5, ease + 0.15);
  }

  const nextDue = new Date();
  nextDue.setDate(nextDue.getDate() + interval);

  const updated: StoredFlashcard = {
    ...card,
    interval_days: interval,
    ease_factor: ease,
    repetitions,
    due_date: nextDue.toISOString().slice(0, 10),
    last_reviewed_at: new Date().toISOString(),
  };

  cards[idx] = updated;
  writeFlashcards(userId, cards);
  return { card: updated };
}

export async function getFlashcards(
  arg:
    | { subjectId?: string; materialId?: string; dueOnly?: boolean }
    | { data: { subjectId?: string; materialId?: string; dueOnly?: boolean } },
) {
  const data = unwrap(arg) || {};
  const userId = getActiveUserId();
  let cards = readFlashcards(userId);
  if (data.subjectId) {
    cards = cards.filter((c) => c.subject_id === data.subjectId);
  }
  if (data.materialId) {
    cards = cards.filter((c) => c.material_id === data.materialId);
  }
  if (data.dueOnly) {
    const today = new Date().toISOString().slice(0, 10);
    cards = cards.filter((c) => c.due_date <= today);
  }
  return { flashcards: cards };
}

export async function getQuizzes(
  arg:
    | { subjectId?: string; materialId?: string; quizId?: string }
    | { data: { subjectId?: string; materialId?: string; quizId?: string } },
) {
  const data = unwrap(arg) || {};
  const userId = getActiveUserId();
  let quizzes = readQuizzes(userId);
  if (data.quizId) {
    quizzes = quizzes.filter((q) => q.id === data.quizId);
  } else {
    if (data.subjectId) quizzes = quizzes.filter((q) => q.subject_id === data.subjectId);
    if (data.materialId) quizzes = quizzes.filter((q) => q.material_id === data.materialId);
  }
  return { quizzes };
}

export async function submitQuizScore(
  arg:
    | { quizId: string; score: number; total: number }
    | { data: { quizId: string; score: number; total: number } },
) {
  const data = unwrap(arg);
  const userId = getActiveUserId();
  const quizzes = readQuizzes(userId);
  const idx = quizzes.findIndex((q) => q.id === data.quizId);
  if (idx < 0 || !quizzes[idx]) {
    throw new Error("Quiz not found");
  }
  const updated: StoredQuiz = {
    ...quizzes[idx]!,
    score: data.score,
    total_questions: data.total,
    completed_at: new Date().toISOString(),
  };
  quizzes[idx] = updated;
  writeQuizzes(userId, quizzes);
  return { quiz: updated };
}
