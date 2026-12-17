import type {
  AllowedChatModel,
  ChatTurnMessage,
  SearchSourceLink,
  TutorPersonaId,
} from "@/server/gemini";

export type { AllowedChatModel, ChatTurnMessage, SearchSourceLink, TutorPersonaId };

export interface GeminiChatResponse {
  text: string;
  modelUsed: string;
  sources: SearchSourceLink[];
  webSearchQueries: string[];
}

export interface GeminiTranscribeResponse {
  transcript: string;
  modelUsed: string;
}

export interface GeminiChatRequest {
  messages: ChatTurnMessage[];
  persona?: TutorPersonaId;
  model?: AllowedChatModel;
  useSearchGrounding?: boolean;
  subjectName?: string;
  subjectDescription?: string;
  materialTitle?: string;
  notes?: string;
  screenContext?: string;
  action?: "chat" | "summarise_notes" | "make_quiz" | "make_flashcards" | "explain_simply";
}

export async function sendGeminiChat(payload: GeminiChatRequest): Promise<GeminiChatResponse> {
  const response = await fetch("/api/gemini/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<GeminiChatResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Gemini chat request failed (${response.status})`);
  }

  if (!data.text) {
    throw new Error("Gemini returned an empty response.");
  }

  return {
    text: data.text,
    modelUsed: data.modelUsed || payload.model || "gemini-4-hydrogen",
    sources: Array.isArray(data.sources) ? data.sources : [],
    webSearchQueries: Array.isArray(data.webSearchQueries) ? data.webSearchQueries : [],
  };
}

export async function transcribeAudioWithGemini(payload: {
  audioBase64: string;
  mimeType: string;
  prompt?: string;
  subjectName?: string;
}): Promise<GeminiTranscribeResponse> {
  const response = await fetch("/api/gemini/transcribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<GeminiTranscribeResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Audio transcription failed (${response.status})`);
  }

  if (!data.transcript) {
    throw new Error("No speech could be transcribed from the provided audio.");
  }

  return {
    transcript: data.transcript,
    modelUsed: data.modelUsed || "gemini-3.5-transcribe",
  };
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      resolve(result);
    };
    reader.onerror = () => reject(new Error("Failed to read audio stream"));
    reader.readAsDataURL(blob);
  });
}
