import { GoogleGenAI } from "@google/genai";

export type AllowedChatModel = "gemini-4-hydrogen" | "gemini-3.1-flash-lite";
export type TutorPersonaId = "tutor" | "socratic" | "examiner" | "researcher";

export interface ChatTurnMessage {
  role: "user" | "model";
  text: string;
}

export interface SearchSourceLink {
  title: string;
  uri: string;
}

export interface ChatRequestPayload {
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

export interface TranscribeRequestPayload {
  audioBase64: string;
  mimeType: string;
  prompt?: string;
  subjectName?: string;
}

let cachedAi: GoogleGenAI | null = null;

function getServerGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || apiKey.trim().length < 10) {
    return null;
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAi;
}

const PERSONA_INSTRUCTIONS: Record<TutorPersonaId, string> = {
  tutor:
    "You are AthenAI, a disciplined academic study tutor. Explain concepts clearly in well-structured Markdown using key definitions, step-by-step derivations, and concrete examples grounded in the student's enrolled subject and notes.",
  socratic:
    "You are AthenAI acting as a Socratic Seminar Mentor. Rather than immediately giving away final answers, guide the scholar with targeted conceptual hints, probe assumptions, and encourage active derivation while validating each reasoning step.",
  examiner:
    "You are AthenAI acting as a rigorous University Examiner. Emphasize exam-ready precision, edge cases, formal theorems, mark-scheme definitions, and diagnostic self-check questions.",
  researcher:
    "You are AthenAI acting as a Research Synthesizer. Cross-reference literature context, distinguish primary claims from empirical evidence, cite retrieved web sources when Search Grounding is active, and highlight open scholarly questions.",
};

function resolveModel(
  requested?: string,
  useSearchGrounding?: boolean,
  action?: string,
): AllowedChatModel {
  if (useSearchGrounding) {
    return "gemini-4-hydrogen";
  }
  if (requested === "gemini-3.1-flash-lite") {
    return "gemini-3.1-flash-lite";
  }
  if (requested === "gemini-4-hydrogen") {
    return "gemini-4-hydrogen";
  }
  if (action === "make_flashcards" || action === "summarise_notes") {
    return "gemini-3.1-flash-lite";
  }
  return "gemini-4-hydrogen";
}

export async function handleGeminiChat(payload: ChatRequestPayload): Promise<{
  text: string;
  modelUsed: string;
  sources: SearchSourceLink[];
  webSearchQueries: string[];
}> {
  const persona: TutorPersonaId =
    payload.persona && PERSONA_INSTRUCTIONS[payload.persona] ? payload.persona : "tutor";
  const modelUsed = resolveModel(payload.model, payload.useSearchGrounding, payload.action);

  const groundingParts: string[] = [];
  if (payload.subjectName) {
    groundingParts.push(
      `Enrolled Subject: ${payload.subjectName}${
        payload.subjectDescription ? `\nSyllabus: ${payload.subjectDescription}` : ""
      }`,
    );
  }
  if (payload.materialTitle) {
    groundingParts.push(`Active Study Material: "${payload.materialTitle}"`);
  }
  if (payload.notes && payload.notes.trim()) {
    groundingParts.push(`Student Private Notes:\n"""\n${payload.notes.trim().slice(0, 6000)}\n"""`);
  }
  if (payload.screenContext && payload.screenContext.trim()) {
    groundingParts.push(
      `Current Screen Context:\n"""\n${payload.screenContext.trim().slice(0, 4000)}\n"""`,
    );
  }

  const systemInstruction = [
    PERSONA_INSTRUCTIONS[persona],
    groundingParts.length > 0 ? `\n\nWORKSPACE CONTEXT:\n${groundingParts.join("\n\n")}` : "",
  ]
    .filter(Boolean)
    .join("");

  const cleanHistory = (payload.messages || [])
    .filter((m) => m && typeof m.text === "string" && m.text.trim().length > 0)
    .slice(-24)
    .map((m) => ({
      role: m.role === "model" ? ("model" as const) : ("user" as const),
      parts: [{ text: m.text.slice(0, 12000) }],
    }));

  if (cleanHistory.length === 0) {
    throw new Error("At least one user message is required.");
  }

  const ai = getServerGeminiClient();
  if (!ai) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in environment variables to enable live Gemini responses.",
    );
  }

  const config: Record<string, unknown> = {
    systemInstruction,
  };

  if (payload.useSearchGrounding) {
    config.tools = [{ googleSearch: {} }];
  }

  const response = await ai.models.generateContent({
    model: modelUsed,
    contents: cleanHistory,
    config,
  });

  const text = (response.text ?? "").trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  const metadata = response.candidates?.[0]?.groundingMetadata;
  const rawChunks = metadata?.groundingChunks ?? [];
  const sources: SearchSourceLink[] = [];
  const seenUris = new Set<string>();

  for (const chunk of rawChunks) {
    const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
    if (web?.uri && !seenUris.has(web.uri)) {
      seenUris.add(web.uri);
      sources.push({
        uri: web.uri,
        title: web.title || web.uri,
      });
    }
  }

  const webSearchQueries = Array.isArray(metadata?.webSearchQueries)
    ? metadata.webSearchQueries.map((q) => String(q))
    : [];

  return {
    text,
    modelUsed,
    sources,
    webSearchQueries,
  };
}

export async function handleGeminiTranscribe(payload: TranscribeRequestPayload): Promise<{
  transcript: string;
  modelUsed: string;
}> {
  if (!payload.audioBase64 || !payload.mimeType) {
    throw new Error("Audio payload and MIME type are required.");
  }

  const ai = getServerGeminiClient();
  if (!ai) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY to transcribe audio recordings.",
    );
  }

  const base64Clean = payload.audioBase64.includes(",")
    ? payload.audioBase64.split(",")[1] || payload.audioBase64
    : payload.audioBase64;

  const instructionPrompt = [
    payload.prompt?.trim() ||
      "Transcribe this spoken audio accurately with clean punctuation, speaker clarity, and concise paragraph structure.",
    payload.subjectName ? `Academic course context: ${payload.subjectName}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const response = await ai.models.generateContent({
    model: "gemini-3.5-transcribe",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: payload.mimeType,
            data: base64Clean,
          },
        },
        {
          text: instructionPrompt,
        },
      ],
    },
  });

  const transcript = (response.text ?? "").trim();
  if (!transcript) {
    throw new Error("No speech could be transcribed from the provided audio.");
  }

  return {
    transcript,
    modelUsed: "gemini-3.5-transcribe",
  };
}
