/** Feedback 👍/👎 sur les réponses Miss Rahl (local + sync optionnelle). */

export type FeedbackVote = "up" | "down";

export type MessageFeedback = {
  vote: FeedbackVote;
  note?: string;
  updatedAt: number;
};

const KEY = "miss-rahl-message-feedback";

function storageKey(conversationId: string, messageIndex: number) {
  return `${conversationId}:${messageIndex}`;
}

function loadAll(): Record<string, MessageFeedback> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const data = JSON.parse(raw) as Record<string, MessageFeedback>;
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function saveAll(data: Record<string, MessageFeedback>) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

export function getFeedback(
  conversationId: string | null,
  messageIndex: number,
): MessageFeedback | null {
  if (!conversationId) return null;
  return loadAll()[storageKey(conversationId, messageIndex)] ?? null;
}

export function setFeedback(
  conversationId: string,
  messageIndex: number,
  vote: FeedbackVote,
  note?: string,
): MessageFeedback {
  const all = loadAll();
  const entry: MessageFeedback = {
    vote,
    note: note?.trim() || undefined,
    updatedAt: Date.now(),
  };
  all[storageKey(conversationId, messageIndex)] = entry;
  saveAll(all);
  return entry;
}

export async function syncFeedbackRemote(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
  messageIndex: number;
  vote: FeedbackVote;
  note?: string;
  messageSnippet?: string;
}): Promise<void> {
  try {
    await fetch("/api/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        action: "save_feedback",
        accessCode: payload.accessCode,
        conversationId: payload.conversationId,
        sessionToken: payload.sessionToken,
        messageIndex: payload.messageIndex,
        vote: payload.vote,
        note: payload.note,
        messageSnippet: payload.messageSnippet,
      }),
    });
  } catch {
    // Local already saved — sync best-effort
  }
}
