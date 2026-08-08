export type DocKind =
  | "seconde_s1"
  | "seconde_s2"
  | "premiere_s1"
  | "premiere_s2"
  | "terminale_s1"
  | "terminale_s2"
  | "bac1_releve"
  | "bac2_releve";

export interface DocSlot {
  id: DocKind;
  label: string;
  shortLabel: string;
  hint: string;
  group: "bulletins" | "bac";
}

/**
 * 8 pièces : 2nde (2 semestres) + 1ère (2) + Tle (2) + relevés Bac I & Bac II.
 * Semestres (pas trimestres).
 */
export const DOC_SLOTS: DocSlot[] = [
  {
    id: "seconde_s1",
    label: "Bulletin Seconde — 1er semestre",
    shortLabel: "2nde · S1",
    hint: "Notes du 1er semestre de Seconde",
    group: "bulletins",
  },
  {
    id: "seconde_s2",
    label: "Bulletin Seconde — 2e semestre",
    shortLabel: "2nde · S2",
    hint: "Notes du 2e semestre de Seconde",
    group: "bulletins",
  },
  {
    id: "premiere_s1",
    label: "Bulletin Première — 1er semestre",
    shortLabel: "1ère · S1",
    hint: "Notes du 1er semestre de Première",
    group: "bulletins",
  },
  {
    id: "premiere_s2",
    label: "Bulletin Première — 2e semestre",
    shortLabel: "1ère · S2",
    hint: "Notes du 2e semestre de Première",
    group: "bulletins",
  },
  {
    id: "terminale_s1",
    label: "Bulletin Terminale — 1er semestre",
    shortLabel: "Tle · S1",
    hint: "Notes du 1er semestre de Terminale",
    group: "bulletins",
  },
  {
    id: "terminale_s2",
    label: "Bulletin Terminale — 2e semestre",
    shortLabel: "Tle · S2",
    hint: "Notes du 2e semestre de Terminale",
    group: "bulletins",
  },
  {
    id: "bac1_releve",
    label: "Relevé Bac 1re partie (probatoire)",
    shortLabel: "Bac I",
    hint: "Relevé / highlights du baccalauréat 1re partie",
    group: "bac",
  },
  {
    id: "bac2_releve",
    label: "Relevé Bac 2e partie (terminale)",
    shortLabel: "Bac II",
    hint: "Relevé / highlights du baccalauréat 2e partie",
    group: "bac",
  },
];
