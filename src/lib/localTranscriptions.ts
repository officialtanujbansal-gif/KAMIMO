export interface StoredTranscription {
  id: string;
  userId: string;
  subjectId?: string | null;
  title: string;
  transcript: string;
  mimeType: string;
  createdAt: string;
}

const MAX_STORED_TRANSCRIPTIONS = 30;

function getStorageKey(userId: string): string {
  return `atheneum_transcriptions_${userId}`;
}

export function listLocalTranscriptions(userId: string): StoredTranscription[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as StoredTranscription[])
      .filter((item) => item && typeof item.id === "string" && typeof item.transcript === "string")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export function saveLocalTranscription(
  userId: string,
  entry: Omit<StoredTranscription, "userId" | "createdAt">,
): StoredTranscription {
  const fullEntry: StoredTranscription = {
    ...entry,
    userId,
    createdAt: new Date().toISOString(),
  };

  if (typeof window === "undefined" || !userId) {
    return fullEntry;
  }

  try {
    const existing = listLocalTranscriptions(userId).filter((item) => item.id !== fullEntry.id);
    const next = [fullEntry, ...existing].slice(0, MAX_STORED_TRANSCRIPTIONS);
    localStorage.setItem(getStorageKey(userId), JSON.stringify(next));
  } catch (err) {
    console.warn("[LocalTranscriptions] Failed to save on device:", err);
  }

  return fullEntry;
}
