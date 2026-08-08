import { PRIVATE_SCHOOLS } from "./privateSchools.js";
import type { AccessMode, Difficulty, School } from "./types.js";

export type { AccessMode, Difficulty, School, SchoolType } from "./types.js";

/**
 * Catalogue Boussole / Miss Rahl — UNIQUEMENT établissements avec valeur CAMES
 * (universités publiques État membre, inter-États reconnus, ou privés avec filières listées CAMES).
 * Sources : listes CAMES / Campus Togo / PRED pred.cames.online — à revérifier.
 */
const CORE_SCHOOLS: School[] = [
  {
    id: "ul",
    name: "Université de Lomé",
    shortName: "UL (Lomé)",
    type: "public",
    city: "Lomé",
    website: "https://univ-lome.tg",
    camesStatus: "universite_publique_membre",
    camesNote:
      "Université publique d’un État membre du CAMES. Les diplômes UL circulent dans l’espace CAMES via le cadre national ; ce n’est pas la même chose qu’une accréditation programme-par-programme des écoles privées.",
    summary:
      "Première université publique du Togo. Large offre LMD, frais faibles, mais amphithéâtres bondés et sélectivité forte sur les filières à concours.",
    tuitionReality:
      "Environ 27 000 FCFA/an pour les Togolais hors instituts spécialisés (à confirmer). Moins cher que le privé.",
    programs: [
      {
        id: "ul-faseg",
        name: "Économie, Gestion, Marketing, Comptabilité",
        faculty: "FASEG",
        degree: "Licence",
        bacSeries: ["A", "B", "C", "D", "G"],
        access: "inscription_directe",
        difficulty: "accessible",
        durationYears: 3,
        camesAccredited: true,
        workloadReality:
          "Entrée ouverte. La difficulté : se démarquer (effectifs, stages, spécialisation).",
        jobMarketReality: "Beaucoup de diplômés — stages et réseau décisifs.",
        costHint: "Public — frais bas",
        deadlinesHint: "Préinscriptions souvent mi-septembre (etu.univ-lome.tg).",
      },
      {
        id: "ul-fdd",
        name: "Droit privé / Droit public",
        faculty: "FDD",
        degree: "Licence",
        bacSeries: ["A", "B", "C", "D"],
        access: "inscription_directe",
        difficulty: "exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Beaucoup de lecture et de méthodo. Échecs L1 fréquents si sous-estimé.",
        jobMarketReality: "Métiers longs (barreau, magistrature) ou reconversion RH/admin.",
        costHint: "Public — frais bas",
        deadlinesHint: "Inscription UL sept.–nov.",
      },
      {
        id: "ul-fds",
        name: "Mathématiques, Physique, Chimie, Biologie, Géologie",
        faculty: "FDS",
        degree: "Licence",
        bacSeries: ["C", "D"],
        access: "inscription_directe",
        difficulty: "exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Niveau scientifique sérieux dès la L1.",
        jobMarketReality: "Souvent porte d’entrée concours / écoles / labos.",
        costHint: "Public — frais bas",
        deadlinesHint: "Inscription directe UL.",
      },
      {
        id: "ul-flla",
        name: "Lettres, Langues et Arts",
        faculty: "FLLA",
        degree: "Licence",
        bacSeries: ["A", "B", "C", "D"],
        access: "inscription_directe",
        difficulty: "accessible",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Accessible à l’entrée. Projet pro indispensable.",
        jobMarketReality: "Enseignement, traduction, com — compétences concrètes en plus.",
        costHint: "Public — frais bas",
        deadlinesHint: "Inscription directe UL.",
      },
      {
        id: "ul-fshs",
        name: "Sciences humaines et sociales",
        faculty: "FSHS",
        degree: "Licence",
        bacSeries: ["A", "B", "C", "D"],
        access: "inscription_directe",
        difficulty: "accessible",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Lecture/rédaction. Sans objectif clair, risque de dérive.",
        jobMarketReality: "ONG, développement, enseignement — souvent via concours/expérience.",
        costHint: "Public — frais bas",
        deadlinesHint: "Inscription directe UL.",
      },
      {
        id: "ul-fss",
        name: "Médecine, Pharmacie, Odonto-Stomatologie",
        faculty: "FSS",
        degree: "Licence puis cycles longs",
        bacSeries: ["C", "D"],
        access: "dossier_et_concours",
        difficulty: "elite",
        durationYears: 7,
        camesAccredited: true,
        workloadReality: "Ultra-sélectif. Aimer soigner ≠ réussir le concours ni tenir 7+ ans.",
        jobMarketReality: "Débouchés réels après un parcours très long.",
        costHint: "Public — durée coûteuse",
        deadlinesHint: "Dossiers concours souvent début–mi septembre.",
      },
      {
        id: "ul-epl",
        name: "Génie civil, électrique, mécanique, informatique, IA & Big Data, logistique",
        faculty: "EPL",
        degree: "Licence / ingénierie",
        bacSeries: ["C", "D", "E", "F"],
        access: "dossier_et_concours",
        difficulty: "tres_exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Concours + maths/physique. Pas « info parce que j’aime les ordis ».",
        jobMarketReality: "Meilleurs tickets techniques publics si tu réussis.",
        costHint: "Public — sélectif",
        deadlinesHint: "Concours UL sept.–oct.",
      },
      {
        id: "ul-esa",
        name: "Agronomie (phytotechnie, zootechnie…)",
        faculty: "ESA",
        degree: "Licence",
        bacSeries: ["C", "D"],
        access: "dossier_et_concours",
        difficulty: "exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Concours + sciences + terrain.",
        jobMarketReality: "Agribusiness / développement — stages importants.",
        costHint: "Public — concours",
        deadlinesHint: "Calendrier concours UL.",
      },
      {
        id: "ul-estba",
        name: "Analyses biomédicales / environnement",
        faculty: "ESTBA",
        degree: "Licence pro",
        bacSeries: ["C", "D"],
        access: "dossier_et_concours",
        difficulty: "tres_exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Sélectif. Alternative crédible à médecine si profil scientifique fort.",
        jobMarketReality: "Labos, hôpitaux, contrôle qualité.",
        costHint: "Public — concours",
        deadlinesHint: "Concours UL septembre.",
      },
      {
        id: "ul-iut",
        name: "Finances, Comptabilité (IUT de Gestion)",
        faculty: "IUT de Gestion",
        degree: "Licence pro",
        bacSeries: ["A", "B", "C", "D", "G"],
        access: "concours",
        difficulty: "exigeant",
        durationYears: 2,
        camesAccredited: true,
        workloadReality: "Plus professionnalisant et sélectif que FASEG classique.",
        jobMarketReality: "Meilleure insertion relative si stages.",
        costHint: "Public — concours",
        deadlinesHint: "Dossiers concours souvent 8–26 sept.",
      },
      {
        id: "ul-isica",
        name: "Journalisme, Communication, Publicité / Arts graphiques",
        faculty: "ISICA",
        degree: "Licence pro",
        bacSeries: ["A", "B", "C", "D"],
        access: "dossier_et_concours",
        difficulty: "exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Dossier + écrits. Créativité + culture + écriture.",
        jobMarketReality: "Marché étroit — portfolio décisif.",
        costHint: "Public — concours",
        deadlinesHint: "Dossiers sept. ; écrits fin sept.–début oct.",
      },
      {
        id: "ul-inse",
        name: "Sciences de l’éducation (INSE)",
        faculty: "INSE",
        degree: "Licence",
        bacSeries: ["A", "B", "C", "D"],
        access: "dossier_et_concours",
        difficulty: "exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Voie enseignement — vocation réelle requise.",
        jobMarketReality: "Souvent concours de la fonction publique ensuite.",
        costHint: "Public — concours",
        deadlinesHint: "Calendrier concours UL.",
      },
    ],
  },
  {
    id: "uk",
    name: "Université de Kara",
    shortName: "UK (Kara)",
    type: "public",
    city: "Kara",
    website: "https://univ-kara.tg",
    camesStatus: "universite_publique_membre",
    camesNote:
      "Université publique d’un État membre du CAMES. Diplômes nationaux dans l’espace CAMES — vérifier filières ouvertes chaque année.",
    summary:
      "Deuxième université publique. Option Nord / campus moins saturé que Lomé — vérifier l’offre annuelle.",
    tuitionReality: "Frais publics ; coût de la vie à Kara souvent plus bas.",
    programs: [
      {
        id: "uk-general",
        name: "Licences générales (lettres, sciences, droit, économie selon offre)",
        degree: "Licence",
        bacSeries: ["A", "B", "C", "D"],
        access: "inscription_directe",
        difficulty: "accessible",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Même logique que l’UL : entrer ≠ réussir.",
        jobMarketReality: "Emploi concentré à Lomé pour beaucoup de secteurs.",
        costHint: "Public — frais bas",
        deadlinesHint: "Communiqués UK (rentrée sept.–oct.).",
      },
    ],
  },
  {
    id: "iai",
    name: "Institut Africain d’Informatique — Représentation du Togo",
    shortName: "IAI-Togo",
    type: "inter_etats",
    city: "Lomé (écrits aussi à Kara)",
    website: "https://new.iai-togo.tg",
    camesStatus: "inter_etats_reconnu",
    camesNote:
      "École inter-États historique d’informatique. Diplômes fortement reconnus dans la sous-région ; vérifier toujours le cycle (ITI / LPI) et le communiqué annuel.",
    summary:
      "Référence informatique inter-États. Très sélectif au concours. Excellent si profil scientifique solide.",
    tuitionReality: "Inter-États — frais/bourses selon statut (communiqué annuel).",
    programs: [
      {
        id: "iai-iti",
        name: "Ingénieur des Travaux Informatiques (ITI)",
        degree: "Cycle ingénieur travaux",
        bacSeries: ["C", "D", "E", "F1", "F2"],
        access: "concours",
        difficulty: "tres_exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Concours Maths (coeff élevé), Anglais, Français — puis rythme technique intense.",
        jobMarketReality: "Parmi les meilleurs tickets tech au Togo/région.",
        costHint: "Inter-États",
        deadlinesHint: "Ex. 2026 : dossiers ~21 août ; écrit ~1er sept. (dates variables).",
      },
      {
        id: "iai-lpi",
        name: "Licence Professionnelle en Informatique (LPI)",
        degree: "Licence pro",
        bacSeries: ["C", "D", "E", "F1", "F2"],
        access: "concours",
        difficulty: "tres_exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Même concours ; spécialisation GLSI ou ASR en 3e année.",
        jobMarketReality: "Développeur, admin systèmes/réseaux — compétences démontrables.",
        costHint: "Inter-États",
        deadlinesHint: "Même calendrier concours IAI.",
      },
    ],
  },
  {
    id: "eamau",
    name: "École Africaine des Métiers de l’Architecture et de l’Urbanisme",
    shortName: "EAMAU",
    type: "inter_etats",
    city: "Lomé",
    website: "https://www.eamau.org",
    camesStatus: "programmes_accredites",
    camesNote:
      "Listes CAMES : licences/masters Architecture, Urbanisme, Gestion urbaine.",
    summary:
      "École régionale d’architecture/urbanisme. Très sélective — diplômes CAMES listés.",
    tuitionReality: "Inter-États — frais et quotas selon pays.",
    programs: [
      {
        id: "eamau-archi",
        name: "Architecture / Urbanisme / Gestion urbaine",
        degree: "Licence / Master",
        bacSeries: ["C", "D", "E", "autres selon session"],
        access: "concours",
        difficulty: "elite",
        durationYears: 5,
        camesAccredited: true,
        workloadReality: "Dessin, créativité, projets — nuits blanches. Aimer dessiner ≠ réussir.",
        jobMarketReality: "Métier long ; portfolio et réseau régionaux.",
        costHint: "Inter-États",
        deadlinesHint: "Concours annuel EAMAU.",
      },
    ],
  },
  {
    id: "enam",
    name: "École Nationale des Auxiliaires Médicaux",
    shortName: "ENAM",
    type: "public",
    city: "Lomé",
    website: "https://edusup.gouv.tg",
    camesStatus: "universite_publique_membre",
    camesNote:
      "École publique d’État (paramédical). Diplômes d’État — reconnaissance nationale forte ; vérifier équivalences CAMES selon filière.",
    summary:
      "Public paramédical. Très demandé. Voie santé sans 7 ans de médecine — mais sélectif.",
    tuitionReality: "Public — frais limités ; concours.",
    programs: [
      {
        id: "enam-paramed",
        name: "Formations d’auxiliaires médicaux / paramédical",
        degree: "Diplôme d’État / pro",
        bacSeries: ["C", "D", "autres selon filière"],
        access: "concours",
        difficulty: "tres_exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Concours + stages hospitaliers lourds. Vocation réelle.",
        jobMarketReality: "Débouchés santé concrets — conditions de travail exigeantes.",
        costHint: "Public",
        deadlinesHint: "Communiqués ministère / ENAM.",
      },
    ],
  },
  {
    id: "enp",
    name: "École Nationale Polytechnique",
    shortName: "ENP",
    type: "public",
    city: "Togo",
    website: "https://edusup.gouv.tg",
    camesStatus: "universite_publique_membre",
    camesNote:
      "Établissement public polytechnique (liste ministère). Diplôme d’État — suivre communiqués d’admission et reconnaissance.",
    summary: "Public polytechnique. Voie technique d’État — sélection selon filière.",
    tuitionReality: "Public — frais limités.",
    programs: [
      {
        id: "enp-tech",
        name: "Formations polytechniques / techniques",
        degree: "Licence / ingénieur selon offre",
        bacSeries: ["C", "D", "E", "F"],
        access: "dossier_et_concours",
        difficulty: "tres_exigeant",
        durationYears: 3,
        camesAccredited: true,
        workloadReality: "Profil scientifique/technique solide requis.",
        jobMarketReality: "Bon ticket technique public si sélection réussie.",
        costHint: "Public",
        deadlinesHint: "Communiqués ENP / ministère.",
      },
    ],
  },
];

