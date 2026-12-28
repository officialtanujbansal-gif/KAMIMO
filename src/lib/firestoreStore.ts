import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "@/lib/firebase";
import type { Subject, Material } from "@/lib/atheneum";

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string" && val) return val;
  return new Date().toISOString();
}

function canSyncToFirestore(): boolean {
  const user = auth.currentUser;
  return Boolean(user && !user.isAnonymous && user.emailVerified);
}

/**
 * Sync signed-in scholar profile & PII isolation subdocument to Firestore
 */
export async function syncUserProfileToFirestore(profile: {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL?: string | null;
  studyGoalMinutes?: number;
  streakDays?: number;
}): Promise<void> {
  if (!canSyncToFirestore() || auth.currentUser?.uid !== profile.uid) return;
  const userPath = `users/${profile.uid}`;
  try {
    const userRef = doc(db, "users", profile.uid);
    const existingSnap = await getDoc(userRef);
    const cleanDisplayName = (profile.displayName || "").trim().slice(0, 120) || "Scholar";
    const cleanPhotoURL =
      typeof profile.photoURL === "string" && profile.photoURL.trim()
        ? profile.photoURL.trim().slice(0, 1024)
        : null;
    const cleanStudyGoal =
      typeof profile.studyGoalMinutes === "number" && Number.isFinite(profile.studyGoalMinutes)
        ? Math.min(1440, Math.max(0, Math.round(profile.studyGoalMinutes)))
        : 120;
    const cleanStreak =
      typeof profile.streakDays === "number" && Number.isFinite(profile.streakDays)
        ? Math.min(10000, Math.max(0, Math.round(profile.streakDays)))
        : 1;

    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid: profile.uid,
        displayName: cleanDisplayName,
        photoURL: cleanPhotoURL,
        studyGoalMinutes: cleanStudyGoal,
        streakDays: cleanStreak,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data();
      const nameChanged = existingData?.displayName !== cleanDisplayName;
      const photoChanged = (existingData?.photoURL ?? null) !== cleanPhotoURL;
      if (nameChanged || photoChanged) {
        await updateDoc(userRef, {
          displayName: cleanDisplayName,
          photoURL: cleanPhotoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  if (profile.email) {
    const privatePath = `users/${profile.uid}/private/info`;
    try {
      const privateRef = doc(db, "users", profile.uid, "private", "info");
      await setDoc(
        privateRef,
        {
          uid: profile.uid,
          email: profile.email.slice(0, 320),
          lastSignInAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, privatePath);
    }
  }
}

export async function fetchUserSubjectsFromFirestore(userId: string): Promise<Subject[]> {
  if (!canSyncToFirestore() || auth.currentUser?.uid !== userId) return [];
  const path = "subjects";
  try {
    const q = query(collection(db, path), where("userId", "==", userId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: String(raw.id || d.id),
        user_id: String(raw.userId || userId),
        name: String(raw.name || "Untitled Subject"),
        description: raw.description ? String(raw.description) : null,
        color: String(raw.color || "#3b82f6"),
        icon: raw.icon ? String(raw.icon) : "BookOpen",
        exam_date: raw.examDate ? String(raw.examDate) : undefined,
        target_hours: typeof raw.targetHours === "number" ? raw.targetHours : undefined,
        created_at: toIsoString(raw.createdAt),
        updated_at: toIsoString(raw.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertSubjectInFirestore(subject: Subject): Promise<void> {
  if (!canSyncToFirestore() || auth.currentUser?.uid !== subject.user_id) return;
  const path = `subjects/${subject.id}`;
  try {
    const ref = doc(db, "subjects", subject.id);
    const snap = await getDoc(ref);
    const cleanName = (subject.name || "").trim().slice(0, 200) || "Untitled Subject";
    const cleanDescription =
      typeof subject.description === "string" && subject.description.trim()
        ? subject.description.trim().slice(0, 2000)
        : null;
    const rawColor = (subject.color || "").trim().slice(0, 32);
    const cleanColor = rawColor.length >= 3 ? rawColor : "#3b82f6";
    const cleanIcon = (subject.icon || "BookOpen").trim().slice(0, 64) || "BookOpen";
    const cleanExamDate =
      typeof subject.exam_date === "string" && subject.exam_date.trim()
        ? subject.exam_date.trim().slice(0, 64)
        : null;
    const cleanTargetHours =
      typeof subject.target_hours === "number" && Number.isFinite(subject.target_hours)
        ? Math.min(10000, Math.max(0, subject.target_hours))
        : 25;

    if (!snap.exists()) {
      await setDoc(ref, {
        id: subject.id,
        userId: subject.user_id,
        name: cleanName,
        description: cleanDescription,
        color: cleanColor,
        icon: cleanIcon,
        examDate: cleanExamDate,
        targetHours: cleanTargetHours,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: cleanName,
        description: cleanDescription,
        color: cleanColor,
        icon: cleanIcon,
        examDate: cleanExamDate,
        targetHours: cleanTargetHours,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSubjectInFirestore(subjectId: string): Promise<void> {
  if (!canSyncToFirestore()) return;
  const path = `subjects/${subjectId}`;
  try {
    await deleteDoc(doc(db, "subjects", subjectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchUserMaterialsFromFirestore(userId: string): Promise<Material[]> {
  if (!canSyncToFirestore() || auth.currentUser?.uid !== userId) return [];
  const path = "materials";
  try {
    const q = query(collection(db, path), where("userId", "==", userId), limit(500));
    const snap = await getDocs(q);

    // Fetch per-user private states separately so notes/progress remain isolated
    const stateSnap = await getDocs(
      query(collection(db, "userMaterialStates"), where("userId", "==", userId), limit(500)),
    );
    const stateByMatId = new Map<string, Record<string, unknown>>();
    for (const s of stateSnap.docs) {
      const sd = s.data();
      if (sd.materialId) {
        stateByMatId.set(String(sd.materialId), sd);
      }
    }

    return snap.docs.map((d) => {
      const raw = d.data();
      const matId = String(raw.id || d.id);
      const priv = stateByMatId.get(matId);
      return {
        id: matId,
        user_id: String(raw.userId || userId),
        subject_id: String(raw.subjectId),
        kind: (raw.kind as Material["kind"]) || "video",
        title: String(raw.title || "Untitled Material"),
        url: String(raw.url || "#"),
        youtube_id: raw.youtubeId ? String(raw.youtubeId) : null,
        playlist_id: raw.playlistId ? String(raw.playlistId) : null,
        playlist_index: typeof priv?.playlistIndex === "number" ? priv.playlistIndex : 0,
        watched: Boolean(priv?.watched),
        progress_seconds: typeof priv?.progressSeconds === "number" ? priv.progressSeconds : 0,
        duration_seconds: typeof raw.durationSeconds === "number" ? raw.durationSeconds : 0,
        notes: priv?.notes ? String(priv.notes) : "",
        position: typeof raw.position === "number" ? raw.position : 0,
        created_at: toIsoString(raw.createdAt),
        updated_at: toIsoString(raw.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertMaterialInFirestore(material: Material): Promise<void> {
  if (!canSyncToFirestore() || auth.currentUser?.uid !== material.user_id) return;
  const path = `materials/${material.id}`;
  try {
    const ref = doc(db, "materials", material.id);
    const snap = await getDoc(ref);
    const cleanTitle = (material.title || "").trim().slice(0, 300) || "Untitled Material";
    const cleanUrl = (material.url || "").trim().slice(0, 2048) || "#";
    const cleanYoutubeId =
      typeof material.youtube_id === "string" && material.youtube_id.trim()
        ? material.youtube_id.trim().slice(0, 64)
        : null;
    const cleanPlaylistId =
      typeof material.playlist_id === "string" && material.playlist_id.trim()
        ? material.playlist_id.trim().slice(0, 128)
        : null;
    const cleanDuration = Math.min(864000, Math.max(0, Math.round(material.duration_seconds || 0)));
    const cleanPosition =
      typeof material.position === "number" && Number.isFinite(material.position)
        ? Math.min(10000, Math.max(0, Math.round(material.position)))
        : 0;

    if (!snap.exists()) {
      await setDoc(ref, {
        id: material.id,
        userId: material.user_id,
        subjectId: material.subject_id,
        kind: material.kind,
        title: cleanTitle,
        url: cleanUrl,
        youtubeId: cleanYoutubeId,
        playlistId: cleanPlaylistId,
        durationSeconds: cleanDuration,
        position: cleanPosition,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: cleanTitle,
        url: cleanUrl,
        youtubeId: cleanYoutubeId,
        playlistId: cleanPlaylistId,
        durationSeconds: cleanDuration,
        position: cleanPosition,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertUserMaterialStateInFirestore(
  userId: string,
  materialId: string,
  patch: {
    watched: boolean;
    progressSeconds: number;
    playlistIndex?: number;
    notes?: string;
  },
): Promise<void> {
  if (!canSyncToFirestore() || auth.currentUser?.uid !== userId) return;
  const stateId = `${userId}_${materialId}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  const path = `userMaterialStates/${stateId}`;
  try {
    const ref = doc(db, "userMaterialStates", stateId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId,
        materialId,
        watched: Boolean(patch.watched),
        progressSeconds: Math.max(0, Math.round(patch.progressSeconds || 0)),
        playlistIndex: Math.max(0, Math.round(patch.playlistIndex || 0)),
        notes: (patch.notes ?? "").slice(0, 20000),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        watched: Boolean(patch.watched),
        progressSeconds: Math.max(0, Math.round(patch.progressSeconds || 0)),
        playlistIndex: Math.max(0, Math.round(patch.playlistIndex || 0)),
        notes: (patch.notes ?? "").slice(0, 20000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface StoredTranscription {
  id: string;
  userId: string;
  subjectId?: string | null;
  title: string;
  transcript: string;
  mimeType: string;
  createdAt: string;
}

export async function saveTranscriptionToFirestore(entry: {
  id: string;
  subjectId?: string | null;
  title: string;
  transcript: string;
  mimeType: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!canSyncToFirestore() || !user) return;
  const path = `transcriptions/${entry.id}`;
  try {
    await setDoc(doc(db, "transcriptions", entry.id), {
      id: entry.id,
      userId: user.uid,
      subjectId: entry.subjectId ?? null,
      title: entry.title.slice(0, 250),
      transcript: entry.transcript.slice(0, 30000),
      mimeType: entry.mimeType.slice(0, 64),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listTranscriptionsFromFirestore(
  userId: string,
): Promise<StoredTranscription[]> {
  if (!canSyncToFirestore() || auth.currentUser?.uid !== userId) return [];
  const path = "transcriptions";
  try {
    const q = query(collection(db, path), where("userId", "==", userId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: String(raw.id || d.id),
          userId: String(raw.userId || userId),
          subjectId: raw.subjectId ? String(raw.subjectId) : null,
          title: String(raw.title || "Audio Note"),
          transcript: String(raw.transcript || ""),
          mimeType: String(raw.mimeType || "audio/webm"),
          createdAt: toIsoString(raw.createdAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 20);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
