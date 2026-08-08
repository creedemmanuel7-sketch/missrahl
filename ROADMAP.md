# Roadmap Miss Rahl — Orientation post-bac Togo

Prod (Vercel) : https://missrahl.vercel.app  
Mentor (lien privé) : https://missrahl.vercel.app/suivi  
Ancien Netlify (fallback crédits) : https://missrahl.netlify.app  
Source : état du code · juillet 2026

---

## Principe directeur

Miss Rahl est **ouverte aux terminales / néo-bacheliers au Togo** (code public `bac2026`, plus codes lycée / ami). Félicité reste le premier feedback qualité. On industrialise ensuite : données fraîches, multi-élèves, modèle léger. **Pas de feature spam avant retours réels.**

**Règle données** : le LLM conversationnel ne doit **jamais inventer** dates, frais ou débouchés. Il puise dans des fiches sourcées (`verifiedAt` + lien officiel). Un job planifié fetch une **allowlist** d’URL et marque `needsReview` — pas de scrape aveugle.

**Parcours rapide** : 5 questions → 3 pistes (règles dures sur le catalogue CAMES), **avant** les 8 bulletins. Les docs restent pour affiner, pas pour entrer.

---

## Phases

| Phase | Nom | Fenêtre | Objectif |
|-------|-----|---------|----------|
| **P0** | Beta Félicité | Maintenant → +2–4 sem. | Elle utilise Miss Rahl jusqu’au choix / inscriptions ; feedback brut |
| **P1** | Stabilisation | Après 1er feedback | Corriger bugs bloquants, fiabiliser Google + docs + OCR |
| **P2** | Produit multi-élèves | Mois 2–3 | Prêt pour 20–50 élèves sans te noyer en support |
| **P3** | Viabilité | Mois 4–12 | Données fraîches, partenariats, modèle léger |

---

## Déjà en place (shipped)

| Bloc | Contenu |
|------|---------|
| Auth | Prénom + code plateforme (public `bac2026` ou ami/lycée) + Google ; session persistante ; consentement |
| Écrans | Accueil / **Parcours rapide** / Entretien / Docs / Inscriptions / Écoles / Compte |
| Parcours rapide | 5 questions → matching règles → 3 pistes CAMES (sans OCR) |
| Entretien IA | Miss Rahl (Mistral) — réponses courtes, 1 question, ton lucide |
| 8 documents | Sync **slot-par-slot** (merge Blobs) ; photo ou PDF ; compression |
| Analyse notes | OCR document par document (identité lue sur le papier > slot upload) |
| Catalogue CAMES | Écoles filtrées + fiche filières |
| Checklist | Deadlines / pièces sourcées + liens officiels + cases locales |
| Fraîcheur | `/api/deadlines` + cron lun/jeu 06:00 UTC (allowlist) ; alerte mentor si revue |
| Mentor `/suivi` | Soft-delete, métadonnées élève, analyse de choix (**lien privé**) |
| RGPD élève | Export Markdown + suppression définitive du compte |
| Sync | Messages Postgres ; docs Blobs ; IndexedDB local |
| PWA | Installable ; prompt de rechargement si nouveau SW |
| Prod | https://missrahl.netlify.app |

---

## Bugs & dette

| Phase | Sujet | Statut |
|-------|--------|--------|
| P0 | Google OAuth + ancien SW | Mitigé (denylist + prompt refresh) — surveiller |
| P0 | OCR notes parfois permutées | Mitigé (prompts + extract unitaire) — tests vrais bulletins |
| P1 | Legacy PIN API | Flux client retiré ; colonnes DB conservées |
| P1 | Migrations « planets » | **Laissées** (déjà appliquées) — ne pas DROP sans audit |
| P1 | Clé Mistral | `.env` gitignoré ; Netlify env uniquement |
| P1 | Docs Blobs gros payloads | **Corrigé** (merge slot-par-slot) |
| P2 | Mentor / RGPD | Export + delete élève livrés ; consentement signup |

---

## Features à construire

| Phase | Feature | Pourquoi |
|-------|---------|----------|
| P0 | Journal feedback Félicité (👍/👎) | Encore utile pour la beta |
| P1 | Prévisualisation PDF multi-pages | Meilleurs bulletins scannés |
| P1 | Synthèse PDF parents (mise en page) | Export MD existe ; PDF ensuite |
| P2 | Matching 3–5 pistes + scoring règles dures | Séparer règles / LLM (vision ForgePath) |
| P2 | Comptes lycée / cohorte | Code par classe |
| P2 | Comparateur 2–3 filières | Notes × concours × coût × CAMES |
| P2 | Simulateur coût réel études | Budget = frein #1 au Togo |
| P3 | Admin données + revue deadlines | Publier sans redeploy |
| P3 | Mode autre pays UEMOA | Réutiliser le moteur |

---

## Pipeline fraîcheur des deadlines

1. Fiches dans `src/data/inscriptions.ts` (fallback UI).  
2. Cron `deadlines` (lun/jeu) fetch allowlist → snapshots Postgres/Blobs.  
3. `needsReview` si fetch KO ou texte peu pertinent.  
4. UI checklist : badge « vérifié le … » + lien source.  
5. Mentor : bandeau si sources à revoir.

---

## Grille feedback Félicité

| Zone | Question | Format |
|------|----------|--------|
| Connexion Google | A marché du 1er coup ? | Oui / Non + détail |
| Entretien Miss Rahl | Questions utiles / trop longues ? | 1–5 + citation |
| Upload 8 docs | Photo vs PDF ; compression OK ? | Friction |
| Analyse notes | Notes correctes ? | Erreurs listées |
| Checklist | Dates utiles / sources claires ? | Oui / Non |
| Catalogue | Écoles manquantes / inutiles ? | Liste |
| Mobile / PWA | Installée ? Nav claire ? | Device |
| Confiance | Recommanderait à une amie ? | NPS 0–10 |

---

## Viabilité

| Axe | Positionnement |
|-----|----------------|
| Problème | Orientation opaque ; info dispersée ; risque non-CAMES |
| Usager #1 | Terminales / néo-bacheliers |
| Usager #2 | Mentor / parent / aîné à distance |
| Différenciation | CAMES-first + IA lucide + preuves + suivi humain |
| Go-to-market | 1 lycée ami → WhatsApp → clubs orientation |
| Coûts | Netlify + Mistral (+ Identity) — surveiller OCR |
| Revenus possibles | Freemium mentor ; pack lycée ; sponsoring éducatif |
| Risques | Données sensibles ; hallucinations IA ; dates périmées |

---

## Prochaines actions (toi)

1. Déployer avec `PUBLIC_ACCESS_CODE=bac2026` (+ `VITE_PUBLIC_ACCESS_CODE`) sur Vercel/Netlify.
2. Partager le lien + code public à **10 élèves** hors cercle proche.
3. Session guidée mobile (Félicité + 2–3 nouveaux) ; grille feedback.
4. Après 1 semaine : max **5** correctifs.
5. Valider les alertes cron deadlines (ne pas publier à l’aveugle).

### Hors scope pour l’instant

App stores natives, marketplace mentors, chat vocal, multi-pays, Ewé/Kabyè — après preuve que le parcours Togo tient.
