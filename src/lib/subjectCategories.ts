import {
  Code2,
  Scale,
  Languages,
  Activity,
  Atom,
  BookOpen,
  FlaskConical,
  GraduationCap,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

export type SubjectCategory =
  "Language" | "Law" | "Practice" | "STEM" | "Humanities" | "Medicine" | "General";

export interface CategoryMeta {
  name: SubjectCategory;
  color: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  Icon: LucideIcon;
}

export const CATEGORY_DEFINITIONS: Record<SubjectCategory, CategoryMeta> = {
  Language: {
    name: "Language",
    color: "#8b5cf6",
    badgeBg: "bg-purple-500/10",
    badgeBorder: "border-purple-500/30",
    badgeText: "text-purple-600 dark:text-purple-400",
    Icon: Languages,
  },
  Law: {
    name: "Law",
    color: "#d97706",
    badgeBg: "bg-amber-500/10",
    badgeBorder: "border-amber-500/30",
    badgeText: "text-amber-600 dark:text-amber-400",
    Icon: Scale,
  },
  Practice: {
    name: "Practice",
    color: "#10b981",
    badgeBg: "bg-emerald-500/10",
    badgeBorder: "border-emerald-500/30",
    badgeText: "text-emerald-600 dark:text-emerald-400",
    Icon: Activity,
  },
  STEM: {
    name: "STEM",
    color: "#0284c7",
    badgeBg: "bg-sky-500/10",
    badgeBorder: "border-sky-500/30",
    badgeText: "text-sky-600 dark:text-sky-400",
    Icon: Code2,
  },
  Humanities: {
    name: "Humanities",
    color: "#e11d48",
    badgeBg: "bg-rose-500/10",
    badgeBorder: "border-rose-500/30",
    badgeText: "text-rose-600 dark:text-rose-400",
    Icon: BookOpen,
  },
  Medicine: {
    name: "Medicine",
    color: "#059669",
    badgeBg: "bg-teal-500/10",
    badgeBorder: "border-teal-500/30",
    badgeText: "text-teal-600 dark:text-teal-400",
    Icon: Stethoscope,
  },
  General: {
    name: "General",
    color: "#64748b",
    badgeBg: "bg-slate-500/10",
    badgeBorder: "border-slate-500/30",
    badgeText: "text-slate-600 dark:text-slate-400",
    Icon: GraduationCap,
  },
};

/**
 * Automatically infers subject category based on title, description, or color.
 */
export function inferSubjectCategory(name: string, description?: string | null): CategoryMeta {
  const text = `${name} ${description ?? ""}`.toLowerCase();

  if (
    text.includes("language") ||
    text.includes("grammar") ||
    text.includes("french") ||
    text.includes("spanish") ||
    text.includes("german") ||
    text.includes("english") ||
    text.includes("japanese") ||
    text.includes("linguistics") ||
    text.includes("vocab")
  ) {
    return CATEGORY_DEFINITIONS.Language;
  }

  if (
    text.includes("law") ||
    text.includes("legal") ||
    text.includes("constitution") ||
    text.includes("court") ||
    text.includes("jurisprudence") ||
    text.includes("statute") ||
    text.includes("rights")
  ) {
    return CATEGORY_DEFINITIONS.Law;
  }

  if (
    text.includes("practice") ||
    text.includes("exam") ||
    text.includes("quiz") ||
    text.includes("problem") ||
    text.includes("drill") ||
    text.includes("lab") ||
    text.includes("exercise") ||
    text.includes("mock")
  ) {
    return CATEGORY_DEFINITIONS.Practice;
  }

  if (
    text.includes("math") ||
    text.includes("code") ||
    text.includes("computer") ||
    text.includes("physics") ||
    text.includes("cs") ||
    text.includes("algorithm") ||
    text.includes("engineering") ||
    text.includes("data") ||
    text.includes("python") ||
    text.includes("react")
  ) {
    return CATEGORY_DEFINITIONS.STEM;
  }

  if (
    text.includes("history") ||
    text.includes("philosophy") ||
    text.includes("literature") ||
    text.includes("art") ||
    text.includes("ethics") ||
    text.includes("sociology")
  ) {
    return CATEGORY_DEFINITIONS.Humanities;
  }

  if (
    text.includes("medicine") ||
    text.includes("biology") ||
    text.includes("anatomy") ||
    text.includes("health") ||
    text.includes("clinical") ||
    text.includes("nursing")
  ) {
    return CATEGORY_DEFINITIONS.Medicine;
  }

  return CATEGORY_DEFINITIONS.General;
}
