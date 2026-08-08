/** Checklist inscriptions — données factuelles sourcées (pas d’invention IA). */

export type InscriptionKind =
  | "preinscription"
  | "concours"
  | "pieces"
  | "frais"
  | "autre";

export type InscriptionStatus = "indicatif" | "confirme";

export type InscriptionItem = {
  id: string;
  schoolId: string;
  schoolLabel: string;
  kind: InscriptionKind;
  title: string;
  windowHint: string;
  pieces: string[];
  sourceUrl: string;
  verifiedAt: string;
  status: InscriptionStatus;
  notes?: string;
};

/**
 * Fenêtres 2025–2027 — toujours à confirmer sur la page source.
 * verifiedAt = date de dernière revue humaine / curation.
 */
export const INSCRIPTION_ITEMS: InscriptionItem[] = [
  {
    id: "ul-preinsc",
    schoolId: "ul",
    schoolLabel: "UL (Lomé)",
    kind: "preinscription",
    title: "Préinscriptions / inscriptions UL",
    windowHint: "Souvent sept.–nov. (selon communiqué annuel)",
    pieces: [
      "Relevé Bac I / Bac II",
      "Acte de naissance",
      "Photos d’identité",
      "Frais de dossier (montant sur portail)",
    ],
    sourceUrl: "https://etu.univ-lome.tg",
    verifiedAt: "2026-07-27",
    status: "indicatif",
    notes: "Portail étudiant UL — vérifier le calendrier de la session en cours.",
  },
  {
    id: "ul-pieces",
    schoolId: "ul",
    schoolLabel: "UL (Lomé)",
    kind: "pieces",
    title: "Dossier physique / validation UL",
    windowHint: "Après préinscription en ligne, selon faculté",
    pieces: [
      "Dossier imprimé du portail",
      "Originaux + copies des pièces",
      "Quittance de paiement",
    ],
    sourceUrl: "https://univ-lome.tg",
    verifiedAt: "2026-07-27",
    status: "indicatif",
  },
  {
    id: "uk-insc",
    schoolId: "uk",
    schoolLabel: "UK (Kara)",
    kind: "preinscription",
    title: "Inscriptions Université de Kara",
    windowHint: "Rentrée souvent sept.–oct. (communiqués UK)",
    pieces: [
      "Relevés de bac",
      "Pièce d’identité / acte de naissance",
      "Photos",
    ],
    sourceUrl: "https://univ-kara.tg",
    verifiedAt: "2026-07-27",
    status: "indicatif",
  },
  {
    id: "iai-concours",
    schoolId: "iai",
    schoolLabel: "IAI-Togo",
    kind: "concours",
    title: "Concours IAI (ITI / LPI)",
    windowHint:
      "Dossiers souvent août ; écrits autour de début septembre (ex. session 2026 — variables)",
    pieces: [
      "Formulaire de candidature",
      "Relevés Bac",
      "Acte de naissance",
      "Photos",
      "Frais de concours",
    ],
    sourceUrl: "https://new.iai-togo.tg",
    verifiedAt: "2026-07-27",
    status: "indicatif",
    notes: "Maths coeff élevé — préparer tôt. Dates exactes = communiqué annuel.",
  },
  {
    id: "enam-concours",
    schoolId: "enam",
    schoolLabel: "ENAM",
    kind: "concours",
    title: "Concours ENAM (paramédical)",
    windowHint: "Selon communiqués ministère / ENAM",
    pieces: [
      "Dossier de candidature",
      "Relevés Bac (souvent C/D)",
      "Certificat médical (souvent demandé)",
      "Photos + acte de naissance",
    ],
    sourceUrl: "https://edusup.gouv.tg",
    verifiedAt: "2026-07-27",
    status: "indicatif",
  },
  {
    id: "edusup-veille",
    schoolId: "edusup",
    schoolLabel: "edusup.gouv.tg",
    kind: "autre",
    title: "Veille nationale enseignement supérieur",
    windowHint: "Toute l’année — communiqués officiels",
    pieces: ["Suivre les annonces concours / bourses / calendriers"],
    sourceUrl: "https://edusup.gouv.tg",
    verifiedAt: "2026-07-27",
    status: "confirme",
    notes: "Point d’entrée officiel pour croiser les infos écoles.",
  },
];

export const KIND_LABEL: Record<InscriptionKind, string> = {
  preinscription: "Préinscription",
  concours: "Concours",
  pieces: "Pièces",
  frais: "Frais",
  autre: "Veille",
};

/** Sources fetchables par le job planifié (allowlist stricte). */
export const DEADLINE_SOURCE_ALLOWLIST: {
  id: string;
  label: string;
  url: string;
}[] = [
  {
    id: "edusup",
    label: "EDUSUP Togo",
    url: "https://edusup.gouv.tg",
  },
  {
    id: "ul-etu",
    label: "Portail UL",
    url: "https://etu.univ-lome.tg",
  },
  {
    id: "ul",
    label: "UL",
    url: "https://univ-lome.tg",
  },
  {
    id: "uk",
    label: "UK",
    url: "https://univ-kara.tg",
  },
  {
    id: "iai",
    label: "IAI-Togo",
    url: "https://new.iai-togo.tg",
  },
];
