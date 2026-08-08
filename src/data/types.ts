export type Difficulty = "accessible" | "exigeant" | "tres_exigeant" | "elite";
export type AccessMode = "inscription_directe" | "dossier" | "concours" | "dossier_et_concours";
export type SchoolType = "public" | "prive" | "inter_etats";

export interface Program {
  id: string;
  name: string;
  faculty?: string;
  degree: string;
  bacSeries: string[];
  access: AccessMode;
  difficulty: Difficulty;
  durationYears: number;
  workloadReality: string;
  jobMarketReality: string;
  costHint: string;
  deadlinesHint: string;
  /** Filières explicitement citées comme accréditées CAMES (si connu). */
  camesAccredited?: boolean;
}

export interface School {
  id: string;
  name: string;
  shortName: string;
  type: SchoolType;
  city: string;
  website?: string;
  summary: string;
  tuitionReality: string;
  programs: Program[];
  /**
   * true = établissement / diplômes présents dans les listes CAMES / PRED
   * (ou université publique d’un État membre — reconnaissance nationale + espace CAMES).
   */
  camesStatus: "programmes_accredites" | "universite_publique_membre" | "inter_etats_reconnu";
  camesNote: string;
}
