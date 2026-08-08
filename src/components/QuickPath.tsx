import { useMemo, useState } from "react";
import {
  ACCESS_LABEL,
  CAMES_LABEL,
  type Difficulty,
} from "../data/schools";
import {
  matchQuickPaths,
  QUICK_INTEREST_OPTIONS,
  QUICK_SERIES,
  type QuickAccess,
  type QuickAnswers,
  type QuickBudget,
  type QuickCity,
  type QuickInterest,
} from "../lib/quickMatch";

const HARD: Difficulty[] = ["tres_exigeant", "elite"];

type Phase = "quiz" | "results";

const QUESTIONS = [
  { key: "serie", title: "Ta série de bac ?", accent: "1 / 5" },
  { key: "interest", title: "Qu’est-ce qui t’attire le plus ?", accent: "2 / 5" },
  { key: "budget", title: "Budget études réaliste ?", accent: "3 / 5" },
  { key: "access", title: "Concours ou inscription directe ?", accent: "4 / 5" },
  { key: "city", title: "Où préfères-tu étudier ?", accent: "5 / 5" },
] as const;

export function QuickPath({
  friendName,
  onTalk,
  onDocs,
  onHome,
}: {
  friendName: string;
  onTalk: () => void;
  onDocs: () => void;
  onHome: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("quiz");
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Partial<QuickAnswers>>({});

  const matches = useMemo(() => {
    if (phase !== "results") return [];
    if (
      !answers.serie ||
      !answers.interest ||
      !answers.budget ||
      !answers.access ||
      !answers.city
    ) {
      return [];
    }
    return matchQuickPaths(answers as QuickAnswers, 3);
  }, [phase, answers]);

  const current = QUESTIONS[qIndex];

  function setField<K extends keyof QuickAnswers>(key: K, value: QuickAnswers[K]) {
    const next = { ...answers, [key]: value };
    setAnswers(next);
    if (qIndex < QUESTIONS.length - 1) {
      setQIndex((i) => i + 1);
      return;
    }
    setPhase("results");
  }

  function restart() {
    setPhase("quiz");
    setQIndex(0);
    setAnswers({});
  }

  return (
    <section className="panel screen-panel step-panel quick-path" key="quick">
      <div className="panel-head">
        <button type="button" className="btn btn-ghost" onClick={onHome}>
          ← Accueil
        </button>
        <div>
          <p className="onboarding-accent">Parcours rapide</p>
          <h2>3 pistes avant les bulletins</h2>
        </div>
      </div>

      <div className="panel-body">
        {phase === "quiz" && (
          <div className="quick-quiz">
            <p className="you-are-here">{current.accent}</p>
            <h3>{current.title}</h3>
            <p className="field-hint">
              {friendName
                ? `${friendName}, réponse honnête — on affine plus tard avec Miss Rahl et tes notes.`
                : "Réponse honnête — on affine plus tard avec Miss Rahl et tes notes."}
            </p>

            {current.key === "serie" && (
              <div className="catalog-filters quick-chips">
                {QUICK_SERIES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`filter-chip ${answers.serie === s ? "active" : ""}`}
                    onClick={() => setField("serie", s)}
                  >
                    Série {s}
                  </button>
                ))}
              </div>
            )}

            {current.key === "interest" && (
              <div className="home-nav quick-options">
                {QUICK_INTEREST_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`home-nav-card ${answers.interest === opt.id ? "home-nav-card-primary" : ""}`}
                    onClick={() => setField("interest", opt.id as QuickInterest)}
                  >
                    <span className="home-nav-label">{opt.label}</span>
                    <span className="home-nav-desc">{opt.hint}</span>
                  </button>
                ))}
              </div>
            )}

            {current.key === "budget" && (
              <div className="home-nav quick-options">
                {(
                  [
                    {
                      id: "public" as QuickBudget,
                      label: "Surtout public",
                      hint: "Frais bas — UL, UK, inter-États…",
                    },
                    {
                      id: "mixte" as QuickBudget,
                      label: "Public ou privé",
                      hint: "Selon la filière et le sérieux CAMES.",
                    },
                    {
                      id: "prive_ok" as QuickBudget,
                      label: "Privé OK",
                      hint: "Si la filière est claire et reconnue.",
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`home-nav-card ${answers.budget === opt.id ? "home-nav-card-primary" : ""}`}
                    onClick={() => setField("budget", opt.id)}
                  >
                    <span className="home-nav-label">{opt.label}</span>
                    <span className="home-nav-desc">{opt.hint}</span>
                  </button>
                ))}
              </div>
            )}

            {current.key === "access" && (
              <div className="home-nav quick-options">
                {(
                  [
                    {
                      id: "direct" as QuickAccess,
                      label: "Inscription directe",
                      hint: "Éviter les concours ultra-sélectifs au début.",
                    },
                    {
                      id: "concours_ok" as QuickAccess,
                      label: "Concours OK",
                      hint: "Tu es prêt(e) à préparer un dossier / concours.",
                    },
                    {
                      id: "indifferent" as QuickAccess,
                      label: "Peu importe",
                      hint: "Montre-moi le meilleur match.",
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`home-nav-card ${answers.access === opt.id ? "home-nav-card-primary" : ""}`}
                    onClick={() => setField("access", opt.id)}
                  >
                    <span className="home-nav-label">{opt.label}</span>
                    <span className="home-nav-desc">{opt.hint}</span>
                  </button>
                ))}
              </div>
            )}

            {current.key === "city" && (
              <div className="catalog-filters quick-chips">
                {(
                  [
                    { id: "Lomé" as QuickCity, label: "Lomé" },
                    { id: "Kara" as QuickCity, label: "Kara" },
                    { id: "indifferent" as QuickCity, label: "Indifférent" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`filter-chip ${answers.city === opt.id ? "active" : ""}`}
                    onClick={() => setField("city", opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {qIndex > 0 && (
              <div className="actions-row" style={{ marginTop: "1rem" }}>
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => setQIndex((i) => Math.max(0, i - 1))}
                >
                  Précédent
                </button>
              </div>
            )}
          </div>
        )}

        {phase === "results" && (
          <div className="quick-results">
            <div className="next-step-banner" role="status">
              <strong>Indicatif — pas un verdict final</strong>
              <p>
                Basé sur 5 réponses, sans tes bulletins. Affirme ou corrige avec
                Miss Rahl, puis dépose tes notes pour affiner.
              </p>
            </div>

            {matches.length === 0 ? (
              <p className="status">
                Aucune piste nette avec ces critères. Élargis le budget ou la
                ville, ou parle à Miss Rahl.
              </p>
            ) : (
              <div className="school-grid">
                {matches.map((m, i) => (
                  <article
                    key={`${m.school.id}-${m.program.id}`}
                    className="school-card"
                  >
                    <p className="meta">Piste {i + 1}</p>
                    <h3>{m.program.name}</h3>
                    <p className="meta">
                      {m.school.shortName} · {m.school.city} ·{" "}
                      {ACCESS_LABEL[m.program.access]}
                    </p>
                    <div className="program-top">
                      <span className="tag">
                        {CAMES_LABEL[m.school.camesStatus]}
                      </span>
                      {HARD.includes(m.program.difficulty) && (
                        <span className="tag hard">Sélectif</span>
                      )}
                    </div>
                    <ul className="program-list">
                      {m.why.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <p className="field-hint">{m.program.costHint}</p>
                  </article>
                ))}
              </div>
            )}

            <div className="home-nav" style={{ marginTop: "1.25rem" }}>
              <p className="home-section-label">Ensuite</p>
              <button
                type="button"
                className="home-nav-card home-nav-card-primary"
                onClick={onTalk}
              >
                <span className="home-nav-label">Parler à Miss Rahl</span>
                <span className="home-nav-desc">
                  Affiner ces pistes — une question à la fois.
                </span>
              </button>
              <button
                type="button"
                className="home-nav-card home-nav-card-primary"
                onClick={onDocs}
              >
                <span className="home-nav-label">Déposer mes bulletins</span>
                <span className="home-nav-desc">
                  8 pièces pour un avis basé sur tes notes réelles.
                </span>
              </button>
              <button type="button" className="btn btn-soft" onClick={restart}>
                Refaire le parcours rapide
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
