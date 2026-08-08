# Miss Rahl — Orientation post-bac Togo

Application d’orientation pour terminales et nouveaux bacheliers au Togo (catalogue CAMES + Miss Rahl / Mistral).

## Accès ouvert

- Code public par défaut : `bac2026` (`PUBLIC_ACCESS_CODE` / `VITE_PUBLIC_ACCESS_CODE`)
- L’ancien code ami (`FRIEND_ACCESS_CODE`) reste accepté
- Mentor `/suivi` : `REVIEW_ACCESS_CODE` (inchangé)

## Lancer en local

1. Copie `.env.example` vers `.env` et mets ta clé `MISTRAL_API_KEY`
2. `npm install`
3. `npm run dev`
4. Ouvre l’URL affichée (Vite + API)

## Sécurité

Ne committe jamais `.env`. Les clés LLM restent côté serveur (`/api/orient`).
