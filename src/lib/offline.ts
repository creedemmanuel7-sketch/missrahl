/** File d’attente hors-ligne + état réseau. */

const QUEUE_KEY = "miss-rahl-offline-queue";
const LEGACY_QUEUE_KEY = "boussole-offline-queue";

export type OfflineJob =
  | {
      id: string;
      type: "sync_transcript";
      payload: {
        accessCode: string;
        conversationId: string;
        sessionToken: string;
        transcript: { role: "user" | "assistant"; content: string }[];
        friendName?: string;
        serie?: string;
        city?: string;
        budget?: string;
        docsCount?: number;
      };
      createdAt: number;
      attempts?: number;
    }
  | {
      id: string;
      type: "sync_docs";
      payload: {
        accessCode: string;
        conversationId: string;
        sessionToken: string;
        docs?: Record<
          string,
          { name: string; mimeType: string; base64: string } | undefined
        >;
        docsCount: number;
        docsMerge?: boolean;
        removeSlots?: string[];
      };
      createdAt: number;
      attempts?: number;
    };

const MAX_ATTEMPTS = 3;
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 jours

export function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

export function loadQueue(): OfflineJob[] {
  try {
    const raw =
      localStorage.getItem(QUEUE_KEY) ||
      localStorage.getItem(LEGACY_QUEUE_KEY);
    if (!raw) return [];
    const jobs = JSON.parse(raw) as OfflineJob[];
    // Migrer ancienne clé
    if (!localStorage.getItem(QUEUE_KEY) && localStorage.getItem(LEGACY_QUEUE_KEY)) {
      localStorage.setItem(QUEUE_KEY, raw);
      localStorage.removeItem(LEGACY_QUEUE_KEY);
    }
    return Array.isArray(jobs) ? jobs : [];
  } catch {
    return [];
  }
}

export function saveQueue(jobs: OfflineJob[]) {
  if (jobs.length === 0) {
    localStorage.removeItem(QUEUE_KEY);
    localStorage.removeItem(LEGACY_QUEUE_KEY);
    return;
  }
  localStorage.setItem(QUEUE_KEY, JSON.stringify(jobs));
  localStorage.removeItem(LEGACY_QUEUE_KEY);
}

/** Garde le dernier job de chaque type (évite 10 syncs empilées). */
export function dedupeQueue(jobs: OfflineJob[]): OfflineJob[] {
  const latest = new Map<string, OfflineJob>();
  for (const job of jobs) {
    const key = `${job.type}:${job.payload.conversationId || "none"}`;
    latest.set(key, job);
  }
  return [...latest.values()];
}

export function enqueue(job: Omit<OfflineJob, "id" | "createdAt" | "attempts">) {
  const full = {
    ...job,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    attempts: 0,
  } as OfflineJob;
  const next = dedupeQueue([...loadQueue(), full]);
  saveQueue(next);
  return full;
}

export function clearQueue() {
  localStorage.removeItem(QUEUE_KEY);
  localStorage.removeItem(LEGACY_QUEUE_KEY);
}

export function pruneQueue(
  jobs: OfflineJob[],
  opts?: { now?: number },
): OfflineJob[] {
  const now = opts?.now ?? Date.now();
  return jobs.filter((j) => {
    if ((j.attempts ?? 0) >= MAX_ATTEMPTS) return false;
    if (now - j.createdAt > MAX_AGE_MS) return false;
    return true;
  });
}

export function patchQueueAuth(
  jobs: OfflineJob[],
  auth: { accessCode: string; conversationId: string; sessionToken: string },
): OfflineJob[] {
  if (!auth.sessionToken) return jobs;
  return jobs.map((job) => {
    const accessCode = job.payload.accessCode || auth.accessCode;
    const conversationId = job.payload.conversationId || auth.conversationId;
    const sessionToken = job.payload.sessionToken || auth.sessionToken;
    if (job.type === "sync_transcript") {
      return {
        ...job,
        payload: {
          ...job.payload,
          accessCode,
          conversationId,
          sessionToken,
        },
      };
    }
    return {
      ...job,
      payload: {
        ...job.payload,
        accessCode,
        conversationId,
        sessionToken,
      },
    };
  });
}

export function subscribeOnline(cb: (online: boolean) => void) {
  const on = () => cb(true);
  const off = () => cb(false);
  window.addEventListener("online", on);
  window.addEventListener("offline", off);
  cb(navigator.onLine);
  return () => {
    window.removeEventListener("online", on);
    window.removeEventListener("offline", off);
  };
}

export { MAX_ATTEMPTS };
