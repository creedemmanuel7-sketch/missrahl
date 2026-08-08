import type { DocKind } from "../data/documents";
import type { UploadedImage } from "./api";

const DB_NAME = "miss-rahl";
const DB_VERSION = 1;
const STORE = "docs";
const STEP_KEY = "boussole-friend-step";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB indisponible"));
  });
}

export type StoredDoc = {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
};

export async function saveDocs(
  docs: Partial<Record<DocKind, UploadedImage>>,
): Promise<void> {
  const db = await openDb();
  const payload: Partial<Record<DocKind, StoredDoc>> = {};
  for (const [key, img] of Object.entries(docs) as [DocKind, UploadedImage][]) {
    if (!img) continue;
    payload[key] = {
      id: img.id,
      name: img.name,
      mimeType: img.mimeType,
      base64: img.base64,
    };
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(payload, "friend-docs");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Sauvegarde docs échouée"));
  });
  db.close();
}

export async function loadDocs(): Promise<Partial<Record<DocKind, UploadedImage>>> {
  const db = await openDb();
  const raw = await new Promise<Partial<Record<DocKind, StoredDoc>> | undefined>(
    (resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get("friend-docs");
      req.onsuccess = () =>
        resolve(req.result as Partial<Record<DocKind, StoredDoc>> | undefined);
      req.onerror = () => reject(req.error ?? new Error("Lecture docs échouée"));
    },
  );
  db.close();
  if (!raw) return {};
  const out: Partial<Record<DocKind, UploadedImage>> = {};
  for (const [key, doc] of Object.entries(raw) as [DocKind, StoredDoc][]) {
    if (!doc?.base64) continue;
    out[key] = {
      id: doc.id,
      name: doc.name,
      mimeType: doc.mimeType,
      base64: doc.base64,
      previewUrl: `data:${doc.mimeType};base64,${doc.base64}`,
    };
  }
  return out;
}

export async function clearDocs(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete("friend-docs");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Effacement docs échoué"));
  });
  db.close();
}

export function saveStep(
  step: "interview" | "documents" | "catalog" | "checklist" | "home" | "quick",
) {
  localStorage.setItem(STEP_KEY, step);
}

const MESSAGES_KEY = "miss-rahl-local-messages";

export function saveLocalMessages(
  conversationId: string | null,
  messages: { role: "user" | "assistant"; content: string }[],
) {
  if (!conversationId) return;
  try {
    localStorage.setItem(
      MESSAGES_KEY,
      JSON.stringify({ conversationId, messages, updatedAt: Date.now() }),
    );
  } catch {
    // quota
  }
}

export function loadLocalMessages(
  conversationId: string | null,
): { role: "user" | "assistant"; content: string }[] | null {
  if (!conversationId) return null;
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as {
      conversationId?: string;
      messages?: { role: string; content: string }[];
    };
    if (data.conversationId !== conversationId || !Array.isArray(data.messages)) {
      return null;
    }
    return data.messages.map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
    }));
  } catch {
    return null;
  }
}

export function clearLocalMessages() {
  localStorage.removeItem(MESSAGES_KEY);
}

export function loadStep():
  | "interview"
  | "documents"
  | "catalog"
  | "checklist"
  | "home"
  | "quick" {
  const v = localStorage.getItem(STEP_KEY);
  if (
    v === "interview" ||
    v === "documents" ||
    v === "catalog" ||
    v === "checklist" ||
    v === "home" ||
    v === "quick"
  ) {
    return v;
  }
  return "home";
}

export function clearStep() {
  localStorage.removeItem(STEP_KEY);
}
