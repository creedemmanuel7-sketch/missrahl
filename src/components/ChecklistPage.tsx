import { useEffect, useMemo, useState } from "react";
import {
  INSCRIPTION_ITEMS,
  KIND_LABEL,
  type InscriptionItem,
  type InscriptionKind,
} from "../data/inscriptions";

const CHECK_KEY = "miss-rahl-inscription-checks";

function loadChecks(conversationId: string | null): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(
      `${CHECK_KEY}:${conversationId || "local"}`,
    );
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    return {};
  }
}

function saveChecks(
  conversationId: string | null,
  checks: Record<string, boolean>,
) {
  localStorage.setItem(
    `${CHECK_KEY}:${conversationId || "local"}`,
    JSON.stringify(checks),
  );
}

function formatVerified(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ChecklistPage({
  conversationId,
  onAskMissRahl,
}: {
  conversationId: string | null;
  onAskMissRahl: (prompt: string) => void;
}) {
  const [checks, setChecks] = useState<Record<string, boolean>>(() =>
    loadChecks(conversationId),
  );
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState<InscriptionKind | "all">("all");
  const [remoteNote, setRemoteNote] = useState<string | null>(null);

  useEffect(() => {
    setChecks(loadChecks(conversationId));
  }, [conversationId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/deadlines");
        if (!res.ok) return;
        const data = (await res.json()) as {
          source?: string;
          refreshedAt?: string | null;
          needsReviewCount?: number;
        };
        if (cancelled) return;
        if (data.source === "static") {
          setRemoteNote(
            "Checklist locale (fallback). Les dates restent à confirmer sur les sites officiels.",
          );
        } else if (data.refreshedAt) {
          setRemoteNote(
            `Dernière synchro serveurs : ${formatVerified(data.refreshedAt)}${
              data.needsReviewCount
                ? ` · ${data.needsReviewCount} source(s) à revoir`
                : ""
            }.`,
          );
        }
      } catch {
        // offline / API absente — OK
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const schools = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of INSCRIPTION_ITEMS) {
      map.set(item.schoolId, item.schoolLabel);
    }
    return [...map.entries()];
  }, []);

  const items = useMemo(() => {
    return INSCRIPTION_ITEMS.filter((item) => {
      if (schoolFilter !== "all" && item.schoolId !== schoolFilter) return false;
      if (kindFilter !== "all" && item.kind !== kindFilter) return false;
      return true;
    });
  }, [schoolFilter, kindFilter]);

  function toggle(id: string) {
    setChecks((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveChecks(conversationId, next);
      return next;
    });
  }

  function askAbout(item: InscriptionItem) {
    onAskMissRahl(
      `Peux-tu m’aider pour « ${item.title} » (${item.schoolLabel}) ? Fenêtre indiquée : ${item.windowHint}. Pièces : ${item.pieces.join(", ")}. Source officielle : ${item.sourceUrl}. Rappelle-moi de vérifier les dates sur le site — ne invente pas de calendrier.`,
    );
  }

  return (
    <div className="checklist">
      <p className="checklist-banner">
        Les dates sont <strong>indicatives</strong>. Miss Rahl ne les invente
        pas : ouvre toujours la source officielle avant de déposer un dossier.
      </p>
      {remoteNote && <p className="status">{remoteNote}</p>}

      <div className="profile-row">
        <label className="field">
          École
          <select
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
          >
            <option value="all">Toutes</option>
            {schools.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Type
          <select
            value={kindFilter}
            onChange={(e) =>
              setKindFilter(e.target.value as InscriptionKind | "all")
            }
          >
            <option value="all">Tous</option>
            {(Object.keys(KIND_LABEL) as InscriptionKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="checklist-list">
        {items.map((item) => (
          <article
            key={item.id}
            className={`checklist-card ${checks[item.id] ? "done" : ""}`}
          >
            <label className="checklist-check">
              <input
                type="checkbox"
                checked={!!checks[item.id]}
                onChange={() => toggle(item.id)}
              />
              <span>
                <strong>{item.title}</strong>
                <em>
                  {item.schoolLabel} · {KIND_LABEL[item.kind]}
                </em>
              </span>
            </label>
            <p className="checklist-window">{item.windowHint}</p>
            <ul className="checklist-pieces">
              {item.pieces.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {item.notes && <p className="checklist-notes">{item.notes}</p>}
            <div className="checklist-meta">
              <span
                className={`checklist-badge ${
                  item.status === "confirme" ? "ok" : "warn"
                }`}
              >
                {item.status === "confirme" ? "Source stable" : "Indicatif"} ·
                vérifié {formatVerified(item.verifiedAt)}
              </span>
            </div>
            <div className="actions-row">
              <a
                className="btn btn-soft"
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                Site officiel
              </a>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => askAbout(item)}
              >
                Demander à Miss Rahl
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