export const SCHOOLS: School[] = [...CORE_SCHOOLS, ...PRIVATE_SCHOOLS];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  accessible: "Accessible à l’entrée — la difficulté vient après",
  exigeant: "Exigeant — charge réelle",
  tres_exigeant: "Très exigeant — sélection + rythme dur",
  elite: "Elite — ultra-sélectif et long",
};

export const ACCESS_LABEL: Record<AccessMode, string> = {
  inscription_directe: "Inscription directe",
  dossier: "Sur dossier",
  concours: "Concours",
  dossier_et_concours: "Dossier + concours",
};

export const CAMES_LABEL: Record<School["camesStatus"], string> = {
  programmes_accredites: "Filières CAMES listées",
  universite_publique_membre: "Public État membre CAMES",
  inter_etats_reconnu: "Inter-États reconnu",
};

export function schoolsContextForAI(): string {
  return `RÈGLE CATALOGUE : seules les écoles ci-dessous sont proposées. Si une école n'y figure pas, dis clairement qu'elle n'a pas (ou pas assez) de filières CAMES listées dans notre base et déconseille de s'y engager pour un diplôme « qui vaut » régionalement — renvoie vers pred.cames.online et edusup.gouv.tg.

${SCHOOLS.map((school) => {
    const programs = school.programs
      .map(
        (p) =>
          `- ${p.name} (${p.degree}) | Bac: ${p.bacSeries.join("/")} | Accès: ${p.access} | Difficulté: ${p.difficulty} | CAMES filière: ${p.camesAccredited ? "oui" : "à vérifier"} | Charge: ${p.workloadReality} | Marché: ${p.jobMarketReality} | Coût: ${p.costHint} | Délais: ${p.deadlinesHint}`,
      )
      .join("\n");
    return `### ${school.name} [${school.shortName}] (${school.type}, ${school.city})
Site: ${school.website || "non listé — edusup.gouv.tg"}
Statut CAMES: ${school.camesStatus}
Note CAMES: ${school.camesNote}
${school.summary}
Frais: ${school.tuitionReality}
${programs}`;
  }).join("\n\n")}`;
}
