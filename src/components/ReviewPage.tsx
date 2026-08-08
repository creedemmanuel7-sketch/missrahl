import { useEffect, useRef, useState } from "react";
import { MarkdownMessage } from "./MarkdownMessage";
import {
  UsageLineChart,
  UsageProviderBars,
  UsageStackedBars,
} from "./UsageCharts";
import {
  analyzeChoice,
  archiveConversation,
  fetchUsageStats,
  getConversation,
  listArchivedConversations,
  listConversations,
  restoreConversation,
  type ConversationRow,
} from "../lib/history";

type UsageRange = "7d" | "30d" | "90d" | "month";
type UsageState = {
  range: UsageRange;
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
};

const STORAGE_KEY = "boussole-review-code";
/** Session navigateur seulement — fermer l’onglet = re-PIN */
const UNLOCKED_KEY = "miss-rahl-review-unlocked";
const UNLOCKED_AT_KEY = "miss-rahl-review-unlocked-at";
const SESSION_MAX_MS = 1000 * 60 * 60 * 4; // 4 h

type MentorView = "active" | "archived";

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "activité inconnue";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "activité inconnue";
  return d.toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function authLabel(provider: string | null | undefined): string {
  switch (provider) {
    case "google":
      return "Google";
    case "pin":
      return "Code secret";
    case null:
    case undefined:
    case "":
      return "Connexion ?";
    default:
      return provider;
  }
}

function deviceLabel(device: string | null | undefined): string {
  switch (device) {
    case "mobile":
      return "Mobile";
    case "desktop":
      return "Ordinateur";
    case "tablet":
      return "Tablette";
    case null:
    case undefined:
    case "":
      return "Appareil ?";
    default:
      return device;
  }
}

function locationLabel(c: ConversationRow): string {
  const parts = [c.geoCity, c.geoCountry].filter(Boolean);
  if (parts.length) return parts.join(", ");
  if (c.city) return c.city;
  return "lieu ?";
}

function ConversationMeta({ c }: { c: ConversationRow }) {
  return (
    <>
      <span className="review-item-line">
        {c.email || "email non renseigné"}
      </span>
      <span className="review-item-line">
        {authLabel(c.authProvider)} · {deviceLabel(c.deviceType)}
      </span>
      <span className="review-item-line">
        {locationLabel(c)} · {formatWhen(c.lastActiveAt || c.updatedAt)}
      </span>
      <span className="review-item-line">
        {c.docsCount}/8 docs · {c.serie || "série ?"}
      </span>
    </>
  );
}

