export function MentionsLegalesPage() {
  return (
    <div className="legal-page">
      <header className="legal-top">
        <a className="landing-brand" href="/">
          <span className="brand-mark">R</span>
          <strong>Miss Rahl</strong>
        </a>
        <a className="btn btn-soft" href="/">
          Retour
        </a>
      </header>

      <article className="legal-article">
        <p className="onboarding-accent">Informations légales</p>
        <h1>Mentions légales</h1>
        <p className="legal-updated">Dernière mise à jour : août 2026</p>

        <h2>1. Éditeur</h2>
        <p>
          <strong>Miss Rahl</strong> — application web d’orientation scolaire
          post-bac (Togo).
        </p>
        <p>
          Éditeur / responsable de publication : Crédo (projet indépendant),
          Lomé, Togo.
        </p>
        <p>
          Le service est proposé à titre éducatif et expérimental. Ce n’est pas
          un établissement d’enseignement ni un organisme officiel
          d’orientation.
        </p>

        <h2>2. Hébergement</h2>
        <p>
          Le site et l’application peuvent être hébergés selon le déploiement
          actif sur :
        </p>
        <ul>
          <li>Vercel Inc. (vercel.com)</li>
          <li>et/ou Netlify (netlify.com)</li>
        </ul>
        <p>
          Les bases de données et fichiers associés sont hébergés chez les
          prestataires configurés pour le projet (ex. Neon, stockage Blob).
        </p>

        <h2>3. Objet du service</h2>
        <p>
          Miss Rahl fournit des informations et suggestions d’orientation
          (entretien, parcours rapide, catalogue d’écoles, checklist). Les
          conseils sont indicatifs : vérifie toujours auprès des établissements
          et sources officielles (dates, frais, concours, accréditations).
        </p>

        <h2>4. Propriété intellectuelle</h2>
        <p>
          Textes, interface, marque « Miss Rahl » et contenus originaux sont
          protégés. Toute reproduction non autorisée est interdite. Les noms
          d’établissements et marques tiers appartiennent à leurs titulaires.
        </p>

        <h2>5. Limitation de responsabilité</h2>
        <p>
          L’éditeur ne garantit pas l’admission dans une école, ni l’exactitude
          absolue des informations tierces (sites universitaires, calendriers).
          L’usage de l’IA peut comporter des erreurs : croise toujours avec des
          sources officielles.
        </p>
        <p>
          L’indisponibilité temporaire du service, une perte de données malgré
          les mesures prises, ou un mauvais choix d’orientation ne sauraient
          engager la responsabilité de l’éditeur au-delà de ce que permet la
          loi applicable.
        </p>

        <h2>6. Accès</h2>
        <p>
          L’accès peut être conditionné à un code plateforme (public ou lycée)
          et à une connexion Google. L’éditeur peut suspendre un accès en cas
          d’abus.
        </p>

        <h2>7. Données personnelles</h2>
        <p>
          Le traitement des données est décrit dans la{" "}
          <a href="/confidentialite">politique de confidentialité</a>.
        </p>

        <h2>8. Droit applicable</h2>
        <p>
          Sous réserve des règles impératives locales, le présent site est
          exploité depuis le Togo. Pour tout litige, privilégier d’abord un
          contact amiable avec l’éditeur.
        </p>

        <p className="legal-back">
          <a className="btn btn-primary" href="/">
            Retour à l’accueil
          </a>
        </p>
      </article>
    </div>
  );
}
