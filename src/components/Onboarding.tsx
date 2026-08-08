import { useState } from "react";

const ONBOARDING_KEY = "miss-rahl-onboarding-done";
const AUTH_MODE_KEY = "miss-rahl-auth-mode";

export type AuthMode = "signup" | "login";

const SLIDES = [
  {
    title: "Miss Rahl",
    text: "Pour tous les terminales et néo-bacheliers au Togo. Une conseillère lucide : elle ne flatte pas — elle t’aide à choisir une filière réaliste, CAMES d’abord.",
    accent: "Ouvert à toi",
  },
  {
    title: "Parcours rapide",
    text: "5 questions → 3 pistes possibles. Sans bulletins au début. Tu peux affiner ensuite avec Miss Rahl et tes notes.",
    accent: "En 10 minutes",
  },
  {
    title: "Puis tes preuves",
    text: "Quand tu veux aller plus loin : 6 bulletins + relevés Bac. Photo ou PDF. Miss Rahl lit ligne par ligne — sans inventer les dates.",
    accent: "Documents (optionnels au départ)",
  },
  {
    title: "Ton espace",
    text: "Prénom, code plateforme public (bac2026), puis Google. Un dossier privé — exportable ou supprimable quand tu veux.",
    accent: "Inscription ouverte",
  },
] as const;

export function Onboarding({
  onDone,
}: {
  onDone: (mode: AuthMode) => void;
}) {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  function finish(mode: AuthMode) {
    localStorage.setItem(ONBOARDING_KEY, "1");
    localStorage.setItem(AUTH_MODE_KEY, mode);
    onDone(mode);
  }

  return (
    <div className="onboarding">
      <div className="onboarding-card" key={index}>
        <div className="onboarding-progress">
          {SLIDES.map((_, i) => (
            <span
              key={i}
              className={i === index ? "active" : i < index ? "done" : ""}
            />
          ))}
        </div>
        <p className="onboarding-accent">{slide.accent}</p>
        <h1>{slide.title}</h1>
        <p className="onboarding-text">{slide.text}</p>
        <div className="onboarding-actions">
          {!last ? (
            <>
              <button
                className="btn btn-soft"
                type="button"
                onClick={() => finish("signup")}
              >
                Passer
              </button>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => setIndex((i) => i + 1)}
              >
                Suivant
              </button>
            </>
          ) : (
            <div className="onboarding-auth-choice">
              <p className="field-hint" style={{ marginBottom: "0.15rem" }}>
                Choisis une seule option — l’écran suivant sera adapté.
              </p>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => finish("signup")}
              >
                Je n’ai pas encore de compte
              </button>
              <button
                className="btn btn-soft"
                type="button"
                onClick={() => finish("login")}
              >
                J’ai déjà un compte
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function needsOnboarding(): boolean {
  return localStorage.getItem(ONBOARDING_KEY) !== "1";
}

export function readStoredAuthMode(): AuthMode {
  return localStorage.getItem(AUTH_MODE_KEY) === "login" ? "login" : "signup";
}

export function storeAuthMode(mode: AuthMode) {
  localStorage.setItem(AUTH_MODE_KEY, mode);
}
