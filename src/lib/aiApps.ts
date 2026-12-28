export interface ExternalAiApp {
  id: string;
  name: string;
  tagline: string;
  url: string;
  shortLabel: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  category: "General" | "Research" | "Notes" | "Coding";
}

export const AI_APPS: ExternalAiApp[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    tagline: "Multimodal research, PDFs & study help",
    url: "https://gemini.google.com/app",
    shortLabel: "G",
    accentBg: "bg-blue-500/15",
    accentText: "text-blue-600 dark:text-blue-300",
    accentBorder: "border-blue-500/35",
    category: "General",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    tagline: "Conversational tutor & practice problems",
    url: "https://chatgpt.com/",
    shortLabel: "O",
    accentBg: "bg-emerald-500/15",
    accentText: "text-emerald-600 dark:text-emerald-300",
    accentBorder: "border-emerald-500/35",
    category: "General",
  },
  {
    id: "claude",
    name: "Claude",
    tagline: "Deep reading, essays & clear explanations",
    url: "https://claude.ai/new",
    shortLabel: "C",
    accentBg: "bg-amber-500/15",
    accentText: "text-amber-700 dark:text-amber-300",
    accentBorder: "border-amber-500/35",
    category: "General",
  },
  {
    id: "notebooklm",
    name: "NotebookLM",
    tagline: "Upload sources for cited notes & podcasts",
    url: "https://notebooklm.google.com/",
    shortLabel: "N",
    accentBg: "bg-indigo-500/15",
    accentText: "text-indigo-600 dark:text-indigo-300",
    accentBorder: "border-indigo-500/35",
    category: "Notes",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    tagline: "Cited web answers & quick fact checks",
    url: "https://www.perplexity.ai/",
    shortLabel: "P",
    accentBg: "bg-cyan-500/15",
    accentText: "text-cyan-700 dark:text-cyan-300",
    accentBorder: "border-cyan-500/35",
    category: "Research",
  },
  {
    id: "copilot",
    name: "Microsoft Copilot",
    tagline: "Web-connected answers & Office workflows",
    url: "https://copilot.microsoft.com/",
    shortLabel: "M",
    accentBg: "bg-sky-500/15",
    accentText: "text-sky-600 dark:text-sky-300",
    accentBorder: "border-sky-500/35",
    category: "General",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    tagline: "Step-by-step math, logic & coding",
    url: "https://chat.deepseek.com/",
    shortLabel: "D",
    accentBg: "bg-violet-500/15",
    accentText: "text-violet-600 dark:text-violet-300",
    accentBorder: "border-violet-500/35",
    category: "Coding",
  },
  {
    id: "mistral",
    name: "Le Chat (Mistral)",
    tagline: "Fast answers & multilingual study help",
    url: "https://chat.mistral.ai/",
    shortLabel: "L",
    accentBg: "bg-orange-500/15",
    accentText: "text-orange-600 dark:text-orange-300",
    accentBorder: "border-orange-500/35",
    category: "General",
  },
  {
    id: "poe",
    name: "Poe",
    tagline: "Compare multiple AI models in one place",
    url: "https://poe.com/",
    shortLabel: "Po",
    accentBg: "bg-fuchsia-500/15",
    accentText: "text-fuchsia-600 dark:text-fuchsia-300",
    accentBorder: "border-fuchsia-500/35",
    category: "General",
  },
  {
    id: "grok",
    name: "Grok",
    tagline: "Real-time explanations & brainstorming",
    url: "https://grok.com/",
    shortLabel: "Gr",
    accentBg: "bg-zinc-500/15",
    accentText: "text-zinc-700 dark:text-zinc-200",
    accentBorder: "border-zinc-500/35",
    category: "Research",
  },
];

export interface StarterPromptTemplate {
  id: string;
  label: string;
  buildPrompt: (topic?: string, contextSnippet?: string) => string;
}

export const STARTER_PROMPTS: StarterPromptTemplate[] = [
  {
    id: "summarize",
    label: "Summarize",
    buildPrompt: (topic, snippet) => {
      const head = topic
        ? `Summarize the key concepts and main takeaways for "${topic}" in clear bullet points.`
        : "Summarize the key concepts and main takeaways in clear bullet points.";
      return snippet ? `${head}\n\nNotes / Excerpt:\n${snippet}` : head;
    },
  },
  {
    id: "explain",
    label: "Explain Simply",
    buildPrompt: (topic, snippet) => {
      const head = topic
        ? `Explain "${topic}" simply as if teaching a beginner, using everyday analogies.`
        : "Explain this concept simply as if teaching a beginner, using everyday analogies.";
      return snippet ? `${head}\n\nNotes / Excerpt:\n${snippet}` : head;
    },
  },
  {
    id: "quiz",
    label: "5-Question Quiz",
    buildPrompt: (topic, snippet) => {
      const head = topic
        ? `Create 5 multiple-choice practice questions with answers and brief explanations for "${topic}".`
        : "Create 5 multiple-choice practice questions with answers and brief explanations.";
      return snippet ? `${head}\n\nNotes / Excerpt:\n${snippet}` : head;
    },
  },
  {
    id: "flashcards",
    label: "Flashcards",
    buildPrompt: (topic, snippet) => {
      const head = topic
        ? `Create 8 high-yield Q&A flashcards for active recall on "${topic}".`
        : "Create 8 high-yield Q&A flashcards for active recall.";
      return snippet ? `${head}\n\nNotes / Excerpt:\n${snippet}` : head;
    },
  },
  {
    id: "formulas",
    label: "Cheat Sheet",
    buildPrompt: (topic, snippet) => {
      const head = topic
        ? `Build a concise one-page revision cheat sheet with key definitions and formulas for "${topic}".`
        : "Build a concise one-page revision cheat sheet with key definitions and formulas.";
      return snippet ? `${head}\n\nNotes / Excerpt:\n${snippet}` : head;
    },
  },
];
