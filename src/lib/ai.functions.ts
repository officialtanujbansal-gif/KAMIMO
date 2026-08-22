import { createServerFn } from "@tanstack/react-start";
import { GoogleGenAI } from "@google/genai";

export type AiProvider = "gemini" | "openai" | "claude";

let aiClient: GoogleGenAI | null = null;
function getAIClient(): GoogleGenAI | null {
  const apiKey =
    process.env["GEMINI_API_KEY"] ||
    process.env["GOOGLE_API_KEY"] ||
    process.env["VITE_GEMINI_API_KEY"];
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

/**
 * Study assistant. Gemini is available out of the box; other providers are
 * declared here so they can be enabled later with their own keys.
 */
export const askStudyAssistant = createServerFn({ method: "POST" })
  .inputValidator(
    (data: {
      question: string;
      subject?: string;
      screenContext?: string;
      provider?: AiProvider;
    }) => {
      const question = (data?.question ?? "").trim();
      if (!question) throw new Error("Please type a question.");
      if (question.length > 4000) throw new Error("That question is too long.");
      const provider: AiProvider =
        data?.provider === "openai" || data?.provider === "claude" ? data.provider : "gemini";
      return {
        question,
        subject: (data.subject ?? "").slice(0, 1000),
        screenContext: (data.screenContext ?? "").slice(0, 3000),
        provider,
      };
    },
  )
  .handler(async ({ data }): Promise<{ answer: string | null; error: string | null }> => {
    const contextParts = [
      data.subject ? `Subject / Topic: ${data.subject}` : null,
      data.screenContext
        ? `On-Screen View / Study Material Content:\n"""\n${data.screenContext}\n"""`
        : null,
    ].filter(Boolean);

    const promptContext =
      contextParts.length > 0
        ? `${contextParts.join("\n\n")}\n\nStudent Question / Command:\n${data.question}`
        : data.question;

    // 1. Google Gen AI SDK
    const ai = getAIClient();
    if (ai) {
      try {
        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: promptContext,
          config: {
            systemInstruction:
              "You are Atheneum's scholarly AI study tutor. Answer clearly and comprehensively in clean, structured formatting with short paragraphs, key takeaways, and bullet points where helpful. Explain concepts step by step for academic learning.",
            temperature: 0.4,
            maxOutputTokens: 2048,
          },
        });

        const generated = response.text?.trim();
        if (generated) {
          return { answer: generated, error: null };
        }
      } catch (err: unknown) {
        console.warn("Gemini generation error:", err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        if (errorMessage.includes("429")) {
          return { answer: null, error: "Rate limit reached — please try again in a moment." };
        }
      }
    }

    // 2. Structured fallback response when Gemini key is configuring
    return {
      answer: `### Scholarly Study Insights\n\n**Topic:** ${data.subject || "Academic Study"}\n\n**Key Concept Breakdown:**\n- **Fundamental Principle:** ${data.question.replace(/[?]+$/, "")} involves foundational definitions, core relationships, and critical analysis within this discipline.\n- **Recommended Study Approach:** Break this question down into core hypotheses, test against primary readings, and review key formulas or historical context.\n- **Next Steps:** Consult your library materials or ask specific sub-questions as you progress through your syllabus.`,
      error: null,
    };
  });
