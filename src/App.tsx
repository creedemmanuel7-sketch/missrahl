import { useEffect, useMemo, useRef, useState } from "react";
import {
  ACCESS_LABEL,
  CAMES_LABEL,
  SCHOOLS,
  type Difficulty,
  type School,
} from "./data/schools";
import { DOC_SLOTS, type DocKind } from "./data/documents";
import { ChecklistPage } from "./components/ChecklistPage";
import { ChatTurn } from "./components/ChatTurn";
import { InstallBanner, OfflineBanner } from "./components/InstallBanner";
import { GoogleIcon } from "./components/GoogleIcon";
import { NavIcon } from "./components/NavIcon";
import { PdfPreviewModal } from "./components/PdfPreviewModal";
import { Onboarding, needsOnboarding, readStoredAuthMode, storeAuthMode, type AuthMode } from "./components/Onboarding";
import {
  LandingPage,
  hasEnteredApp,
  markEnteredApp,
} from "./components/LandingPage";
import { QuickPath } from "./components/QuickPath";
import { friendlyError } from "./lib/friendlyError";
import { openParentsPrintView } from "./lib/exportParentsPdf";
import {
  getFeedback,
  setFeedback,
  syncFeedbackRemote,
  type FeedbackVote,
} from "./lib/feedback";
import {
  adviseFromExtractions,
  callOrient,
  extractDocument,
  fileToUploadedImage,
  type ChatMessage,
  type UploadedImage,
} from "./lib/api";
import {
  deleteAccount as deleteAccountRemote,
  openOAuthSession,
  resumeSession,
  syncDocs as syncDocsRemote,
  getDocs as getDocsRemote,
  syncSession,
  type SessionPayload,
  type SyncedDoc,
  listChatThreads,
  createChatThread,
  openChatThread,
  type ChatThreadSummary,
} from "./lib/history";
import {
  clearPendingLoginContext,
  currentUser,
  loginWithGoogle,
  readPendingLoginContext,
  signOutIdentity,
  stashLoginContext,
} from "./lib/auth";
import {
  clearQueue,
  dedupeQueue,
  enqueue,
  isOnline,
  loadQueue,
  patchQueueAuth,
  pruneQueue,
  saveQueue,
  subscribeOnline,
  type OfflineJob,
} from "./lib/offline";
import {
  clearDocs,
  clearLocalMessages,
  clearStep,
  loadDocs,
  loadLocalMessages,
  loadStep,
  saveDocs,
  saveLocalMessages,
  saveStep,
} from "./lib/persist";
import "./index.css";

type Step =
  | "home"
  | "interview"
  | "documents"
  | "catalog"
  | "checklist"
  | "account"
  | "quick";

const WORK_STEPS = ["interview", "documents", "catalog", "checklist", "quick"] as const;
type WorkStep = (typeof WORK_STEPS)[number];

function isWorkStep(step: Step): step is WorkStep {
  return (WORK_STEPS as readonly string[]).includes(step);
}

const HARD: Difficulty[] = ["tres_exigeant", "elite"];
const CODE_KEY = "boussole-friend-code";
const NAME_KEY = "boussole-friend-name";
const CONV_KEY = "boussole-conversation-id";
const AUTH_KEY = "boussole-friend-authed";
const SESSION_KEY = "boussole-session-token";
const PROFILE_KEY = "boussole-friend-profile";
const DELETE_NOTICE_KEY = "miss-rahl-account-deleted";
const PUBLIC_ACCESS_CODE =
  (import.meta.env.VITE_PUBLIC_ACCESS_CODE as string | undefined)?.trim() ||
  "bac2026";

function docsToPayload(
  docs: Partial<Record<DocKind, UploadedImage>>,
): Record<string, SyncedDoc | undefined> {
  const out: Record<string, SyncedDoc | undefined> = {};
  for (const [key, img] of Object.entries(docs) as [DocKind, UploadedImage][]) {
    if (!img) continue;
    out[key] = {
      name: img.name,
      mimeType: img.mimeType,
      base64: img.base64,
    };
  }
  return out;
}

function remoteDocsToLocal(
  remote: Record<string, SyncedDoc> | undefined,
): Partial<Record<DocKind, UploadedImage>> {
  if (!remote) return {};
  const out: Partial<Record<DocKind, UploadedImage>> = {};
  for (const [key, doc] of Object.entries(remote) as [DocKind, SyncedDoc][]) {
    if (!doc?.base64) continue;
    out[key] = {
      id: `remote-${key}`,
      name: doc.name,
      mimeType: doc.mimeType,
      base64: doc.base64,
      previewUrl: `data:${doc.mimeType};base64,${doc.base64}`,
    };
  }
  return out;
}

function mergeDocs(
  local: Partial<Record<DocKind, UploadedImage>>,
  remote: Partial<Record<DocKind, UploadedImage>>,
): Partial<Record<DocKind, UploadedImage>> {
  // Compte partagé : le serveur gagne (PC → téléphone). Le local ne comble que les trous.
  return { ...local, ...remote };
}

function openingFor(name: string): ChatMessage {
  const who = name.trim() || "toi";
  return {
    role: "assistant",
    content: `Salut ${who}, je suis **Miss Rahl** — *Repères pour l’Avenir, Honnêteté & Lucidité*.

On va faire ça comme un vrai entretien : je te pose des questions précises, tu réponds, et on avance ensemble. Pas de long rapport d’un coup.

> **Important :** les dates d’inscription et frais restent **indicatifs**. Vérifie toujours sur les sites officiels (edusup.gouv.tg, établissements) avant de décider.

**Pour commencer :** qu’est-ce que tu aimes faire quand tu n’es pas en classe ?`,
  };
}

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { serie: "", city: "Lomé", budget: "public_ok" };
    return JSON.parse(raw) as { serie: string; city: string; budget: string };
  } catch {
    return { serie: "", city: "Lomé", budget: "public_ok" };
  }
}

