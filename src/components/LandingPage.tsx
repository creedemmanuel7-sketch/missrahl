const ENTER_KEY = "miss-rahl-entered-app";

export function hasEnteredApp(): boolean {
  return localStorage.getItem(ENTER_KEY) === "1";
}

export function markEnteredApp() {
  localStorage.setItem(ENTER_KEY, "1");
}

export function LandingPage({
  onGetStarted,
  onLogin,
}: {
  onGetStarted: () => void;
  onLogin: () => void;
}) {
  return (
    <div className="landing">
      <header className="landing-top">
        <a className="landing-brand" href="/">
          <span className="brand-mark">R</span>
          <strong>Miss Rahl</strong>
        </a>
        <nav className="landing-top-nav" aria-label="Liens légaux">
          <a href="/confidentialite">Confidentialité</a>
          <a href="/mentions-legales">Mentions légales</a>
        </nav>
      </header>

      <section className="landing-hero">
        <p className="landing-eyebrow">Orientation post-bac · Togo</p>
        <h1>Miss Rahl</h1>
        <p className="landing-lead">
          Choisis une filière réaliste après le bac — lucidité, écoles CAMES, sans
          te noyer dans les rumeurs WhatsApp.
        </p>
        <div className="landing-cta-row">
          <button type="button" className="btn btn-primary" onClick={onGetStarted}>
            Commencer
          </button>
          <button type="button" className="btn btn-soft" onClick={onLogin}>
            J’ai déjà un compte
          </button>
        </div>
        <p className="landing-code-hint">
          Accès ouvert · code public <strong>bac2026</strong>
        </p>
      </section>

      <section className="landing-section" aria-labelledby="landing-what">
        <h2 id="landing-what">Ce que fait Miss Rahl</h2>
        <p className="landing-section-lead">
          Une conseillère numérique pour terminales et néo-bacheliers : elle t’aide
          à voir clair, puis à avancer avec des preuves.
        </p>
        <div className="landing-grid">
          <article className="landing-card">
            <h3>Parcours rapide</h3>
            <p>
              5 questions, puis 3 pistes possibles — avant même de déposer tes
              bulletins.
            </p>
          </article>
          <article className="landing-card">
            <h3>Entretien lucide</h3>
            <p>
              Miss Rahl pose une question à la fois. Elle ne flatte pas : elle
              confronte tes envies aux réalités du Togo.
            </p>
          </article>
          <article className="landing-card">
            <h3>Catalogue CAMES</h3>
            <p>
              Écoles et filières avec une lecture CAMES — pour éviter les
              diplômes qui ne circulent pas.
            </p>
          </article>
          <article className="landing-card">
            <h3>Tes documents</h3>
            <p>
              Photo ou PDF de tes bulletins. Analyse pour affiner — optionnelle
              au début, utile pour décider vraiment.
            </p>
          </article>
          <article className="landing-card">
            <h3>Inscriptions</h3>
            <p>
              Checklist de dates et pièces à préparer, avec sources à revérifier
              — pas d’invention de calendrier.
            </p>
          </article>
          <article className="landing-card">
            <h3>Espace privé</h3>
            <p>
              Compte Google, dossier à toi. Tu peux exporter ou supprimer tes
              données depuis Mon compte.
            </p>
          </article>
        </div>
      </section>

      <section className="landing-section landing-section-alt" aria-labelledby="landing-how">
        <h2 id="landing-how">Comment ça se passe</h2>
        <ol className="landing-steps">
          <li>
            <strong>Commencer</strong>
            <span>Onboarding court, puis inscription avec ton prénom et Google.</span>
          </li>
          <li>
            <strong>Oriente-toi</strong>
            <span>Parcours rapide ou entretien — une étape à la fois.</span>
          </li>
          <li>
            <strong>Affine</strong>
            <span>Dépose tes notes, consulte les écoles et les inscriptions.</span>
          </li>
        </ol>
      </section>

      <section className="landing-section" aria-labelledby="landing-for">
        <h2 id="landing-for">Pour qui</h2>
        <p className="landing-section-lead">
          Élèves de terminale, néo-bacheliers, et proches qui accompagnent à
          distance — au Togo d’abord.
        </p>
        <div className="landing-cta-row landing-cta-row-center">
          <button type="button" className="btn btn-primary" onClick={onGetStarted}>
            Commencer maintenant
          </button>
        </div>
      </section>

      <footer className="landing-footer">
        <p>
          Miss Rahl — Repères pour l’Avenir, Honnêteté &amp; Lucidité. Créé à
          Lomé, Togo.
        </p>
        <nav aria-label="Pied de page">
          <a href="/confidentialite">Politique de confidentialité</a>
          <a href="/mentions-legales">Mentions légales</a>
        </nav>
      </footer>
    </div>
  );
}