export function ReviewPage() {
  const [reviewCode, setReviewCode] = useState(
    () => localStorage.getItem(STORAGE_KEY) || "",
  );
  const [unlocked, setUnlocked] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(() => {
    const code = localStorage.getItem(STORAGE_KEY);
    const unlocked = sessionStorage.getItem(UNLOCKED_KEY) === "1";
    const at = Number(sessionStorage.getItem(UNLOCKED_AT_KEY) || "0");
    const fresh = unlocked && at > 0 && Date.now() - at < SESSION_MAX_MS;
    return !!code && fresh;
  });
  const [view, setView] = useState<MentorView>("active");
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    conversation: ConversationRow;
    messages: { role: string; content: string }[];
    adviceNotes: { id: number; content: string }[];
  } | null>(null);
  const [statedChoice, setStatedChoice] = useState("");
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deadlineAlert, setDeadlineAlert] = useState<string | null>(null);
  const [usageRange, setUsageRange] = useState<UsageRange>("30d");
  const [usage, setUsage] = useState<UsageState | null>(null);
  const restoring = useRef(false);

  async function loadUsage(code: string, range: UsageRange = usageRange) {
    try {
      const data = await fetchUsageStats(code.trim(), range);
      setUsage(data);
    } catch {
      setUsage(null);
    }
  }

  useEffect(() => {
    if (restoring.current) return;
    const code = localStorage.getItem(STORAGE_KEY);
    const unlocked = sessionStorage.getItem(UNLOCKED_KEY) === "1";
    const at = Number(sessionStorage.getItem(UNLOCKED_AT_KEY) || "0");
    const fresh = unlocked && at > 0 && Date.now() - at < SESSION_MAX_MS;
    if (!code || !fresh) {
      sessionStorage.removeItem(UNLOCKED_KEY);
      sessionStorage.removeItem(UNLOCKED_AT_KEY);
      setSessionLoading(false);
      return;
    }
    restoring.current = true;
    void unlockWith(code).finally(() => {
      restoring.current = false;
      setSessionLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!unlocked || !selectedId) return;
    void loadDetail(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, selectedId]);

  async function loadList(code: string, nextView: MentorView) {
    const data =
      nextView === "archived"
        ? await listArchivedConversations(code)
        : await listConversations(code);
    setConversations(data.conversations);
    setSelectedId(data.conversations[0]?.id ?? null);
    if (!data.conversations.length) {
      setDetail(null);
      setAnalysis(null);
    }
    return data.conversations;
  }

  async function unlockWith(code: string) {
    setBusy(true);
    setError(null);
    try {
      localStorage.setItem(STORAGE_KEY, code.trim());
      sessionStorage.setItem(UNLOCKED_KEY, "1");
      sessionStorage.setItem(UNLOCKED_AT_KEY, String(Date.now()));
      // Nettoyer ancien unlock permanent
      localStorage.removeItem("boussole-review-unlocked");
      setReviewCode(code.trim());
      setView("active");
      await loadList(code.trim(), "active");
      setUnlocked(true);
      void (async () => {
        try {
          const res = await fetch("/api/deadlines");
          if (!res.ok) return;
          const data = (await res.json()) as {
            needsReviewCount?: number;
            refreshedAt?: string | null;
          };
          if (data.needsReviewCount && data.needsReviewCount > 0) {
            setDeadlineAlert(
              `${data.needsReviewCount} source(s) de deadlines à revoir (sync ${
                data.refreshedAt
                  ? new Date(data.refreshedAt).toLocaleDateString("fr-FR")
                  : "—"
              }).`,
            );
          } else {
            setDeadlineAlert(null);
          }
        } catch {
          setDeadlineAlert(null);
        }
      })();
      void loadUsage(code.trim(), "30d");
    } catch (e) {
      sessionStorage.removeItem(UNLOCKED_KEY);
      sessionStorage.removeItem(UNLOCKED_AT_KEY);
      setUnlocked(false);
      setError(e instanceof Error ? e.message : "Accès refusé");
    } finally {
      setBusy(false);
    }
  }

  async function unlock() {
    await unlockWith(reviewCode);
  }

  async function switchView(next: MentorView) {
    if (next === view) return;
    setBusy(true);
    setError(null);
    try {
      setView(next);
      await loadList(reviewCode.trim(), next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setBusy(false);
    }
  }

  async function loadDetail(id: string) {
    setBusy(true);
    setError(null);
    try {
      const data = await getConversation(reviewCode.trim(), id);
      setDetail(data);
      setStatedChoice(data.conversation.statedChoice || "");
      setAnalysis(data.adviceNotes[0]?.content ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setBusy(false);
    }
  }

  async function runAnalysis() {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    try {
      const data = await analyzeChoice({
        reviewCode: reviewCode.trim(),
        conversationId: selectedId,
        statedChoice: statedChoice.trim() || undefined,
      });
      setAnalysis(data.analysis);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analyse impossible");
    } finally {
      setBusy(false);
    }
  }

  async function hideFromMentor() {
    if (!selectedId) return;
    if (
      !window.confirm(
        "Retirer cet élève de ton interface ? Ses données restent dans le système — tu pourras le récupérer dans « Élèves retirés ».",
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await archiveConversation(reviewCode.trim(), selectedId);
      await loadList(reviewCode.trim(), "active");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Retrait impossible");
    } finally {
      setBusy(false);
    }
  }

  async function bringBack() {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    try {
      await restoreConversation(reviewCode.trim(), selectedId);
      setView("active");
      await loadList(reviewCode.trim(), "active");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Récupération impossible");
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    sessionStorage.removeItem(UNLOCKED_KEY);
    sessionStorage.removeItem(UNLOCKED_AT_KEY);
    localStorage.removeItem("boussole-review-unlocked");
    setUnlocked(false);
    setConversations([]);
    setDetail(null);
    setSelectedId(null);
    setView("active");
  }

  if (sessionLoading) {
    return (
      <div className="app-shell">
        <section className="panel" style={{ marginTop: "2rem" }}>
          <div className="panel-body">
            <p className="status">Reconnexion mentor…</p>
          </div>
        </section>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="app-shell">
        <section className="panel" style={{ marginTop: "2rem" }}>
          <div className="panel-head">
            <div>
              <h2>Suivi mentor</h2>
              <p>
                Accès protégé par code PIN. Le lien <code>/suivi</code> seul ne
                suffit pas — saisis le code mentor à chaque session navigateur.
              </p>
            </div>
          </div>
          <div className="panel-body">
            <label className="field">
              Code mentor (PIN)
              <input
                type="password"
                value={reviewCode}
                onChange={(e) => setReviewCode(e.target.value)}
                placeholder="Code mentor"
                autoComplete="current-password"
                onKeyDown={(e) => {
                  if (e.key === "Enter") void unlock();
                }}
              />
            </label>
            <div className="actions-row">
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy}
                onClick={() => void unlock()}
              >
                Ouvrir le suivi
              </button>
              <a className="btn btn-soft" href="/">
                Retour orientation
              </a>
            </div>
            {error && <p className="status error">{error}</p>}
          </div>
        </section>
      </div>
    );
  }

  const isArchivedView = view === "archived";

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/suivi">
          <div className="brand-mark">M</div>
          <div>
            <strong>Suivi Miss Rahl</strong>
            <span>Historique & conseil mentor</span>
          </div>
        </a>
        <div className="topbar-actions">
          <a className="pill" href="/">
            App amie
          </a>
          <button className="pill logout-pill" type="button" onClick={logout}>
            Déconnexion
          </button>
        </div>
      </header>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>
              {isArchivedView
                ? "Élèves retirés de l’interface"
                : "Élèves suivis"}
            </h2>
            <p>
              {isArchivedView
                ? "Ils restent dans le système. Récupère-les pour les revoir dans la liste principale, avec leurs discussions."
                : "Retirer un élève le masque ici seulement — ses données et discussions restent intactes."}
            </p>
          </div>
        </div>
        <div className="panel-body">
          {deadlineAlert && (
            <p className="mentor-alert" role="status">
              {deadlineAlert} Les dates checklist restent indicatives jusqu’à
              validation.
            </p>
          )}

          {usage && (
            <div className="usage-panel" aria-label="Consommation tokens IA">
              <div className="usage-panel-head">
                <strong>Consommation IA (tokens)</strong>
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => void loadUsage(reviewCode.trim(), usageRange)}
                >
                  Rafraîchir
                </button>
              </div>

              <div className="usage-range-tabs" role="tablist">
                {(
                  [
                    ["7d", "7 jours"],
                    ["30d", "30 jours"],
                    ["90d", "3 mois"],
                    ["month", "Mois"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    className={`usage-range-tab ${usageRange === id ? "active" : ""}`}
                    aria-selected={usageRange === id}
                    onClick={() => {
                      setUsageRange(id);
                      void loadUsage(reviewCode.trim(), id);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="usage-kpi-row">
                <div className="usage-kpi">
                  <span>Période</span>
                  <strong>{usage.periodTokens.toLocaleString("fr-FR")}</strong>
                </div>
                <div className="usage-kpi">
                  <span>Cumul total</span>
                  <strong>{usage.totalTokens.toLocaleString("fr-FR")}</strong>
                </div>
                <div className="usage-kpi">
                  <span>24 h</span>
                  <strong>
                    {usage.last24h
                      .reduce((s, p) => s + p.totalTokens, 0)
                      .toLocaleString("fr-FR")}
                  </strong>
                </div>
              </div>

              <p className="usage-chart-label">Courbe journalière (total)</p>
              <UsageLineChart series={usage.series} metric="total" />

              <p className="usage-chart-label">
                Barres empilées · Mistral / Gemini / Groq
              </p>
              <div className="usage-legend">
                <span>
                  <i style={{ background: "#1a433a" }} /> Mistral
                </span>
                <span>
                  <i style={{ background: "#e85d04" }} /> Gemini
                </span>
                <span>
                  <i style={{ background: "#2a9d8f" }} /> Groq
                </span>
              </div>
              <UsageStackedBars series={usage.series} />

              <p className="usage-chart-label">Répartition cumulée</p>
              <UsageProviderBars byProvider={usage.byProvider} />
            </div>
          )}
          <div className="review-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={!isArchivedView}
              className={`review-tab ${!isArchivedView ? "active" : ""}`}
              disabled={busy}
              onClick={() => void switchView("active")}
            >
              Suivis
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isArchivedView}
              className={`review-tab ${isArchivedView ? "active" : ""}`}
              disabled={busy}
              onClick={() => void switchView("archived")}
            >
              Élèves retirés
            </button>
          </div>

          <div className="review-layout">
            <aside className="review-list">
              {conversations.length === 0 && (
                <p className="status">
                  {isArchivedView
                    ? "Aucun élève retiré pour le moment."
                    : "Aucun élève encore."}
                </p>
              )}
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`review-item ${selectedId === c.id ? "active" : ""}`}
                  onClick={() => setSelectedId(c.id)}
                >
                  <strong>{c.friendName}</strong>
                  <ConversationMeta c={c} />
                </button>
              ))}
            </aside>

            <div className="review-detail">
              {!detail && <p className="status">Sélectionne un élève.</p>}
              {detail && (
                <>
                  <div className="meta review-detail-meta">
                    <span>{detail.conversation.email || "email ?"}</span>
                    <span>{authLabel(detail.conversation.authProvider)}</span>
                    <span>{deviceLabel(detail.conversation.deviceType)}</span>
                    <span>{locationLabel(detail.conversation)}</span>
                    <span>
                      Actif {formatWhen(
                        detail.conversation.lastActiveAt ||
                          detail.conversation.updatedAt,
                      )}
                    </span>
                    <span>{detail.conversation.budget || "budget ?"}</span>
                    <span>{detail.messages.length} messages</span>
                  </div>

                  <div className="actions-row">
                    {isArchivedView ? (
                      <button
                        className="btn btn-primary"
                        type="button"
                        disabled={busy}
                        onClick={() => void bringBack()}
                      >
                        Récupérer dans la liste principale
                      </button>
                    ) : (
                      <button
                        className="btn btn-soft"
                        type="button"
                        disabled={busy}
                        onClick={() => void hideFromMentor()}
                      >
                        Retirer de mon interface
                      </button>
                    )}
                  </div>

                  {!isArchivedView && (
                    <>
                      <label className="field">
                        Choix qu’elle envisage (pour ton analyse)
                        <input
                          value={statedChoice}
                          onChange={(e) => setStatedChoice(e.target.value)}
                          placeholder="Ex. Médecine UL / IAI / Commerce IAEC…"
                        />
                      </label>

                      <div className="actions-row">
                        <button
                          className="btn btn-primary"
                          type="button"
                          disabled={busy}
                          onClick={() => void runAnalysis()}
                        >
                          Analyser le choix / alternatives
                        </button>
                      </div>

                      {analysis && (
                        <div
                          className="bubble assistant"
                          style={{ maxWidth: "100%", marginTop: "1rem" }}
                        >
                          <MarkdownMessage content={analysis} />
                        </div>
                      )}
                    </>
                  )}

                  <h3 className="review-thread-title">Fil avec Miss Rahl</h3>
                  <div className="chat review-chat">
                    {detail.messages.map((m, i) => (
                      <div
                        key={i}
                        className={`bubble ${m.role === "user" ? "user" : "assistant"}`}
                      >
                        {m.role === "assistant" ? (
                          <MarkdownMessage content={m.content} />
                        ) : (
                          m.content
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {error && <p className="status error">{error}</p>}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
