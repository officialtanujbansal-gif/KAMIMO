/**
 * Complete device backup: a .zip holding backup.json (settings, study data and
 * database records) plus one entry per binary (PDFs and other files).
 * Restore validates the whole archive before writing anything.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";

export const BACKUP_FORMAT = "kamimo-backup";

/** Keys stored per account as `<prefix><userId>`. */
const USER_PREFIXES = [
  "atheneum_subjects_",
  "atheneum_materials_",
  "atheneum_docs_",
  "atheneum_user_progress_",
  "atheneum_quizzes_",
  "atheneum_flashcards_",
  "atheneum_focus_playlists_",
  "atheneum_music_prefs_",
  "atheneum_transcriptions_",
  "atheneum_study_goal_",
  "atheneum_display_name_",
  "kamimo_video_resume_",
];
/** Keys that embed a document or subject id rather than the account. */
const SHARED_PREFIXES = [
  "atheneum_marginalia_",
  "atheneum_notes_",
  "atheneum_doc_pos_",
  "atheneum_reader_",
  "kamimo_desk_notes_",
];
const SHARED_KEYS = [
  "atheneum_scratchpad_content",
  "atheneum_student_exam_target",
  "atheneum_study_streak",
  "atheneum_study_activity",
  "atheneum_device_theme",
];
/** Never included: sessions, password hashes, Google Drive account data. */

export interface DbSpec {
  name: string;
  open: () => Promise<IDBDatabase>;
  stores: string[];
}

interface DbRecord {
  key?: IDBValidKey;
  value: unknown;
}

interface BackupJson {
  format: string;
  version: number;
  exportDate: string;
  userId: string;
  storage: Record<string, string>;
  databases: Record<string, Record<string, DbRecord[]>>;
}

export interface RestoreSummary {
  subjectsCount: number;
  materialsCount: number;
  docsCount: number;
  filesCount: number;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const invalid = (why: string) => new Error(`Invalid backup file: ${why}.`);

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Replaces binaries with `{ $bin }` markers and adds their bytes to the zip. */
async function pack(value: unknown, zip: Zippable): Promise<unknown> {
  let bytes: Uint8Array | null = null;
  let kind = "";
  let type = "";
  if (value instanceof Blob) {
    bytes = new Uint8Array(await value.arrayBuffer());
    kind = "blob";
    type = value.type;
  } else if (value instanceof ArrayBuffer) {
    bytes = new Uint8Array(value);
    kind = "buffer";
  } else if (ArrayBuffer.isView(value)) {
    bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    kind = "bytes";
  }
  if (bytes) {
    const entry = `files/${Object.keys(zip).length}`;
    zip[entry] = [bytes, { level: 0 }];
    return { $bin: entry, kind, type };
  }
  if (Array.isArray(value)) {
    const out = [];
    for (const item of value) out.push(await pack(item, zip));
    return out;
  }
  if (isObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = await pack(v, zip);
    return out;
  }
  return value;
}

function unpack(value: unknown, files: Record<string, Uint8Array>): unknown {
  if (Array.isArray(value)) return value.map((v) => unpack(v, files));
  if (!isObject(value)) return value;
  if (typeof value["$bin"] === "string") {
    const bytes = files[value["$bin"]];
    if (!bytes) throw invalid("a stored file is missing");
    const copy = new Uint8Array(bytes);
    if (value["kind"] === "blob") return new Blob([copy], { type: String(value["type"] || "") });
    return value["kind"] === "buffer" ? copy.buffer : copy;
  }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unpack(v, files)]));
}

export async function createBackup(userId: string, dbs: DbSpec[]): Promise<Blob> {
  const storage: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (
      USER_PREFIXES.some((p) => key === p + userId) ||
      SHARED_PREFIXES.some((p) => key.startsWith(p)) ||
      SHARED_KEYS.includes(key)
    ) {
      storage[key] = localStorage.getItem(key) ?? "";
    }
  }

  const zip: Zippable = {};
  const databases: BackupJson["databases"] = {};
  for (const spec of dbs) {
    const db = await spec.open();
    const stores: Record<string, DbRecord[]> = {};
    for (const name of spec.stores) {
      const store = db.transaction(name, "readonly").objectStore(name);
      // Both requests are issued at once so the transaction stays open.
      const [keys, values] = await Promise.all([
        request(store.getAllKeys()),
        request(store.getAll()),
      ]);
      const inline = store.keyPath !== null;
      const records: DbRecord[] = [];
      for (let i = 0; i < values.length; i += 1) {
        const value = await pack(values[i], zip);
        records.push(inline ? { value } : { key: keys[i]!, value });
      }
      stores[name] = records;
    }
    databases[spec.name] = stores;
  }

  const json: BackupJson = {
    format: BACKUP_FORMAT,
    version: 4,
    exportDate: new Date().toISOString(),
    userId,
    storage,
    databases,
  };
  zip["backup.json"] = strToU8(JSON.stringify(json));
  return new Blob([new Uint8Array(zipSync(zip))], { type: "application/zip" });
}

/** Drops prototype keys and script URLs from restored data. */
function clean(value: unknown): unknown {
  if (typeof value === "string") {
    return /^\s*(javascript|vbscript):/i.test(value) ? "" : value;
  }
  if (Array.isArray(value)) return value.map(clean);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => k !== "__proto__" && k !== "constructor" && k !== "prototype")
      .map(([k, v]) => [k, clean(v)]),
  );
}