export default function App() {
  const savedProfile = loadProfile();
  const [showLanding, setShowLanding] = useState(() => {
    if (localStorage.getItem(AUTH_KEY) === "1") return false;
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("auth") === "ok"
    ) {
      return false;
    }
    return !hasEnteredApp();
  });
  const [showOnboarding, setShowOnboarding] = useState(() => {
    if (localStorage.getItem(AUTH_KEY) === "1") return false;
    if (!hasEnteredApp()) return false;
    return needsOnboarding();
  });
  const [authMode, setAuthMode] = useState<AuthMode>(() => readStoredAuthMode());
  const [accessCode, setAccessCode] = useState(
    () => localStorage.getItem(CODE_KEY) || PUBLIC_ACCESS_CODE,
  );
  const [friendName, setFriendName] = useState(
    () => localStorage.getItem(NAME_KEY) || "",
  );
  const [conversationId, setConversationId] = useState<string | null>(
    () => localStorage.getItem(CONV_KEY),
  );
  const [sessionToken, setSessionToken] = useState(
    () => localStorage.getItem(SESSION_KEY) || "",
  );
  const [authed, setAuthed] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(
    () =>
      localStorage.getItem(AUTH_KEY) === "1" &&
      !!localStorage.getItem(CODE_KEY) &&
      !!localStorage.getItem(SESSION_KEY) &&
      !!localStorage.getItem(CONV_KEY),
  );
  const [step, setStep] = useState<Step>(() => loadStep());
  const [docs, setDocs] = useState<Partial<Record<DocKind, UploadedImage>>>({});
  const [serie, setSerie] = useState(savedProfile.serie);
  const [city, setCity] = useState(savedProfile.city);
  const [budget, setBudget] = useState(savedProfile.budget);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const convId = localStorage.getItem(CONV_KEY);
    const local = loadLocalMessages(convId);
    if (local && local.length > 0) return local;
    return [openingFor(localStorage.getItem(NAME_KEY) || "")];
  });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [gateNotice, setGateNotice] = useState<string | null>(() => {
    const n = sessionStorage.getItem(DELETE_NOTICE_KEY);
    if (n) {
      sessionStorage.removeItem(DELETE_NOTICE_KEY);
      return n;
    }
    return null;
  });
  const [consentData, setConsentData] = useState(false);
  const [online, setOnline] = useState(() => isOnline());
  const [pendingCount, setPendingCount] = useState(() => loadQueue().length);
  const [feedbackTick, setFeedbackTick] = useState(0);
  const [pdfPreview, setPdfPreview] = useState<{
    image: UploadedImage;
    title: string;
  } | null>(null);
  const [chatThreads, setChatThreads] = useState<ChatThreadSummary[]>([]);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  const [docsSyncFeedback, setDocsSyncFeedback] = useState<string | null>(null);
  const [cloudDocsCount, setCloudDocsCount] = useState(0);
  const [oauthBooting, setOauthBooting] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("auth") === "ok";
  });
  const chatEnd = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const slotFileRefs = useRef<Partial<Record<DocKind, HTMLInputElement | null>>>({});
  const restoring = useRef(false);
  const docsReady = useRef(false);
  const docsRef = useRef(docs);
  docsRef.current = docs;

  const uploadedCount = useMemo(
    () => DOC_SLOTS.filter((s) => docs[s.id]).length,
    [docs],
  );

  function onChatScroll() {
    const el = chatScrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(dist > 80);
  }

  function scrollChatToBottom() {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      chatEnd.current?.scrollIntoView({ behavior: "smooth" });
    }
    setShowScrollDown(false);
  }

  useEffect(() => {
    if (step !== "interview") return;
    // Après un nouveau message : coller en bas sauf si l’élève lit plus haut
    const el = chatScrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (dist < 140 || busy) {
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
        setShowScrollDown(false);
      });
    } else {
      setShowScrollDown(true);
    }
  }, [messages, busy, step]);

  useEffect(() => {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ serie, city, budget }),
    );
  }, [serie, city, budget]);

  useEffect(() => {
    if (isWorkStep(step) || step === "home") {
      saveStep(step);
    }
  }, [step]);

  function goTo(next: Step) {
    setStep(next);
    setError(null);
    setHistoryMenuOpen(false);
    if (next !== "account") setDeleteConfirm("");
    if (next === "documents" && conversationId && sessionToken) {
      void (async () => {
        await pullRemoteDocs(conversationId, sessionToken);
        const local = docsRef.current;
        const keys = Object.keys(local) as (keyof typeof local)[];
        // Slot par slot — évite un body trop gros (échec silencieux multi-appareils)
        for (const key of keys) {
          const img = local[key];
          if (!img) continue;
          await pushDocsToServer(local, conversationId, {
            upsert: { [key]: img },
          });
        }
        await pullRemoteDocs(conversationId, sessionToken);
      })();
    }
    if (next === "interview") {
      void refreshChatThreads();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function pullRemoteDocs(
    convId: string,
    token: string,
    code = accessCode.trim() || localStorage.getItem(CODE_KEY) || "",
  ): Promise<number> {
    if (!convId || !token || !isOnline()) return 0;
    try {
      const data = await getDocsRemote({
        accessCode: code,
        conversationId: convId,
        sessionToken: token,
      });
      const remote = remoteDocsToLocal(data.docs);
      const n = Object.keys(remote).length;
      setCloudDocsCount(
        typeof data.docsCount === "number" ? data.docsCount : n,
      );
      if (n === 0) return 0;
      setDocs((prev) => {
        const merged = mergeDocs(prev, remote);
        void saveDocs(merged);
        return merged;
      });
      return n;
    } catch {
      return 0;
    }
  }

  async function resyncAllDocs() {
    if (!conversationId || !sessionToken) {
      setError("Session manquante — reconnecte-toi.");
      setDocsSyncFeedback(null);
      return;
    }
    setBusy(true);
    setError(null);
    setDocsSyncFeedback("Synchronisation en cours…");
    setStatus("Synchronisation des documents…");
    try {
      const local = docsRef.current;
      const keys = Object.keys(local) as (keyof typeof local)[];
      for (const key of keys) {
        const img = local[key];
        if (!img) continue;
        await pushDocsToServer(local, conversationId, {
          upsert: { [key]: img },
        });
      }
      const n = await pullRemoteDocs(conversationId, sessionToken);
      const localAfter = DOC_SLOTS.filter((s) => docsRef.current[s.id]).length;
      const msg =
        n > 0
          ? `Sync OK — ${n} document(s) récupéré(s) du cloud.`
          : keys.length > 0
            ? "Envoi tenté — rouvre Docs sur l’autre appareil dans un instant."
            : localAfter === 0
              ? "Aucun fichier dans le cloud. Re-dépose tes bulletins ici, puis resynchronise."
              : "Sync terminée — rien de nouveau à récupérer.";
      setDocsSyncFeedback(msg);
      setStatus(msg);
      window.setTimeout(() => {
        setStatus(null);
        setDocsSyncFeedback(null);
      }, 6000);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Sync docs impossible";
      setError(msg);
      setDocsSyncFeedback(`Échec : ${msg}`);
    } finally {
      setBusy(false);
    }
  }

  async function refreshChatThreads() {
    const convId = conversationId || localStorage.getItem(CONV_KEY);
    const token = sessionToken || localStorage.getItem(SESSION_KEY) || "";
    const code = accessCode.trim() || localStorage.getItem(CODE_KEY) || "";
    if (!convId || !token) return;
    try {
      const data = await listChatThreads({
        accessCode: code,
        conversationId: convId,
        sessionToken: token,
      });
      setChatThreads(data.threads);
    } catch {
      /* ignore */
    }
  }

  async function startNewChat() {
    if (!conversationId || !sessionToken) return;
    setBusy(true);
    setError(null);
    try {
      const data = await createChatThread({
        accessCode: accessCode.trim(),
        conversationId,
        sessionToken,
        friendName,
      });
      const next = data.messages.map((m) => ({
        role: (m.role === "user" ? "user" : "assistant") as
          | "user"
          | "assistant",
        content: m.content,
      }));
      setMessages(next);
      saveLocalMessages(conversationId, next);
      setChatThreads(data.threads);
      setHistoryMenuOpen(false);
      setStatus("Nouvelle conversation.");
      window.setTimeout(() => setStatus(null), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de créer un chat");
    } finally {
      setBusy(false);
    }
  }

  async function openThreadFromHistory(threadId: string) {
    if (!conversationId || !sessionToken) return;
    setBusy(true);
    setError(null);
    try {
      const data = await openChatThread({
        accessCode: accessCode.trim(),
        conversationId,
        sessionToken,
        threadId,
        friendName,
      });
      const next = data.messages.map((m) => ({
        role: (m.role === "user" ? "user" : "assistant") as
          | "user"
          | "assistant",
        content: m.content,
      }));
      setMessages(next);
      saveLocalMessages(conversationId, next);
      setChatThreads(data.threads);
      setHistoryMenuOpen(false);
      setStatus(data.openedTitle ? `Ouvert : ${data.openedTitle}` : "Discussion ouverte.");
      window.setTimeout(() => setStatus(null), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ouverture impossible");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!docsReady.current) return;
    void saveDocs(docs);
  }, [docs]);

  useEffect(() => {
    return subscribeOnline((on) => {
      setOnline(on);
      if (on) void flushOfflineQueue();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessCode, friendName, serie, city, budget, sessionToken, conversationId]);

  // Au démarrage : nettoyer une file pourrie / rejouer si online
  useEffect(() => {
    const cleaned = pruneQueue(dedupeQueue(loadQueue()));
    saveQueue(cleaned);
    setPendingCount(cleaned.length);
    if (isOnline() && cleaned.length > 0) {
      void flushOfflineQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (showOnboarding || restoring.current) return;
    const code = localStorage.getItem(CODE_KEY);
    const token = localStorage.getItem(SESSION_KEY);
    const convId = localStorage.getItem(CONV_KEY);
    const wasAuthed = localStorage.getItem(AUTH_KEY) === "1";
    if (!code || !token || !convId || !wasAuthed) {
      setSessionLoading(false);
      return;
    }
    restoring.current = true;
    void restoreSession(code, convId, token).finally(() => {
      restoring.current = false;
      setSessionLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOnboarding]);

  function profileHint() {
    const budgetLabel =
      budget === "public_ok"
        ? "préfère le public / budget serré"
        : budget === "prive_ok"
          ? "peut payer une école privée"
          : "budget à discuter";
    return [
      friendName ? `Prénom: ${friendName}` : null,
      serie
        ? `Série bac déclarée par l'élève (à croiser avec les bulletins, pas à prendre seule): ${serie}`
        : "Série bac non déclarée manuellement — déduire UNIQUEMENT depuis les documents lus",
      `Ville: ${city}`,
      `Budget: ${budgetLabel}`,
      `Documents déposés: ${uploadedCount}/8`,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  function interviewSummary() {
    const dialogue = messages
      .map((m) => `${m.role === "user" ? "Élève" : "Miss Rahl"}: ${m.content}`)
      .join("\n\n");
    return `${profileHint()}\n\n${dialogue}`;
  }

  function applySession(
    data: SessionPayload,
    savedDocs: Partial<Record<DocKind, UploadedImage>>,
    inviteCode: string,
  ) {
    const name = data.conversation.friendName;
    localStorage.setItem(CODE_KEY, inviteCode.trim());
    localStorage.setItem(NAME_KEY, name);
    localStorage.setItem(CONV_KEY, data.conversation.id);
    localStorage.setItem(SESSION_KEY, data.sessionToken);
    localStorage.setItem(AUTH_KEY, "1");
    setAccessCode(inviteCode.trim());
    setFriendName(name);
    setConversationId(data.conversation.id);
    setSessionToken(data.sessionToken);
    if (data.conversation.serie) setSerie(data.conversation.serie);
    if (data.conversation.city) setCity(data.conversation.city);
    if (data.conversation.budget) setBudget(data.conversation.budget);

    const remote = remoteDocsToLocal(data.docs);
    const merged = mergeDocs(savedDocs, remote);
    setDocs(merged);
    void saveDocs(merged);

    if (data.messages.length > 0) {
      const remoteMsgs = data.messages.map(
        (m: { role: string; content: string }) => ({
          role: (m.role === "user" ? "user" : "assistant") as
            | "user"
            | "assistant",
          content: m.content,
        }),
      );
      const localMsgs = loadLocalMessages(data.conversation.id);
      // Garde le plus long historique (local vs serveur)
      const chosen =
        localMsgs && localMsgs.length > remoteMsgs.length
          ? localMsgs
          : remoteMsgs;
      setMessages(chosen);
      saveLocalMessages(data.conversation.id, chosen);
      if (chosen === localMsgs && localMsgs.length > remoteMsgs.length) {
        void persist(localMsgs, data.conversation.id, data.sessionToken, 0);
      }
    } else {
      const localMsgs = loadLocalMessages(data.conversation.id);
      if (localMsgs && localMsgs.length > 0) {
        setMessages(localMsgs);
        void persist(localMsgs, data.conversation.id, data.sessionToken, 0);
      } else {
        const opening = openingFor(name);
        setMessages([opening]);
        void persist([opening], data.conversation.id, data.sessionToken, 0);
      }
    }
    setAuthed(true);
    setCloudDocsCount(Number(data.conversation.docsCount) || 0);
    // Toujours recharger les docs depuis le blob (multi-appareils)
    void (async () => {
      const n = await pullRemoteDocs(
        data.conversation.id,
        data.sessionToken,
        inviteCode.trim(),
      );
      if (n > 0) {
        setStatus(`${n} document(s) synchronisé(s) depuis le cloud.`);
        window.setTimeout(() => setStatus(null), 2800);
      }
    })();
    void listChatThreads({
      accessCode: inviteCode.trim(),
      conversationId: data.conversation.id,
      sessionToken: data.sessionToken,
    })
      .then((r) => setChatThreads(r.threads))
      .catch(() => null);
  }

  async function persist(
    nextMessages: ChatMessage[],
    convId: string,
    token = sessionToken,
    docsCount = uploadedCount,
  ) {
    const payload = {
      accessCode: accessCode.trim() || localStorage.getItem(CODE_KEY) || "",
      conversationId: convId,
      sessionToken: token || localStorage.getItem(SESSION_KEY) || "",
      transcript: nextMessages,
      friendName: friendName.trim() || undefined,
      serie,
      city,
      budget,
      docsCount,
    };
    if (!payload.sessionToken) {
      saveLocalMessages(convId, nextMessages);
      enqueue({ type: "sync_transcript", payload: { ...payload, sessionToken: "" } });
      setPendingCount(loadQueue().length);
      return;
    }
    if (!isOnline()) {
      saveLocalMessages(convId, nextMessages);
      enqueue({ type: "sync_transcript", payload });
      setPendingCount(loadQueue().length);
      return;
    }
    try {
      await syncSession(payload);
      saveLocalMessages(convId, nextMessages);
    } catch {
      saveLocalMessages(convId, nextMessages);
      enqueue({ type: "sync_transcript", payload });
      setPendingCount(loadQueue().length);
    }
  }

  async function pushDocsToServer(
    nextDocs: Partial<Record<DocKind, UploadedImage>>,
    convId: string,
    patch?: {
      upsert?: Partial<Record<DocKind, UploadedImage>>;
      removeSlots?: DocKind[];
    },
  ) {
    const code = accessCode.trim() || localStorage.getItem(CODE_KEY) || "";
    const token = sessionToken || localStorage.getItem(SESSION_KEY) || "";
    const count = DOC_SLOTS.filter((s) => nextDocs[s.id]).length;
    const payload = {
      accessCode: code,
      conversationId: convId,
      sessionToken: token,
      docs: patch?.upsert ? docsToPayload(patch.upsert) : undefined,
      docsCount: count,
      docsMerge: true as const,
      removeSlots: patch?.removeSlots,
    };
    if (!token) return;
    if (!isOnline()) {
      enqueue({ type: "sync_docs", payload });
      setPendingCount(loadQueue().length);
      return;
    }
    try {
      const res = await syncDocsRemote(payload);
      if (typeof res.docsCount === "number") {
        setCloudDocsCount(res.docsCount);
      }
    } catch (e) {
      enqueue({ type: "sync_docs", payload });
      setPendingCount(loadQueue().length);
      const msg = e instanceof Error ? e.message : "";
      if (/413|trop lourd|Payload|body/i.test(msg)) {
        setError(
          "Document trop lourd pour la sync cloud. Compresse la photo ou utilise un PDF plus léger.",
        );
      }
    }
  }

  async function flushOfflineQueue() {
    const token = sessionToken || localStorage.getItem(SESSION_KEY) || "";
    const code = accessCode.trim() || localStorage.getItem(CODE_KEY) || "";
    const convId = conversationId || localStorage.getItem(CONV_KEY) || "";

    let jobs = pruneQueue(
      patchQueueAuth(dedupeQueue(loadQueue()), {
        accessCode: code,
        conversationId: convId,
        sessionToken: token,
      }),
    );

    // Sans session valide, impossible de sync — vider pour ne pas bloquer l’UI
    if (!token || !convId) {
      clearQueue();
      setPendingCount(0);
      return;
    }

    const remaining: OfflineJob[] = [];
    for (const job of jobs) {
      if (!job.payload.sessionToken || !job.payload.conversationId) {
        continue; // drop
      }
      try {
        if (job.type === "sync_transcript") {
          await syncSession(job.payload);
        } else {
          await syncDocsRemote(job.payload);
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : "";
        // Session morte (nouveau backend / token expiré) → abandonner
        if (/401|403|expir|Session|refusé|Google|introuvable/i.test(msg)) {
          continue;
        }
        const attempts = (job.attempts ?? 0) + 1;
        if (attempts < 3) {
          remaining.push({ ...job, attempts });
        }
      }
    }
    saveQueue(remaining);
    setPendingCount(remaining.length);
  }

  function discardOfflineQueue() {
    clearQueue();
    setPendingCount(0);
    setStatus("File d’attente hors ligne effacée.");
  }

  async function restoreSession(code: string, convId: string, token: string) {
    setBusy(true);
    setError(null);
    try {
      const savedDocs = await loadDocs();
      const localMsgs = loadLocalMessages(convId);

      if (isOnline()) {
        try {
          const data = await resumeSession({
            accessCode: code.trim(),
            conversationId: convId,
            sessionToken: token,
          });
          setAccessCode(code.trim());
          applySession(data, savedDocs, code.trim());
          if (isOnline()) void flushOfflineQueue();
          docsReady.current = true;
          setStep(loadStep());
          return;
        } catch (e) {
          const msg = e instanceof Error ? e.message : "";
          const isAuth = /401|403|expir|Session|refusé|Google|introuvable/i.test(
            msg,
          );
          const isNetwork = /réseau|network|Failed to fetch|indisponible|vide/i.test(
            msg,
          );

          // Erreur réseau / temporaire : garder l’app ouverte avec les données locales
          if (!isAuth || isNetwork) {
            localStorage.setItem(CODE_KEY, code.trim());
            localStorage.setItem(AUTH_KEY, "1");
            setAccessCode(code.trim());
            setConversationId(convId);
            setSessionToken(token);
            setDocs(savedDocs);
            if (localMsgs && localMsgs.length > 0) setMessages(localMsgs);
            setFriendName(localStorage.getItem(NAME_KEY) || "");
            setStatus("Connexion instable — historique local conservé.");
            docsReady.current = true;
            setStep(loadStep());
            setAuthed(true);
            return;
          }

          // Auth morte : tenter réouverture silencieuse via cookie Google
          try {
            const data = await openOAuthSession({
              accessCode: code.trim(),
              friendName: localStorage.getItem(NAME_KEY) || "",
              authIntent: "login",
            });
            applySession(data, savedDocs, code.trim());
            docsReady.current = true;
            setStep(loadStep());
            setStatus("Session renouvelée automatiquement.");
            window.setTimeout(() => setStatus(null), 2500);
            return;
          } catch {
            // Soft gate : on reste sur l’écran login pré-rempli, sans vider l’historique local
            localStorage.removeItem(AUTH_KEY);
            setAuthed(false);
            setAuthMode("login");
            setAccessCode(code.trim());
            setFriendName(localStorage.getItem(NAME_KEY) || "");
            docsReady.current = true;
            setError(
              "Ta session a expiré. Un clic sur Google suffit — ton dossier et ton historique sont gardés.",
            );
            return;
          }
        }
      }

      // Hors ligne : garder la session locale si token présent
      localStorage.setItem(CODE_KEY, code.trim());
      localStorage.setItem(AUTH_KEY, "1");
      setAccessCode(code.trim());
      setConversationId(convId);
      setSessionToken(token);
      setDocs(savedDocs);
      if (localMsgs && localMsgs.length > 0) setMessages(localMsgs);
      setFriendName(localStorage.getItem(NAME_KEY) || "");
      setStatus("Hors ligne : session locale restaurée.");
      docsReady.current = true;
      setStep(loadStep());
      setAuthed(true);
    } catch (e) {
      localStorage.removeItem(AUTH_KEY);
      setAuthed(false);
      docsReady.current = true;
      setError(e instanceof Error ? e.message : "Reconnexion impossible");
    } finally {
      setBusy(false);
    }
  }

  async function enterWithGoogle() {
    setError(null);
    if (!accessCode.trim()) {
      setError(
        `Entre le code plateforme (public ${PUBLIC_ACCESS_CODE}, ou le code de ton lycée).`,
      );
      return;
    }
    if (authMode === "signup") {
      if (!friendName.trim() || friendName.trim().length < 2) {
        setError(
          "Indique ton prénom (au moins 2 lettres) — Miss Rahl t’appellera ainsi.",
        );
        return;
      }
      if (!consentData) {
        setError(
          "Coche la case de consentement pour créer ton dossier (données d’orientation).",
        );
        return;
      }
    }
    stashLoginContext(
      accessCode.trim(),
      friendName.trim(),
      authMode,
    );
    loginWithGoogle(authMode);
  }

  async function completeOAuthIfNeeded() {
    const user = await currentUser();
    if (!user) return false;
    const pending = readPendingLoginContext();
    const invite =
      pending.inviteCode ||
      accessCode.trim() ||
      localStorage.getItem(CODE_KEY) ||
      "";
    const intent = pending.authIntent || authMode;
    const name =
      pending.displayName ||
      friendName.trim() ||
      user.name ||
      "";
    if (!invite) {
      setError(
        intent === "login"
          ? "Entre le code plateforme, puis reconnecte-toi avec Google."
          : "Entre ton prénom et le code plateforme, puis clique à nouveau sur Continuer avec Google.",
      );
      return false;
    }
    if (intent === "signup" && (!name || name.length < 2)) {
      setError("Indique ton prénom avant de t’inscrire.");
      return false;
    }
    setBusy(true);
    try {
      const data = await openOAuthSession({
        accessCode: invite,
        friendName: name || undefined,
        serie,
        city,
        budget,
        authIntent: intent,
      });
      setAccessCode(invite);
      const savedDocs = await loadDocs();
      applySession(data, savedDocs, invite);
      docsReady.current = true;
      clearPendingLoginContext();
      void flushOfflineQueue();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connexion Google impossible");
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const authErr = sessionStorage.getItem("miss-rahl-auth-error");
    if (authErr) {
      sessionStorage.removeItem("miss-rahl-auth-error");
      setError(authErr);
      setOauthBooting(false);
    }
    void (async () => {
      const params = new URLSearchParams(window.location.search);
      const justBack = params.get("auth") === "ok" || params.get("src") === "miss-rahl";
      if (justBack) setOauthBooting(true);
      const user = await currentUser();
      if (!user || authed || sessionLoading) {
        setOauthBooting(false);
        return;
      }
      const pending = readPendingLoginContext();
      if (pending.inviteCode || localStorage.getItem(CODE_KEY)) {
        const ok = await completeOAuthIfNeeded();
        if (ok) {
          setOauthBooting(false);
          goTo("home");
        } else {
          setOauthBooting(false);
        }
      } else {
        setOauthBooting(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function logout() {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(CONV_KEY);
    localStorage.removeItem(SESSION_KEY);
    clearStep();
    clearLocalMessages();
    void clearDocs();
    void signOutIdentity();
    docsReady.current = false;
    setAuthed(false);
    setConversationId(null);
    setSessionToken("");
    setMessages([openingFor(friendName)]);
    setDocs({});
    setStep("home");
    setError(null);
    setDeleteConfirm("");
  }

  async function wipeLocalAccountState() {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(CONV_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(NAME_KEY);
    localStorage.removeItem(PROFILE_KEY);
    clearStep();
    clearLocalMessages();
    clearQueue();
    clearPendingLoginContext();
    await clearDocs();
    await signOutIdentity();
    docsReady.current = false;
    setFriendName("");
    setConversationId(null);
    setSessionToken("");
    setMessages([openingFor("")]);
    setDocs({});
    setSerie("");
    setCity("Lomé");
    setBudget("public_ok");
    setStep("home");
    setPendingCount(0);
    setDeleteConfirm("");
    setStatus(null);
    setError(null);
    setAuthed(false);
  }

  async function deleteMyAccount() {
    if (!conversationId) {
      setError("Aucune session active à supprimer.");
      return;
    }
    if (deleteConfirm.trim().toUpperCase() !== "SUPPRIMER") {
      setError(
        "Pour confirmer, tape exactement SUPPRIMER (en majuscules) dans le champ de confirmation.",
      );
      return;
    }
    if (!isOnline()) {
      setError(
        "La suppression définitive nécessite Internet. Reconnecte-toi au réseau, puis réessaie.",
      );
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const code = accessCode.trim() || localStorage.getItem(CODE_KEY) || "";
      const token = sessionToken || localStorage.getItem(SESSION_KEY) || "";
      if (!code || !token) {
        throw new Error(
          "Session incomplète. Reconnecte-toi, puis relance la suppression.",
        );
      }
      const result = await deleteAccountRemote({
        accessCode: code,
        conversationId,
        sessionToken: token,
      });
      sessionStorage.setItem(
        DELETE_NOTICE_KEY,
        result.message ||
          "Ton compte et toutes tes données ont été définitivement effacés. Tu peux t’inscrire à nouveau comme nouvel élève.",
      );
      await wipeLocalAccountState();
      setGateNotice(
        result.message ||
          "Ton compte et toutes tes données ont été définitivement effacés. Tu peux t’inscrire à nouveau comme nouvel élève.",
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Suppression impossible. Réessaie dans un instant.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function exportMyData() {
    const lines = [
      `# Export Miss Rahl — ${friendName || "élève"}`,
      `Date : ${new Date().toLocaleString("fr-FR")}`,
      "",
      "## Profil",
      `- Prénom : ${friendName || "—"}`,
      `- Série déclarée : ${serie || "—"}`,
      `- Ville : ${city}`,
      `- Budget : ${budget}`,
      `- Documents déposés : ${uploadedCount}/8`,
      `- Conversation : ${conversationId || "—"}`,
      "",
      "## Discussion",
      ...messages.map(
        (m) =>
          `### ${m.role === "user" ? "Élève" : "Miss Rahl"}\n\n${m.content}\n`,
      ),
      "",
      "_Export généré pour toi (RGPD). Tu peux aussi supprimer ton compte._",
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `miss-rahl-export-${(friendName || "eleve").toLowerCase()}-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Export Markdown téléchargé.");
    window.setTimeout(() => setStatus(null), 2500);
  }

  function exportParentsPdf() {
    try {
      const result = openParentsPrintView({
        friendName,
        serie,
        city,
        budget,
        docsCount: uploadedCount,
        messages,
      });
      setStatus(
        result.mode === "print"
          ? "Dialogue d’impression ouvert — choisis « Enregistrer en PDF »."
          : "Fichier HTML téléchargé — ouvre-le puis Imprimer → PDF.",
      );
      window.setTimeout(() => setStatus(null), 4000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export PDF impossible");
    }
  }

  function handleMessageFeedback(
    messageIndex: number,
    vote: FeedbackVote,
    note?: string,
  ) {
    if (!conversationId) return;
    const content = messages[messageIndex]?.content ?? "";
    setFeedback(conversationId, messageIndex, vote, note);
    setFeedbackTick((t) => t + 1);
    if (sessionToken) {
      void syncFeedbackRemote({
        accessCode,
        conversationId,
        sessionToken,
        messageIndex,
        vote,
        note,
        messageSnippet: content.slice(0, 280),
      });
    }
    setStatus(vote === "up" ? "Merci pour le feedback 👍" : "Merci — on notera ça.");
    window.setTimeout(() => setStatus(null), 2000);
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || busy || !conversationId) return;
    const next: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      if (!isOnline()) {
        await persist(next, conversationId);
        setMessages([
          ...next,
          {
            role: "assistant",
            content:
              "Je suis en mode hors ligne pour le moment. Ta question est enregistrée — dès qu’Internet revient, rouvre le chat ou renvoie pour que je te réponde.",
          },
        ]);
        setStatus("Message gardé localement. Miss Rahl répondra en ligne.");
        return;
      }
      const content = await callOrient({
        mode: "chat",
        messages: next.map((m) => ({ role: m.role, content: m.content })),
        profileHint: profileHint(),
      });
      const withReply = [...next, { role: "assistant" as const, content }];
      setMessages(withReply);
      await persist(withReply, conversationId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible");
    } finally {
      setBusy(false);
    }
  }

  async function assignDoc(slotId: DocKind, file: File) {
    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const isImage = file.type.startsWith("image/");
    if (!isPdf && !isImage) {
      setError("Envoie une image (JPG/PNG) ou un PDF pour chaque document.");
      return;
    }
    setError(null);
    setStatus(isPdf ? "Enregistrement du PDF…" : "Compression de l’image…");
    try {
      const previous = docs[slotId];
      if (previous?.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previous.previewUrl);
      }
      const uploaded = await fileToUploadedImage(file);
      const nextDocs = { ...docsRef.current, [slotId]: uploaded };
      setDocs(nextDocs);
      setStatus(isPdf ? "PDF enregistré." : "Document compressé et enregistré.");
      if (conversationId) {
        void pushDocsToServer(nextDocs, conversationId, {
          upsert: { [slotId]: uploaded },
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible");
    } finally {
      window.setTimeout(() => setStatus(null), 1800);
    }
  }

  function clearDoc(slotId: DocKind) {
    setDocs((prev) => {
      const copy = { ...prev };
      const existing = copy[slotId];
      if (existing?.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(existing.previewUrl);
      }
      delete copy[slotId];
      if (conversationId) {
        void pushDocsToServer(copy, conversationId, {
          removeSlots: [slotId],
        });
      }
      return copy;
    });
  }

  async function analyzeDocuments() {
    const filled = DOC_SLOTS.filter((s) => docs[s.id]);
    if (filled.length === 0 || !conversationId) {
      setError("Ajoute au moins un bulletin ou relevé avant l’analyse.");
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(`Lecture des notes 0/${filled.length}…`);
    goTo("interview");
    try {
      if (!isOnline()) {
        throw new Error(
          "L’analyse des bulletins nécessite Internet. Tes docs sont déjà sauvegardés — réessaie dès que tu as du réseau.",
        );
      }

      const extractions: string[] = [];
      for (let i = 0; i < filled.length; i++) {
        const slot = filled[i]!;
        const img = docs[slot.id]!;
        setStatus(`Lecture des notes ${i + 1}/${filled.length} — ${slot.shortLabel}…`);
        const extraction = await extractDocument({
          image: {
            mimeType: img.mimeType,
            base64: img.base64,
            label: slot.label,
            slotId: slot.id,
          },
        });
        if (extraction.trim()) extractions.push(extraction);
      }

      if (extractions.length === 0) {
        throw new Error("Aucune note lisible. Réessaie avec des photos plus nettes.");
      }

      setStatus("Rédaction du conseil d’orientation…");
      const content = await adviseFromExtractions({
        extractions: extractions.join("\n\n---\n\n"),
        interviewSummary: interviewSummary(),
        profileHint: profileHint(),
      });

      const next: ChatMessage[] = [
        ...messages,
        {
          role: "user",
          content: `J’ai déposé ${filled.length}/8 document(s) scolaire(s) (${filled.map((f) => f.shortLabel).join(", ")}). Dis-moi ce que tu retiens et continue l’entretien.`,
        },
        { role: "assistant", content },
      ];
      setMessages(next);
      await persist(next, conversationId);
      setStatus(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analyse impossible");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  async function askAboutSchool(school: School) {
    const prompt = `Parle-moi en détail de **${school.shortName}** (${school.name}, ${school.city}). Quelles filières, comment entrer, coût/réalité, pour qui c’est adapté, et points de vigilance ?`;
    goTo("interview");
    setInput(prompt);
    // Auto-send after state flush
    window.setTimeout(() => {
      const el = document.querySelector<HTMLTextAreaElement>(".composer textarea");
      if (el) {
        el.focus();
      }
    }, 50);
    const text = prompt;
    if (busy || !conversationId) {
      setInput(text);
      return;
    }
    const next: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const content = await callOrient({
        mode: "chat",
        messages: next.map((m) => ({ role: m.role, content: m.content })),
        profileHint: profileHint(),
      });
      const withReply = [...next, { role: "assistant" as const, content }];
      setMessages(withReply);
      await persist(withReply, conversationId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible");
      setInput(text);
    } finally {
      setBusy(false);
    }
  }

  if (oauthBooting) {
    return (
      <div className="auth-gate">
        <div className="auth-gate-card">
          <p className="onboarding-accent">Miss Rahl</p>
          <h1>Ouverture…</h1>
          <p className="auth-gate-lead">
            Connexion Google réussie — on prépare ton espace Miss Rahl.
          </p>
          <p className="status">Chargement de ton dossier…</p>
        </div>
      </div>
    );
  }

  if (showLanding) {
    return (
      <LandingPage
        onGetStarted={() => {
          markEnteredApp();
          setAuthMode("signup");
          storeAuthMode("signup");
          setShowLanding(false);
          setShowOnboarding(needsOnboarding());
        }}
        onLogin={() => {
          markEnteredApp();
          setAuthMode("login");
          storeAuthMode("login");
          setShowLanding(false);
          setShowOnboarding(false);
          if (typeof localStorage !== "undefined") {
            localStorage.setItem("miss-rahl-onboarding-done", "1");
          }
        }}
      />
    );
  }

  if (showOnboarding) {
    return (
      <Onboarding
        onDone={(mode) => {
          setAuthMode(mode);
          storeAuthMode(mode);
          setShowOnboarding(false);
        }}
      />
    );
  }

  if (sessionLoading) {
    return (
      <div className="auth-gate">
        <div className="auth-gate-card">
          <p className="status">Reconnexion en cours…</p>
        </div>
      </div>
    );
  }

  if (!authed) {
    const isLogin = authMode === "login";
    return (
      <div className="auth-gate">
        <div className="auth-gate-card">
          <p className="onboarding-accent">
            {isLogin ? "Connexion" : "Inscription"}
          </p>
          <h1>Miss Rahl</h1>
          <p className="auth-gate-lead">
            {isLogin
              ? "Un clic Google retrouve ton dossier, ton chat et tes docs — code déjà mémorisé si tu étais connecté(e)."
              : `Ouvert aux terminales et néo-bacheliers au Togo. Prénom, code ${PUBLIC_ACCESS_CODE}, puis Google.`}
          </p>

          <div className="profile-row">
            {!isLogin && (
              <label className="field">
                Ton prénom
                <input
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  placeholder="Ex. Aïcha"
                  autoComplete="nickname"
                />
              </label>
            )}
            <label className="field">
              Code plateforme
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder={PUBLIC_ACCESS_CODE}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          </div>
          <p className="field-hint">
            Code public 2026 : <strong>{PUBLIC_ACCESS_CODE}</strong>
            {" — "}tu peux aussi utiliser un code lycée si on t’en a donné un.
          </p>

          <div className="oauth-stack">
            {!isLogin && (
              <label className="consent-row">
                <input
                  type="checkbox"
                  checked={consentData}
                  onChange={(e) => setConsentData(e.target.checked)}
                />
                <span>
                  J’accepte que Miss Rahl enregistre mon prénom, mon entretien,
                  mes documents scolaires et mon profil pour m’orienter. Je
                  pourrai exporter ou supprimer ces données depuis Mon compte.
                </span>
              </label>
            )}
            {!accessCode.trim() && (
              <p className="field-hint" role="status">
                Entre d’abord le code plateforme pour activer Google.
              </p>
            )}
            {!isLogin && accessCode.trim() && friendName.trim().length < 2 && (
              <p className="field-hint" role="status">
                Indique ton prénom (au moins 2 lettres) — Miss Rahl t’appellera
                ainsi.
              </p>
            )}
            {!isLogin &&
              accessCode.trim() &&
              friendName.trim().length >= 2 &&
              !consentData && (
                <p className="field-hint" role="status">
                  Coche le consentement pour continuer.
                </p>
              )}
            <button
              className="btn btn-google"
              type="button"
              disabled={
                busy ||
                !accessCode.trim() ||
                (!isLogin && friendName.trim().length < 2) ||
                (!isLogin && !consentData)
              }
              onClick={() => void enterWithGoogle()}
            >
              <GoogleIcon className="btn-google-icon" />
              {busy
                ? "Ouverture de Google…"
                : isLogin
                  ? "Continuer avec Google"
                  : "S’inscrire avec Google"}
            </button>
          </div>

          <p className="auth-switch">
            {isLogin ? (
              <>
                Pas encore de compte ?{" "}
                <button
                  type="button"
                  className="auth-switch-btn"
                  onClick={() => {
                    setAuthMode("signup");
                    storeAuthMode("signup");
                    setError(null);
                  }}
                >
                  Créer un compte
                </button>
              </>
            ) : (
              <>
                Déjà inscrit(e) ?{" "}
                <button
                  type="button"
                  className="auth-switch-btn"
                  onClick={() => {
                    setAuthMode("login");
                    storeAuthMode("login");
                    setError(null);
                  }}
                >
                  Se connecter
                </button>
              </>
            )}
          </p>

          {gateNotice && (
            <p className="status success" role="status">
              {gateNotice}
            </p>
          )}
          {error && (
            <p className="status error" role="alert">
              {friendlyError(error)}
            </p>
          )}
          <p className="auth-legal-links">
            <a href="/confidentialite">Confidentialité</a>
            {" · "}
            <a href="/mentions-legales">Mentions légales</a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`app-shell screen-${step}`}>
      <OfflineBanner
        online={online}
        pending={pendingCount}
        onRetry={() => void flushOfflineQueue()}
        onDiscard={discardOfflineQueue}
      />
      <InstallBanner />
      {step !== "interview" && (
        <header className="topbar">
          <button
            className="brand brand-btn"
            type="button"
            onClick={() => goTo("home")}
          >
            <div className="brand-mark">R</div>
            <div>
              <strong>Miss Rahl</strong>
              <span>
                {friendName || "Orientation"} · {uploadedCount}/8 docs
                {!online ? " · hors ligne" : ""}
              </span>
            </div>
          </button>
          <div className="topbar-actions">
            <button
              className={`pill account-pill ${step === "account" ? "active" : ""}`}
              type="button"
              title="Mon compte"
              aria-label="Mon compte"
              onClick={() => goTo("account")}
            >
              <NavIcon name="user" />
              <span className="account-pill-label">
                {(friendName || "?").trim().slice(0, 1).toUpperCase()}
              </span>
            </button>
          </div>
        </header>
      )}

      {step === "home" && (
        <section className="hero home-screen" id="top">
          <div className="hero-copy">
            <p className="you-are-here" aria-live="polite">
              Tu es sur l’accueil
            </p>
            <h1>Miss Rahl</h1>
            <p>
              {friendName
                ? `${friendName}, choisis ta prochaine étape.`
                : "Orientation post-bac au Togo — une étape à la fois."}
            </p>
          </div>

          {uploadedCount < 8 && (
            <div className="next-step-banner" role="status">
              <strong>Commence léger</strong>
              <p>
                Fais le parcours rapide (5 questions → 3 pistes). Les 8 bulletins
                viennent après, pour affiner — pas pour bloquer.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                style={{ marginTop: "0.65rem" }}
                onClick={() => goTo("quick")}
              >
                Lancer le parcours rapide
              </button>
            </div>
          )}

          <div className="home-nav">
            <p className="home-section-label">Essentiel</p>
            <button
              type="button"
              className="home-nav-card home-nav-card-primary"
              onClick={() => goTo("quick")}
            >
              <span className="home-nav-icon" aria-hidden="true">
                <NavIcon name="check" />
              </span>
              <span className="home-nav-label">Parcours rapide</span>
              <span className="home-nav-desc">
                5 questions → 3 filières possibles, avant les docs.
              </span>
            </button>
            <button
              type="button"
              className="home-nav-card home-nav-card-primary"
              onClick={() => goTo("interview")}
            >
              <span className="home-nav-icon" aria-hidden="true">
                <NavIcon name="chat" />
              </span>
              <span className="home-nav-label">Parler à Miss Rahl</span>
              <span className="home-nav-desc">
                Entretien — une question à la fois, réponses courtes.
              </span>
            </button>
            <button
              type="button"
              className="home-nav-card"
              onClick={() => goTo("documents")}
            >
              <span className="home-nav-icon" aria-hidden="true">
                <NavIcon name="docs" />
              </span>
              <span className="home-nav-label">Mes documents</span>
              <span className="home-nav-desc">
                8 pièces scolaires ({uploadedCount}/8) — pour affiner.
              </span>
            </button>

            <p className="home-section-label">Explorer</p>
            <div className="home-nav-secondary">
              <button
                type="button"
                className="home-nav-card"
                onClick={() => goTo("catalog")}
              >
                <span className="home-nav-icon" aria-hidden="true">
                  <NavIcon name="school" />
                </span>
                <span className="home-nav-label">Écoles</span>
                <span className="home-nav-desc">Catalogue CAMES au Togo.</span>
              </button>
              <button
                type="button"
                className="home-nav-card"
                onClick={() => goTo("checklist")}
              >
                <span className="home-nav-icon" aria-hidden="true">
                  <NavIcon name="check" />
                </span>
                <span className="home-nav-label">Inscriptions</span>
                <span className="home-nav-desc">Dates et pièces à préparer.</span>
              </button>
            </div>

            <button
              type="button"
              className="home-nav-card home-nav-card-muted"
              onClick={() => goTo("account")}
            >
              <span className="home-nav-icon" aria-hidden="true">
                <NavIcon name="user" />
              </span>
              <span className="home-nav-label">Mon compte</span>
              <span className="home-nav-desc">
                Export, déconnexion ou suppression de tes données.
              </span>
            </button>
          </div>
        </section>
      )}

      {step === "quick" && (
        <QuickPath
          friendName={friendName}
          onHome={() => goTo("home")}
          onTalk={() => goTo("interview")}
          onDocs={() => goTo("documents")}
        />
      )}

      {step === "interview" && (
        <section className="panel screen-panel chat-screen" key="interview">
          <div className="chat-top-fixed chat-top-slim">
            <div className="chat-toolbar chat-toolbar-slim">
              <button
                type="button"
                className="chat-tool-btn"
                title="Accueil"
                aria-label="Retour accueil"
                onClick={() => goTo("home")}
              >
                ←
              </button>
              <div className="chat-history-menu">
                <button
                  type="button"
                  className={`chat-tool-btn chat-history-toggle ${historyMenuOpen ? "active" : ""}`}
                  aria-expanded={historyMenuOpen}
                  aria-controls="chat-history-panel"
                  title="Historique des conversations"
                  onClick={() => {
                    const next = !historyMenuOpen;
                    setHistoryMenuOpen(next);
                    if (next) void refreshChatThreads();
                  }}
                >
                  Historique {historyMenuOpen ? "▴" : "▾"}
                </button>
                {historyMenuOpen && (
                  <div
                    id="chat-history-panel"
                    className="chat-history-panel"
                    role="menu"
                    aria-label="Conversations récentes"
                  >
                    <button
                      type="button"
                      className="chat-history-item chat-history-item-new"
                      role="menuitem"
                      disabled={busy}
                      onClick={() => void startNewChat()}
                    >
                      + Nouvelle conversation
                    </button>
                    <button
                      type="button"
                      className="chat-history-item chat-history-item-current"
                      role="menuitem"
                      onClick={() => {
                        setHistoryMenuOpen(false);
                        void refreshChatThreads();
                        setStatus("Conversation actuelle.");
                        window.setTimeout(() => setStatus(null), 1600);
                      }}
                    >
                      Conversation actuelle
                    </button>
                    {chatThreads.length === 0 ? (
                      <p className="chat-history-empty">
                        Pas encore d’autres discussions archivées.
                      </p>
                    ) : (
                      chatThreads.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className="chat-history-item"
                          role="menuitem"
                          title={t.title}
                          disabled={busy}
                          onClick={() => void openThreadFromHistory(t.id)}
                        >
                          {t.title}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="chat-tool-btn"
                title="Nouvelle conversation"
                aria-label="Nouvelle conversation"
                disabled={busy}
                onClick={() => void startNewChat()}
              >
                ✎+
              </button>
            </div>
            {cloudDocsCount > uploadedCount && (
              <div className="docs-sync-banner" role="status">
                <p>
                  {cloudDocsCount} document(s) annoncés côté serveur,{" "}
                  {uploadedCount} récupéré(s) ici. Ouvre Docs pour resynchroniser.
                </p>
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => goTo("documents")}
                >
                  Ouvrir Docs
                </button>
              </div>
            )}
          </div>

          <div className="chat-panel-open">
            <div
              className="chat chat-readable chat-expanded"
              ref={chatScrollRef}
              onScroll={onChatScroll}
            >
              {messages.map((m, i) => (
                <ChatTurn
                  key={`${m.role}-${i}-${feedbackTick}`}
                  role={m.role}
                  content={m.content}
                  index={i}
                  showActions={m.role === "assistant" && !busy}
                  feedback={
                    m.role === "assistant"
                      ? getFeedback(conversationId, i)
                      : null
                  }
                  onFeedback={(vote, note) =>
                    handleMessageFeedback(i, vote, note)
                  }
                />
              ))}
              {busy && (
                <div className="chat-turn chat-turn-assistant">
                  <div className="chat-assistant-body chat-thinking">
                    Réflexion en cours…
                  </div>
                </div>
              )}
              <div ref={chatEnd} />
            </div>

            {showScrollDown && (
              <button
                type="button"
                className="chat-jump-bottom"
                onClick={scrollChatToBottom}
                aria-label="Aller en bas de la discussion"
              >
                ↓ Bas
              </button>
            )}

            <div className="composer-shell">
              <div className="composer composer-pill composer-dock">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Répondre à Miss Rahl…"
                  rows={1}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                />
                <button
                  className="btn btn-primary composer-send"
                  type="button"
                  disabled={busy || !input.trim()}
                  aria-busy={busy}
                  onClick={() => void sendMessage()}
                >
                  {busy ? "…" : "Envoyer"}
                </button>
              </div>
            </div>
            {status && (
              <p className="status chat-status" role="status">
                {status}
              </p>
            )}
            {error && (
              <p className="status error chat-status" role="alert">
                {friendlyError(error)}
              </p>
            )}
          </div>
        </section>
      )}

      {step === "documents" && (
        <section className="panel screen-panel" key="documents">
          <div className="panel-head">
            <div>
              <button
                className="screen-back"
                type="button"
                onClick={() => goTo("home")}
              >
                ← Accueil
              </button>
              <h2>Documents</h2>
              <p>
                6 bulletins semestriels + Bac I + Bac II — {uploadedCount}/8
                déposés.
              </p>
            </div>
          </div>
          <div className="panel-body step-panel">
            <div className="profile-row">
              <label className="field">
                Série du bac
                <select
                  value={serie}
                  onChange={(e) => setSerie(e.target.value)}
                >
                  <option value="">Pas encore sûr(e)</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="D">D</option>
                  <option value="E">E</option>
                  <option value="F">F / technique</option>
                  <option value="G">G</option>
                </select>
              </label>
              <label className="field">
                Ville préférée
                <select value={city} onChange={(e) => setCity(e.target.value)}>
                  <option>Lomé</option>
                  <option>Kara</option>
                  <option>Peu importe</option>
                </select>
              </label>
              <label className="field">
                Budget
                <select
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                >
                  <option value="public_ok">Public / serré</option>
                  <option value="prive_ok">Privé possible</option>
                  <option value="unknown">À discuter</option>
                </select>
              </label>
            </div>

            <p className="docs-intro">
              Photo ou PDF. Miss Rahl lit ce qui est{" "}
              <strong>écrit sur le document</strong> (classe, série, semestre)
              et signale si ça ne correspond pas au case choisi.
            </p>
            <div className="docs-sync-actions">
              <button
                type="button"
                className="btn btn-soft"
                disabled={busy || !conversationId}
                aria-busy={busy && !!docsSyncFeedback}
                onClick={() => void resyncAllDocs()}
              >
                {busy && docsSyncFeedback?.startsWith("Synchronisation")
                  ? "Synchronisation…"
                  : "Resynchroniser cloud"}
              </button>
              {docsSyncFeedback && (
                <p
                  className={`docs-sync-feedback ${
                    docsSyncFeedback.startsWith("Échec")
                      ? "docs-sync-feedback-error"
                      : docsSyncFeedback.startsWith("Sync OK")
                        ? "docs-sync-feedback-ok"
                        : ""
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  {docsSyncFeedback}
                </p>
              )}
            </div>
            {cloudDocsCount > uploadedCount && (
              <div className="docs-sync-banner" role="status">
                <p>
                  Le serveur annonçait {cloudDocsCount}/8, mais seulement{" "}
                  {uploadedCount} fichier(s) sont récupérables. Clique{" "}
                  <strong>Resynchroniser cloud</strong> — s’il ne reste rien dans
                  le cloud, re-dépose tes bulletins ici.
                </p>
              </div>
            )}

            <div className="doc-section">
              <h3>Bulletins semestriels (6)</h3>
              <div className="doc-grid">
                {DOC_SLOTS.filter((s) => s.group === "bulletins").map(
                  (slot) => (
                    <DocCard
                      key={slot.id}
                      slot={slot}
                      image={docs[slot.id]}
                      inputRef={(el) => {
                        slotFileRefs.current[slot.id] = el;
                      }}
                      onPick={() => slotFileRefs.current[slot.id]?.click()}
                      onFile={(file) => void assignDoc(slot.id, file)}
                      onClear={() => clearDoc(slot.id)}
                      onPreviewPdf={(img) =>
                        setPdfPreview({ image: img, title: slot.label })
                      }
                    />
                  ),
                )}
              </div>
            </div>

            <div className="doc-section">
              <h3>Relevés bac (2)</h3>
              <div className="doc-grid">
                {DOC_SLOTS.filter((s) => s.group === "bac").map((slot) => (
                  <DocCard
                    key={slot.id}
                    slot={slot}
                    image={docs[slot.id]}
                    inputRef={(el) => {
                      slotFileRefs.current[slot.id] = el;
                    }}
                    onPick={() => slotFileRefs.current[slot.id]?.click()}
                    onFile={(file) => void assignDoc(slot.id, file)}
                    onClear={() => clearDoc(slot.id)}
                    onPreviewPdf={(img) =>
                      setPdfPreview({ image: img, title: slot.label })
                    }
                  />
                ))}
              </div>
            </div>

            <div className="actions-row">
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || uploadedCount === 0}
                aria-busy={busy}
                onClick={() => void analyzeDocuments()}
              >
                {busy
                  ? "Analyse en cours…"
                  : `Analyser et conseiller (${uploadedCount}/8)`}
              </button>
            </div>
            {uploadedCount === 0 && (
              <p className="field-hint" role="status">
                Ajoute au moins un document (photo ou PDF) pour lancer
                l’analyse.
              </p>
            )}
            {status && (
              <p className="status" role="status">
                {status}
              </p>
            )}
            {error && (
              <p className="status error" role="alert">
                {friendlyError(error)}
              </p>
            )}
          </div>
        </section>
      )}

      {step === "catalog" && (
        <section className="panel screen-panel" key="catalog">
          <div className="panel-head">
            <div>
              <button
                className="screen-back"
                type="button"
                onClick={() => goTo("home")}
              >
                ← Accueil
              </button>
              <h2>Catalogue écoles</h2>
              <p>Établissements CAMES au Togo.</p>
            </div>
          </div>
          <div className="panel-body step-panel">
            <Catalog
              onAsk={() => goTo("interview")}
              onAskSchool={(school) => void askAboutSchool(school)}
            />
            {error && (
              <p className="status error" role="alert">
                {friendlyError(error)}
              </p>
            )}
          </div>
        </section>
      )}

      {step === "checklist" && (
        <section className="panel screen-panel" key="checklist">
          <div className="panel-head">
            <div>
              <button
                className="screen-back"
                type="button"
                onClick={() => goTo("home")}
              >
                ← Accueil
              </button>
              <h2>Checklist inscriptions</h2>
              <p>
                Deadlines et pièces — données sourcées, jamais inventées par
                l’IA.
              </p>
            </div>
          </div>
          <div className="panel-body step-panel">
            <ChecklistPage
              conversationId={conversationId}
              onAskMissRahl={(prompt) => {
                setInput(prompt);
                goTo("interview");
              }}
            />
          </div>
        </section>
      )}

      {step === "account" && (
        <section
          className="panel screen-panel account-danger"
          key="account"
          aria-labelledby="delete-title"
        >
          <div className="panel-head">
            <div>
              <button
                className="screen-back"
                type="button"
                onClick={() => goTo("home")}
              >
                ← Accueil
              </button>
              <h2 id="delete-title">Mon compte</h2>
              <p>
                Déconnexion simple, ou suppression définitive de ton dossier
                Miss Rahl.
              </p>
            </div>
          </div>
          <div className="panel-body step-panel">
            <div className="account-block">
              <h3>Session</h3>
              <p className="account-meta">
                Connecté(e) en tant que <strong>{friendName || "élève"}</strong>
                {accessCode ? " · code plateforme actif" : ""}.
              </p>
              <div className="actions-row">
                <button
                  className="btn btn-soft"
                  type="button"
                  onClick={() => void exportMyData()}
                >
                  Export Markdown
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => exportParentsPdf()}
                >
                  Synthèse PDF parents
                </button>
                <button
                  className="btn btn-soft"
                  type="button"
                  onClick={logout}
                >
                  Se déconnecter
                </button>
              </div>
              {status && <p className="status">{status}</p>}
            </div>

            <div className="account-block account-block-danger">
              <h3>Supprimer mon compte</h3>
              <p>
                Action définitive : discussions, photos/PDF, profil et lien
                Google sur Miss Rahl seront effacés. Une future inscription
                repartira de zéro.
              </p>
              <ul className="account-delete-list">
                <li>Discussions avec Miss Rahl</li>
                <li>Bulletins / photos / PDF synchronisés</li>
                <li>Profil (prénom, série, préférences)</li>
                <li>Dossier associé à ce compte Google</li>
              </ul>
              <label className="field">
                Tape <strong>SUPPRIMER</strong> pour confirmer
                <input
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  placeholder="SUPPRIMER"
                  autoComplete="off"
                  disabled={busy}
                />
              </label>
              <div className="actions-row">
                <button
                  className="btn btn-danger"
                  type="button"
                  disabled={
                    busy ||
                    deleteConfirm.trim().toUpperCase() !== "SUPPRIMER"
                  }
                  onClick={() => void deleteMyAccount()}
                >
                  Effacer définitivement mon compte
                </button>
              </div>
            </div>
            {error && (
              <p className="status error" role="alert">
                {friendlyError(error)}
              </p>
            )}
          </div>
        </section>
      )}

      <nav className="bottom-nav" aria-label="Navigation principale">
        <button
          type="button"
          className={step === "home" ? "active" : ""}
          aria-current={step === "home" ? "page" : undefined}
          onClick={() => goTo("home")}
        >
          <NavIcon name="home" />
          <span>Accueil</span>
        </button>
        <button
          type="button"
          className={step === "interview" ? "active" : ""}
          aria-current={step === "interview" ? "page" : undefined}
          onClick={() => goTo("interview")}
        >
          <NavIcon name="chat" />
          <span>Parler</span>
        </button>
        <button
          type="button"
          className={step === "documents" ? "active" : ""}
          aria-current={step === "documents" ? "page" : undefined}
          onClick={() => goTo("documents")}
        >
          <NavIcon name="docs" />
          <span>Docs</span>
        </button>
        <button
          type="button"
          className={step === "checklist" ? "active" : ""}
          aria-current={step === "checklist" ? "page" : undefined}
          onClick={() => goTo("checklist")}
        >
          <NavIcon name="check" />
          <span>Inscrip.</span>
        </button>
        <button
          type="button"
          className={step === "catalog" ? "active" : ""}
          aria-current={step === "catalog" ? "page" : undefined}
          onClick={() => goTo("catalog")}
        >
          <NavIcon name="school" />
          <span>Écoles</span>
        </button>
      </nav>
      {pdfPreview && (
        <PdfPreviewModal
          image={pdfPreview.image}
          title={pdfPreview.title}
          onClose={() => setPdfPreview(null)}
        />
      )}
    </div>
  );
}

function DocCard({
  slot,
  image,
  inputRef,
  onPick,
  onFile,
  onClear,
  onPreviewPdf,
}: {
  slot: (typeof DOC_SLOTS)[number];
  image?: UploadedImage;
  inputRef: (el: HTMLInputElement | null) => void;
  onPick: () => void;
  onFile: (file: File) => void;
  onClear: () => void;
  onPreviewPdf?: (image: UploadedImage) => void;
}) {
  const isPdf =
    !!image &&
    (image.mimeType === "application/pdf" ||
      image.name.toLowerCase().endsWith(".pdf"));

  return (
    <div className={`doc-card ${image ? "filled" : ""}`}>
      <div className="doc-card-head">
        <strong>{slot.shortLabel}</strong>
        {image ? <span className="tag">OK</span> : <span className="tag quiet">Manquant</span>}
      </div>
      <p>{slot.hint}</p>
      {image ? (
        <div className="doc-preview">
          {isPdf ? (
            <button
              type="button"
              className="pdf-preview pdf-preview-btn"
              title={`Aperçu · ${image.name}`}
              onClick={() => onPreviewPdf?.(image)}
            >
              <span>PDF</span>
              <small>{image.name}</small>
              <em>Voir les pages</em>
            </button>
          ) : (
            <img src={image.previewUrl} alt={slot.label} />
          )}
          <div className="doc-card-actions">
            {isPdf && (
              <button
                className="btn btn-soft"
                type="button"
                onClick={() => onPreviewPdf?.(image)}
              >
                Aperçu
              </button>
            )}
            <button className="btn btn-soft" type="button" onClick={onPick}>
              Remplacer
            </button>
            <button className="btn btn-soft" type="button" onClick={onClear}>
              Retirer
            </button>
          </div>
        </div>
      ) : (
        <button className="btn btn-soft" type="button" onClick={onPick}>
          Photo ou PDF
        </button>
      )}
      <input
        ref={inputRef}
        className="file-input"
        type="file"
        accept="image/*,application/pdf,.pdf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Catalog({
  onAsk,
  onAskSchool,
}: {
  onAsk: () => void;
  onAskSchool: (school: School) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(SCHOOLS[0]?.id ?? null);
  const [filter, setFilter] = useState<"all" | "public" | "prive" | "inter_etats">("all");

  const visible = SCHOOLS.filter((s) => filter === "all" || s.type === filter);

  return (
    <div className="school-grid catalog-light">
      <div className="catalog-filters">
        {(
          [
            ["all", "Toutes"],
            ["public", "Public"],
            ["prive", "Privé"],
            ["inter_etats", "Inter-États"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`filter-chip ${filter === id ? "active" : ""}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="docs-intro">
        {visible.length} établissements CAMES · « Demander à Miss Rahl » pour une fiche détaillée.
        Les écoles sans filières CAMES listées ont été retirées.
      </p>
      {visible.map((school) => (
        <SchoolRow
          key={school.id}
          school={school}
          open={openId === school.id}
          onToggle={() => setOpenId((id) => (id === school.id ? null : school.id))}
          onAskSchool={() => onAskSchool(school)}
        />
      ))}
      <div className="actions-row">
        <button className="btn btn-primary" type="button" onClick={onAsk}>
          Retour à l’entretien
        </button>
      </div>
    </div>
  );
}

function SchoolRow({
  school,
  open,
  onToggle,
  onAskSchool,
}: {
  school: School;
  open: boolean;
  onToggle: () => void;
  onAskSchool: () => void;
}) {
  const typeLabel =
    school.type === "public" ? "Public" : school.type === "prive" ? "Privé" : "Inter-États";

  return (
    <article className={`school-card compact ${open ? "open" : ""}`}>
      <button type="button" className="school-toggle" onClick={onToggle} aria-expanded={open}>
        <div className="school-toggle-main">
          <h3>{school.shortName}</h3>
          <span className={`tag ${school.type}`}>{typeLabel}</span>
          <span className="tag cames">{CAMES_LABEL[school.camesStatus]}</span>
          <span className="tag">{school.city}</span>
          <span className="tag quiet">{school.programs.length} filières</span>
        </div>
        <span className="chevron" aria-hidden>
          {open ? "−" : "+"}
        </span>
      </button>

      {!open && <p className="school-one-liner">{school.summary}</p>}

      {open && (
        <div className="school-details">
          <p className="school-one-liner">{school.summary}</p>
          {school.website && (
            <p className="school-website">
              <a href={school.website} target="_blank" rel="noreferrer noopener">
                Site web officiel
              </a>
              <span className="school-website-url"> · {school.website.replace(/^https?:\/\//, "")}</span>
            </p>
          )}
          <p className="tuition-line">{school.camesNote}</p>
          <p className="tuition-line">{school.tuitionReality}</p>
          <ul className="program-list">
            {school.programs.map((p) => (
              <li key={p.id}>
                <div className="program-top">
                  <strong>{p.name}</strong>
                  <div className="meta">
                    <span>{ACCESS_LABEL[p.access]}</span>
                    <span className={HARD.includes(p.difficulty) ? "hard" : ""}>
                      {shortDifficulty(p.difficulty)}
                    </span>
                    <span>Bac {p.bacSeries.join("/")}</span>
                  </div>
                </div>
                <p className="program-blurb">{p.workloadReality}</p>
                <p className="program-deadline">{p.deadlinesHint}</p>
              </li>
            ))}
          </ul>
          <div className="actions-row">
            <button className="btn btn-primary" type="button" onClick={onAskSchool}>
              Demander à Miss Rahl
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function shortDifficulty(d: Difficulty): string {
  switch (d) {
    case "accessible":
      return "Accessible";
    case "exigeant":
      return "Exigeant";
    case "tres_exigeant":
      return "Très exigeant";
    case "elite":
      return "Élite";
    default: {
      const _exhaustive: never = d;
      return _exhaustive;
    }
  }
}
