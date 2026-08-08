export function PrivacyPage() {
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
        <p className="onboarding-accent">Données personnelles</p>
        <h1>Politique de confidentialité</h1>
        <p className="legal-updated">Dernière mise à jour : août 2026</p>

        <h2>1. Qui sommes-nous</h2>
        <p>
          Miss Rahl est une application d’orientation post-bac destinée aux
          élèves et néo-bacheliers au Togo. Elle est proposée par Crédo
          (développeur indépendant, Lomé). Contact : via le site Miss Rahl /
          portfolio du créateur.
        </p>

        <h2>2. Données collectées</h2>
        <ul>
          <li>
            <strong>Compte</strong> : prénom choisi, identifiant Google (e-mail /
            id OAuth) pour ouvrir ton espace.
          </li>
          <li>
            <strong>Orientation</strong> : messages de l’entretien, réponses au
            parcours rapide, préférences (série, ville, budget).
          </li>
          <li>
            <strong>Documents scolaires</strong> : photos ou PDF que tu
            téléverses (bulletins, relevés) — stockés pour ton dossier.
          </li>
          <li>
            <strong>Technique</strong> : jetons de session, journaux d’usage
            limités (ex. appels IA) pour fiabiliser le service.
          </li>
        </ul>

        <h2>3. Finalités</h2>
        <p>Ces données servent uniquement à :</p>
        <ul>
          <li>te conseiller sur des filières et écoles au Togo ;</li>
          <li>lire tes bulletins quand tu le demandes ;</li>
          <li>afficher checklist / catalogues ;</li>
          <li>
            permettre un suivi mentor (lien privé) si tu es accompagné(e) dans
            une beta.
          </li>
        </ul>
        <p>Pas de revente de données. Pas de publicité ciblée.</p>

        <h2>4. Bases légales</h2>
        <p>
          Traitement fondé sur ton consentement à l’inscription, et sur
          l’exécution du service d’orientation que tu demandes.
        </p>

        <h2>5. Conservation</h2>
        <p>
          Les données restent tant que ton compte existe. Tu peux supprimer
          définitivement ton compte depuis <strong>Mon compte</strong> dans
          l’application ; les documents et messages associés sont alors effacés
          côté service dans la mesure du possible.
        </p>

        <h2>6. Sous-traitants / hébergement</h2>
        <ul>
          <li>Hébergement et fonctions : Vercel et/ou Netlify</li>
          <li>Base de données : Postgres (ex. Neon)</li>
          <li>Fichiers : stockage objet (ex. Vercel Blob / Netlify Blobs)</li>
          <li>
            Modèles IA (entretien / OCR) : fournisseurs configurés (ex. Mistral,
            éventuellement Gemini / Groq en secours)
          </li>
          <li>Authentification : Google OAuth</li>
        </ul>
        <p>
          Des extraits de tes messages ou documents peuvent être envoyés à ces
          fournisseurs d’IA <em>uniquement</em> pour produire la réponse
          demandée.
        </p>

        <h2>7. Tes droits</h2>
        <p>Tu peux :</p>
        <ul>
          <li>accéder à tes données (export Markdown depuis Mon compte) ;</li>
          <li>corriger ton prénom / contenu en poursuivant l’usage ;</li>
          <li>supprimer ton compte et demander l’effacement ;</li>
          <li>retirer ton consentement en supprimant le compte.</li>
        </ul>

        <h2>8. Sécurité</h2>
        <p>
          Accès par session après Google, transmission HTTPS, codes plateforme
          pour limiter les inscriptions ouvertes. Aucun système n’est infaillible
          : évite d’uploader des pièces non nécessaires.
        </p>

        <h2>9. Mineurs</h2>
        <p>
          Le service vise des élèves de terminale / néo-bacheliers. Si tu as
          moins de 18 ans, utilise l’app avec l’accord d’un parent ou tuteur
          lorsque c’est requis.
        </p>

        <h2>10. Contact</h2>
        <p>
          Pour une question privacy : utilise les coordonnées indiquées sur le
          site du créateur, ou le canal communiqué avec ton code lycée / mentor.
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