function cleanRecords(raw: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(raw)) throw invalid(`${label} is not a list`);
  return raw.map((item) => {
    if (!isObject(item) || typeof item["id"] !== "string" || !item["id"]) {
      throw invalid(`${label} has an entry without an id`);
    }
    return clean(item) as Record<string, unknown>;
  });
}

/** Maps an archived storage key to the current account, or null if not allowed. */
function targetKey(key: string, from: string, to: string): string | null {
  const prefix = USER_PREFIXES.find((p) => key === p + from);
  if (prefix) return prefix + to;
  if (SHARED_KEYS.includes(key) || SHARED_PREFIXES.some((p) => key.startsWith(p))) return key;
  return null;
}

function cleanStored(key: string, raw: string, userId: string): string {
  const list = ["atheneum_subjects_", "atheneum_materials_", "atheneum_docs_"].find(
    (p) => key === p + userId,
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    if (list) throw invalid(`${list.split("_")[1]} is damaged`);
    return raw; // plain-text values such as notes
  }
  if (list) {
    const rows = cleanRecords(parsed, list.split("_")[1]!);
    return JSON.stringify(rows.map((r) => ({ ...r, user_id: userId })));
  }
  return typeof parsed === "object" && parsed !== null ? JSON.stringify(clean(parsed)) : raw;
}

/** Converts the older .json backups (both the Settings and Vault Stash kinds). */
function fromLegacy(parsed: Record<string, unknown>): BackupJson {
  if (!Array.isArray(parsed["subjects"])) throw invalid("no subjects list");
  const storage: Record<string, string> = {};
  const put = (key: string, value: unknown) => {
    if (value === undefined || value === null) return;
    storage[key] = typeof value === "string" ? value : JSON.stringify(value);
  };
  put("atheneum_subjects_legacy", parsed["subjects"]);
  put("atheneum_materials_legacy", parsed["materials"]);
  put("atheneum_docs_legacy", parsed["documents"]);
  put("atheneum_user_progress_legacy", parsed["userProgress"]);
  const cards = Array.isArray(parsed["aiStudyCards"]) ? parsed["aiStudyCards"] : [];
  const quizzes = cards.filter((c) => isObject(c) && "questions" in c);
  const flashcards = cards.filter((c) => isObject(c) && !("questions" in c));
  if (quizzes.length) put("atheneum_quizzes_legacy", quizzes);
  if (flashcards.length) put("atheneum_flashcards_legacy", flashcards);
  if (Array.isArray(parsed["playlists"]) && parsed["playlists"].length) {
    put("atheneum_focus_playlists_legacy", parsed["playlists"]);
  }
  if (isObject(parsed["marginalia"])) {
    for (const [k, v] of Object.entries(parsed["marginalia"])) put(k, v);
  }
  put("atheneum_scratchpad_content", parsed["scratchpadNote"] || undefined);
  return {
    format: BACKUP_FORMAT,
    version: 3,
    exportDate: "",
    userId: "legacy",
    storage,
    databases: {},
  };
}

export async function restoreBackup(
  userId: string,
  file: Blob,
  dbs: DbSpec[],
): Promise<RestoreSummary> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  let files: Record<string, Uint8Array> = {};
  let json: BackupJson;
  try {
    if (isZip) {
      files = unzipSync(bytes);
      json = JSON.parse(strFromU8(files["backup.json"]!)) as BackupJson;
    } else {
      const parsed: unknown = JSON.parse(strFromU8(bytes));
      if (!isObject(parsed)) throw new Error();
      json = fromLegacy(parsed);
    }
  } catch {
    throw invalid("it is damaged or not a Kamimo backup");
  }
  if (json.format !== BACKUP_FORMAT || !isObject(json.storage) || !isObject(json.databases)) {
    throw invalid("it is not a Kamimo backup");
  }

  // Validate and decode everything first, so a bad file changes nothing.
  const writes: [string, string][] = [];
  for (const [key, raw] of Object.entries(json.storage)) {
    const target = targetKey(key, String(json.userId), userId);
    if (!target || typeof raw !== "string") continue;
    writes.push([target, cleanStored(target, raw, userId)]);
  }

  const pending: { spec: DbSpec; store: string; records: DbRecord[] }[] = [];
  let filesCount = 0;
  for (const spec of dbs) {
    for (const store of spec.stores) {
      const raw = json.databases[spec.name]?.[store] ?? [];
      if (!Array.isArray(raw)) throw invalid("a database section is damaged");
      const records = raw.map((r) => {
        if (!isObject(r)) throw invalid("a database record is damaged");
        const value = clean(r["value"]);
        return { key: r["key"] as IDBValidKey | undefined, value: unpack(value, files) };
      });
      if (store === "files" || store === "blobs") filesCount += records.length;
      pending.push({ spec, store, records });
    }
  }

  for (const { spec, store, records } of pending) {
    if (!records.length) continue;
    const db = await spec.open();
    const tx = db.transaction(store, "readwrite");
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    const target = tx.objectStore(store);
    for (const r of records) {
      if (target.keyPath !== null) target.put(r.value);
      else target.put(r.value, r.key);
    }
    await done;
  }
  for (const [key, value] of writes) localStorage.setItem(key, value);

  const count = (prefix: string) => {
    const raw = writes.find(([k]) => k === prefix + userId)?.[1];
    return raw ? (JSON.parse(raw) as unknown[]).length : 0;
  };
  return {
    subjectsCount: count("atheneum_subjects_"),
    materialsCount: count("atheneum_materials_"),
    docsCount: count("atheneum_docs_"),
    filesCount,
  };
}
