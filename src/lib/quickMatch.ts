import { SCHOOLS, type Difficulty, type School } from "../data/schools";
import type { AccessMode, Program } from "../data/types";

export type QuickInterest =
  | "soigner"
  | "tech"
  | "business"
  | "droit"
  | "lettres"
  | "sciences";

export type QuickBudget = "public" | "mixte" | "prive_ok";
export type QuickAccess = "direct" | "concours_ok" | "indifferent";
export type QuickCity = "Lomé" | "Kara" | "indifferent";

export interface QuickAnswers {
  serie: string;
  interest: QuickInterest;
  budget: QuickBudget;
  access: QuickAccess;
  city: QuickCity;
}

export interface QuickMatch {
  school: School;
  program: Program;
  score: number;
  why: string[];
}

const INTEREST_KEYWORDS: Record<QuickInterest, string[]> = {
  soigner: [
    "médecine",
    "pharmacie",
    "odonto",
    "santé",
    "infirmière",
    "infirmier",
    "biologie",
  ],
  tech: [
    "génie",
    "informatique",
    "électrique",
    "mécanique",
    "civil",
    "ia",
    "big data",
    "logistique",
    "technologie",
  ],
  business: [
    "économie",
    "gestion",
    "marketing",
    "comptabilité",
    "finance",
    "commerce",
    "entreprise",
  ],
  droit: ["droit", "juridique", "sciences politiques", "administration"],
  lettres: [
    "lettres",
    "langues",
    "arts",
    "communication",
    "journalisme",
    "traduction",
  ],
  sciences: [
    "mathématiques",
    "physique",
    "chimie",
    "géologie",
    "sciences",
    "statistique",
  ],
};

const DIFFICULTY_WEIGHT: Record<Difficulty, number> = {
  accessible: 2,
  exigeant: 1,
  tres_exigeant: 0,
  elite: -1,
};

function serieMatches(program: Program, serie: string): boolean {
  const s = serie.trim().toUpperCase();
  return program.bacSeries.some((raw) => {
    const token = raw.toUpperCase();
    if (token === s) return true;
    if (token.startsWith(s)) return true;
    if (s.startsWith("F") && token.startsWith("F")) return true;
    return token.includes("AUTRES");
  });
}

function accessFits(program: Program, preference: QuickAccess): boolean {
  if (preference === "indifferent") return true;
  const a: AccessMode = program.access;
  if (preference === "direct") {
    return a === "inscription_directe" || a === "dossier";
  }
  return a === "concours" || a === "dossier_et_concours" || a === "dossier";
}

function budgetFits(school: School, budget: QuickBudget): boolean {
  if (budget === "mixte") return true;
  if (budget === "public") {
    return school.type === "public" || school.type === "inter_etats";
  }
  return true;
}

function interestHits(program: Program, interest: QuickInterest): number {
  const hay = `${program.name} ${program.faculty || ""}`.toLowerCase();
  return INTEREST_KEYWORDS[interest].filter((k) => hay.includes(k)).length;
}

function whyLines(
  school: School,
  program: Program,
  answers: QuickAnswers,
  hits: number,
): string[] {
  const lines: string[] = [];
  if (serieMatches(program, answers.serie)) {
    lines.push(`Compatible avec la série ${answers.serie.toUpperCase()}.`);
  }
  if (hits > 0) {
    lines.push("Proche de ce que tu as dit aimer.");
  }
  if (school.type === "public") {
    lines.push("Frais publics — plus réaliste pour beaucoup de familles.");
  }
  if (program.access === "inscription_directe") {
    lines.push("Entrée souvent sans concours ultra-sélectif.");
  } else if (program.access.includes("concours")) {
    lines.push("Accès sélectif — prépare-toi tôt si tu vises ça.");
  }
  lines.push(program.jobMarketReality.slice(0, 120));
  return lines.slice(0, 3);
}

/** Matching règles dures (pas de LLM) — 3 pistes max. */
export function matchQuickPaths(answers: QuickAnswers, limit = 3): QuickMatch[] {
  const scored: QuickMatch[] = [];

  for (const school of SCHOOLS) {
    if (!budgetFits(school, answers.budget)) continue;
    if (
      answers.city !== "indifferent" &&
      school.city.toLowerCase() !== answers.city.toLowerCase()
    ) {
      continue;
    }

    for (const program of school.programs) {
      if (!serieMatches(program, answers.serie)) continue;
      if (!accessFits(program, answers.access)) continue;

      const hits = interestHits(program, answers.interest);
      let score = 10;
      score += hits * 8;
      score += DIFFICULTY_WEIGHT[program.difficulty];
      if (school.camesStatus === "programmes_accredites") score += 2;
      if (program.camesAccredited) score += 2;
      if (answers.budget === "public" && school.type === "public") score += 3;
      if (
        answers.access === "direct" &&
        program.access === "inscription_directe"
      ) {
        score += 2;
      }

      scored.push({
        school,
        program,
        score,
        why: whyLines(school, program, answers, hits),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const seen = new Set<string>();
  const out: QuickMatch[] = [];
  for (const item of scored) {
    const key = `${item.school.id}:${item.program.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

export const QUICK_SERIES = ["A", "B", "C", "D", "E", "F", "G"] as const;

export const QUICK_INTEREST_OPTIONS: {
  id: QuickInterest;
  label: string;
  hint: string;
}[] = [
  { id: "soigner", label: "Soigner / santé", hint: "Médecine, pharma, bio…" },
  { id: "tech", label: "Construire / tech", hint: "Génie, info, IA…" },
  { id: "business", label: "Business", hint: "Gestion, éco, marketing…" },
  { id: "droit", label: "Droit / société", hint: "Droit, admin…" },
  { id: "lettres", label: "Lettres / com", hint: "Langues, arts, com…" },
  { id: "sciences", label: "Sciences dures", hint: "Maths, physique…" },
];
