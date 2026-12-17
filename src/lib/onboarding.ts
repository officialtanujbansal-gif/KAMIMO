/**
 * Atheneum First-Run Onboarding & Academic Starter Pack Service
 * Tracks 3-step completion:
 * 1. create_subject
 * 2. add_material
 * 3. ask_ai
 */

export interface OnboardingState {
  subjectCreated: boolean;
  materialAdded: boolean;
  aiAsked: boolean;
  dismissed: boolean;
}

const STORAGE_KEY = "atheneum_onboarding_state";

export function getOnboardingState(userId?: string): OnboardingState {
  if (typeof window === "undefined") {
    return {
      subjectCreated: false,
      materialAdded: false,
      aiAsked: false,
      dismissed: false,
    };
  }

  try {
    const key = userId ? `${STORAGE_KEY}_${userId}` : STORAGE_KEY;
    const raw = localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw) as OnboardingState;
    }
  } catch {
    // fallback
  }

  return {
    subjectCreated: false,
    materialAdded: false,
    aiAsked: false,
    dismissed: false,
  };
}

export function updateOnboardingStep(
  step: "subjectCreated" | "materialAdded" | "aiAsked" | "dismissed",
  value = true,
  userId?: string,
): OnboardingState {
  if (typeof window === "undefined") {
    return {
      subjectCreated: false,
      materialAdded: false,
      aiAsked: false,
      dismissed: false,
    };
  }

  const current = getOnboardingState(userId);
  const updated: OnboardingState = {
    ...current,
    [step]: value,
  };

  try {
    const key = userId ? `${STORAGE_KEY}_${userId}` : STORAGE_KEY;
    localStorage.setItem(key, JSON.stringify(updated));
  } catch {
    // ignore quota issues
  }

  return updated;
}

export function resetOnboarding(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    const key = userId ? `${STORAGE_KEY}_${userId}` : STORAGE_KEY;
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Curated Academic Starter Pack Subjects & Lectures
 * Enables 1-click exploration of full Atheneum capabilities.
 */
export const STARTER_PACK = [
  {
    name: "Philosophy & Critical Thought",
    description: "Foundations of epistemology, ethics, and argument structure.",
    color: "#2563EB", // Atelier Cobalt Blue
    materials: [
      {
        title: "Justice: What's The Right Thing To Do? — Harvard CS50/Faculty Lecture",
        kind: "video" as const,
        youtube_id: "kBdfcR-8hEY",
        duration_seconds: 3300,
        notes:
          "## Lecture 1: The Moral Side of Murder\n- **Utilitarianism (Bentham)**: Maximizing collective welfare.\n- **Categorical Imperatives (Kant)**: Duties and moral principles independent of consequences.\n- The trolley problem demonstrates the tension between utilitarian calculation and fundamental human rights.",
      },
      {
        title: "Plato: The Allegory of the Cave — Cambridge Faculty Symposium",
        kind: "video" as const,
        youtube_id: "1RWOpQXTltA",
        duration_seconds: 1240,
        notes:
          "## Republic Book VII\n- Shadows on the cave wall represent sensory perception and illusion.\n- Ascent into the sunlight represents dialectical philosophical enlightenment.\n- Responsibility of the philosopher to return to the cave to educate others.",
      },
    ],
  },
  {
    name: "Astrophysics & Planetary Mechanics",
    description: "Orbital dynamics, stellar life cycles, and cosmological observation.",
    color: "#2C4C64", // Deep scholar navy
    materials: [
      {
        title: "Introduction to General Relativity & Curved Spacetime — Stanford Lecture",
        kind: "video" as const,
        youtube_id: "hbmf0bB38n0",
        duration_seconds: 4200,
        notes:
          "## Spacetime Curvature\n- Principle of equivalence: gravitation and acceleration are locally indistinguishable.\n- Metric tensor formulation: $G_{\\mu\\nu} + \\Lambda g_{\\mu\\nu} = \\frac{8\\pi G}{c^4} T_{\\mu\\nu}$.\n- Geodesic motion: particles follow shortest paths through curved 4D manifolds.",
      },
    ],
  },
];
