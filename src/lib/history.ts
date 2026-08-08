import { readIdentityJwt } from "./auth";
import { collectClientMeta, type ClientMeta } from "./clientMeta";

export type HistoryMessage = { role: "user" | "assistant"; content: string };

export interface ConversationRow {
  id: string;
  friendName: string;
  accessCode: string;
  serie: string | null;
  city: string | null;
  budget: string | null;
  docsCount: number;
  statedChoice: string | null;
  createdAt: string;
  updatedAt: string;
  email: string | null;
  authProvider: string | null;
  deviceType: string | null;
  geoCountry: string | null;
  geoCity: string | null;
  timezone: string | null;
  lastActiveAt: string | null;
  mentorHiddenAt: string | null;
}

export type SyncedDoc = {
  name: string;
  mimeType: string;
  base64: string;
};

export type SessionPayload = {
  conversation: ConversationRow;
  messages: { id: number; role: string; content: string }[];
  docs?: Record<string, SyncedDoc>;
  sessionToken: string;
};

function withClientMeta(body: Record<string, unknown>, meta?: ClientMeta) {
  const m = meta ?? collectClientMeta();
  return {
    ...body,
    deviceType: m.deviceType,
    timezone: m.timezone,
    userAgent: m.userAgent,
  };
}

async function callHistory<T>(body: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const jwt = readIdentityJwt();
  if (jwt) headers.Authorization = `Bearer ${jwt}`;
  const response = await fetch("/api/history", {
    method: "POST",
    headers,
    credentials: "include",
    body: JSON.stringify(body),
  });
  const text = await response.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(
      response.ok
        ? "Réponse vide du serveur."
        : `Erreur serveur (${response.status}). Réessaie.`,
    );
  }
  if (trimmed.startsWith("<") || trimmed.toLowerCase().startsWith("<!doctype")) {
    throw new Error(
      `Le serveur a renvoyé une page d’erreur (${response.status || "?"}) au lieu d’une réponse. Réessaie.`,
    );
  }
  let data: T & { error?: string };
  try {
    data = JSON.parse(trimmed) as T & { error?: string };
  } catch {
    throw new Error(
      `Réponse illisible du serveur (${response.status}). Réessaie.`,
    );
  }
  if (!response.ok) {
    throw new Error(data.error || `Erreur ${response.status}`);
  }
  return data;
}

export function openOAuthSession(payload: {
  accessCode: string;
  friendName?: string;
  serie?: string;
  city?: string;
  budget?: string;
  authIntent?: "signup" | "login";
}) {
  return callHistory<SessionPayload>(
    withClientMeta({ action: "open_oauth", ...payload }),
  );
}

export function resumeSession(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
}) {
  return callHistory<SessionPayload>(
    withClientMeta({ action: "resume", ...payload }),
  );
}

export function syncSession(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
  transcript: HistoryMessage[];
  friendName?: string;
  serie?: string;
  city?: string;
  budget?: string;
  docsCount?: number;
  statedChoice?: string;
}) {
  return callHistory<{
    conversation: ConversationRow;
    messages: { id: number; role: string; content: string }[];
    saved: boolean;
  }>(withClientMeta({ action: "sync", ...payload }));
}

export function syncDocs(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
  docs?: Record<string, SyncedDoc | undefined>;
  docsCount: number;
  docsMerge?: boolean;
  removeSlots?: string[];
}) {
  return callHistory<{ saved: boolean; docsCount: number }>({
    action: "sync_docs",
    ...payload,
  });
}

export function getDocs(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
}) {
  return callHistory<{ docs: Record<string, SyncedDoc>; docsCount: number }>({
    action: "get_docs",
    ...payload,
  });
}

export function deleteAccount(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
}) {
  return callHistory<{ deleted: boolean; message: string }>({
    action: "delete_account",
    ...payload,
  });
}

export function fetchUsageStats(
  reviewCode: string,
  usageRange: "7d" | "30d" | "90d" | "month" = "30d",
) {
  return callHistory<{
    range: "7d" | "30d" | "90d" | "month";
    byProvider: {
      provider: string;
      calls: number;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    }[];
    last24h: {
      provider: string;
      calls: number;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    }[];
    series: {
      date: string;
      mistral: number;
      gemini: number;
      groq: number;
      total: number;
      calls: number;
    }[];
    totalTokens: number;
    periodTokens: number;
  }>({
    action: "usage_stats",
    reviewCode,
    usageRange,
  });
}

export type ChatThreadSummary = {
  id: string;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
};

export function listChatThreads(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
}) {
  return callHistory<{ threads: ChatThreadSummary[] }>({
    action: "list_threads",
    ...payload,
  });
}

export function createChatThread(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
  friendName?: string;
}) {
  return callHistory<{
    messages: { id: number; role: string; content: string }[];
    threads: ChatThreadSummary[];
  }>({
    action: "new_thread",
    ...payload,
  });
}

export function openChatThread(payload: {
  accessCode: string;
  conversationId: string;
  sessionToken: string;
  threadId: string;
  friendName?: string;
}) {
  return callHistory<{
    messages: { id: number; role: string; content: string }[];
    threads: ChatThreadSummary[];
    openedTitle?: string;
  }>({
    action: "open_thread",
    ...payload,
  });
}

export function listConversations(reviewCode: string) {
  return callHistory<{ conversations: ConversationRow[] }>({
    action: "list",
    reviewCode,
  });
}

export function listArchivedConversations(reviewCode: string) {
  return callHistory<{ conversations: ConversationRow[] }>({
    action: "list_archived",
    reviewCode,
  });
}

export function archiveConversation(reviewCode: string, conversationId: string) {
  return callHistory<{ conversation: ConversationRow }>({
    action: "archive",
    reviewCode,
    conversationId,
  });
}

export function restoreConversation(reviewCode: string, conversationId: string) {
  return callHistory<{ conversation: ConversationRow }>({
    action: "restore",
    reviewCode,
    conversationId,
  });
}

export function getConversation(reviewCode: string, conversationId: string) {
  return callHistory<{
    conversation: ConversationRow;
    messages: { id: number; role: string; content: string }[];
    adviceNotes: { id: number; content: string; createdAt: string }[];
  }>({ action: "get", reviewCode, conversationId });
}

export function analyzeChoice(payload: {
  reviewCode: string;
  conversationId: string;
  statedChoice?: string;
}) {
  return callHistory<{ analysis: string }>({
    action: "analyze_choice",
    ...payload,
  });
}
