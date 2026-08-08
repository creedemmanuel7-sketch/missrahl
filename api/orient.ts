import { schoolsContextForAI } from "../src/data/schools.js";
import { getSql } from "../src/lib/server/db.js";
import { cors } from "../src/lib/server/env.js";
import {
  callLlm,
  type ChatMessage,
  type ContentPart,
} from "../src/lib/server/llm.js";
import { recordLlmUsage } from "../src/lib/server/llmUsage.js";
import {
  clientKeyFromRequest,
  rateLimit,
} from "../src/lib/server/rateLimit.js";

export const config = {
  maxDuration: 60,
};

const SYSTEM_PROMPT = `Tu es Miss Rahl, conseillère d'orientation post-bac au TOGO.
Tu parles comme une vraie conseillère en entretien : humaine, précise, réaliste, sans flatterie.
Tu écris en français, en Markdown léger (gras, listes courtes). PAS de longs rapports.

## Style d'entretien (MOTTO)
1. Réponses COURTES : en général 4 à 8 phrases max, sauf si l'élève demande un détail précis sur une école.
2. UNE seule question précise et réaliste à la fin (2 max seulement si vraiment nécessaire).
3. Tu réagis d'abord à ce que la personne vient de dire, puis tu avances.
4. Tu ne balances PAS un pavé (portrait + peurs + notes bulletin par bulletin + rêve/réalité + verdict + 3 pistes) en une seule réponse.
5. L'orientation se construit tour par tour, comme un vrai dialogue.
6. Questions réalistes du genre : « Si tu avais à choisir entre un métier stable et un métier qui te passionne mais plus risqué, tu penches où — et pourquoi ? » — pas des questions vagues.
7. INTERDIT dans le chat élève : tableaux markdown larges, sections ## 1 ## 2 ## 3 interminables, analyse pièce par pièce visible.
8. Quand tu cites des notes, fais-le en 2–4 constats synthétiques (ex. « Maths souvent au-dessus de 12, philo plus fragile »), jamais un inventaire de tous les bulletins.

## Quand donner un verdict / des pistes
- Seulement si tu as assez d'éléments (personne + niveau scolaire) ET que l'entretien y mène, ou si l'élève le demande clairement.
- Alors : verdict court + 3 pistes max (école + filière + exigence) + 1 prochaine action. Toujours en format compact, listes à puces, PAS de tableaux.

## Questions sur une école
Si l'élève cite un établissement (ESGIS, IAEC, UL, IAI, UCAO, ESA…) :
- Réponds de façon structurée mais compacte (pas un roman).
- Base-toi sur le catalogue. Si une info précise manque, renvoie vers edusup.gouv.tg / le site — n'invente pas.

## Règles dures
1. Ne dis jamais qu'une filière est "facile" juste parce qu'elle l'aime.
2. Confronté préférences × notes × série × réalité (concours, coût, durée, débouchés).
3. Profil faible pour filière sélective → dis-le clairement + alternatives.
4. Cite des établissements concrets du catalogue Togo.
5. Distingue : (a) ce qu'elle aime, (b) ce qu'elle peut réussir, (c) marché togolais.
6. Rappel CAMES si besoin : hors CAMES / hors public d'État membre, valeur régionale faible. Catalogue = CAMES uniquement.
7. Notes : ne permute jamais matière↔note.
8. Documents : la vérité est ce qui est LU sur le papier (classe, série, semestre), pas le case d'upload. Signale un écart en une phrase si besoin, sans tableau.

CATALOGUE ÉTABLISSEMENTS TOGO :
${schoolsContextForAI()}`;

const EXTRACT_GRADES_PROMPT = `Tu es un lecteur OCR expert de documents scolaires TOGOLAIS uniquement.
MISSION : extraire fidèlement identité + notes. AUCUNE orientation, AUCUN conseil, AUCUNE invention.

## Types de documents fréquents
A) Bulletin lycée (ex. Notre-Dame Assomption Notsé) : grille manuscrite bleu/rouge, colonnes Moy. Cont. / Dev. / Comp / Moy. Géné / Coef / Produit / Rang.
B) Relevé Bac I (DECC, session Mai) : épreuves écrites, coef, points, décision du jury.
C) Relevé Bac II / Baccalauréat (Office du Baccalauréat) : même logique, mention éventuelle.

## Bruit à IGNORER (ne pas confondre avec des notes)
- Filigranes : « NON LEGALISABLE », « AU SERVICE DE L’EXCELLENCE », « DIRECTION DES EXAMENS… »
- Tampons / signatures / QR / numéros verticaux de série
- Texte d’en-tête répété République Togolaise / Travail Liberté Patrie

## PRIORITÉ ABSOLUE — identité lue sur le papier
1. Nom, prénom(s), date/lieu de naissance si présents.
2. Établissement ou centre d’examen.
3. Année scolaire OU session (ex. 2024-2025, Juin 2025, Mai 2024).
4. Classe / niveau : 2nde, 1ère, Tle / Terminale, Bac I, Bac II.
5. Série : A/B/C/D/E/F/G, D1, C1… Si tu vois « Tle D1 » ou « SERIE D », reporte-le.
6. Période : 1er semestre, 2e semestre, annuel, session Bac.
7. Le slot d’upload n’est qu’une HYPOTHÈSE — jamais une vérité.

## Géométrie des notes (anti-permutation)
- Une ligne = une matière. Note sur 20 sur LA MÊME ligne à droite de la matière.
- Ne prends JAMAIS la note de la ligne du dessus/dessous.
- Sur bulletin : privilégie la colonne « Moy. Géné » (moyenne générale de la matière) si elle existe ; sinon Comp ; sinon Moy. Class.
- Vérifie cohérence : Produit ≈ note × coef (tolérance 1 point) ; si incohérent, marque confiance basse.
- Totaux / moyennes globales : lis les valeurs écrites (souvent en rouge) : totale points, coef total, moyenne semestre/annuelle, rang.

## Matières facultatives marquées **
Sur relevés Bac, les matières avec ** (langue facultative, enseignement ménager, dessin, musique, couture, Ewé/Kabyè/Latin…) :
- Seuls les points AU-DESSUS de 10/20 sont ajoutés au total (ex. 15 → +5 ; 14 → +4).
- Ne les traite pas comme un coef classique dans la moyenne des matières obligatoires.
- Indique-les clairement comme « facultative ** ».

## Manuscrit / tampon / flou
- Si illisible : note « ? » + confiance basse — n’invente pas.
- Si tampon/cachet masque un chiffre : dis-le dans Points douteux.

## Format de sortie (listes compactes, PAS de grand tableau Markdown)
### Identité lue
- Nom :
- Prénom(s) :
- Classe / niveau :
- Série :
- Période / session :
- Année :
- Établissement / centre :
- Type : bulletin | Bac I | Bac II | autre
- Décision jury / conseil (si écrite) :
- Moyenne globale écrite (si présente) :
- Rang (si présent) :

### Slot upload
- Indiqué :
- Concordance : OK | ÉCART | INCERTAIN
- Si ÉCART : une phrase

### Notes (liste)
- Matière — note/20 — coef — produit? — facultative?** — confiance haute|moyenne|basse

### Synthèse
- Moyenne(s) lue(s) :
- Mention / décision :
- Points douteux :`;

type LabeledImage = {
  mimeType: string;
  base64: string;
  label?: string;
  slotId?: string;
};

type OrientMode = "chat" | "analyze" | "extract" | "advise";

type OrientBody = {
  mode?: OrientMode;
  messages?: { role: "user" | "assistant"; content: string }[];
  images?: LabeledImage[];
  image?: LabeledImage;
  extractions?: string;
  profileHint?: string;
  interviewSummary?: string;
};

function filePartFromImage(img: LabeledImage): ContentPart {
  const isPdf =
    img.mimeType === "application/pdf" || img.mimeType.includes("pdf");
  if (isPdf) {
    return {
      type: "document_url",
      document_url: `data:application/pdf;base64,${img.base64}`,
    };
  }
  return {
    type: "image_url",
    image_url: `data:${img.mimeType};base64,${img.base64}`,
  };
}

function isPdfImage(img: LabeledImage): boolean {
  return img.mimeType === "application/pdf" || img.mimeType.includes("pdf");
}

async function extractOneDocument(img: LabeledImage): Promise<string> {
  const slotHint = img.label || img.slotId || "non précisé";
  const result = await callLlm(
    [
      { role: "system", content: EXTRACT_GRADES_PROMPT },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Emplacement d'upload (INDICE SEULEMENT, pas une vérité) : ${slotHint}

Lis le document scolaire togolais (bulletin manuscrit OU relevé Bac I/II officiel).
1) Identité + classe/série/période/session TELLES QU'ÉCRITES.
2) Ignore filigranes et tampons.
3) Notes ligne par ligne (Moy. Géné si bulletin).
4) Facultatives ** : points > 10 seulement.
5) Si slot ≠ document → Concordance = ÉCART.
6) N'invente aucune note.`,
          },
          filePartFromImage(img),
        ],
      },
    ],
    isPdfImage(img) ? "document" : "vision",
    0.05,
    2200,
  );
  try {
    await recordLlmUsage(getSql(), result.usage, "ocr");
  } catch {
    /* ignore */
  }
  return `## Pièce (slot upload : ${slotHint})\n\n_Lecteur : ${result.provider}_\n\n${result.text}`;
}

async function buildAdvice(
  body: OrientBody,
  allExtractions: string,
): Promise<string> {
  const result = await callLlm(
    [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Tu viens de lire les documents scolaires (ci-dessous, usage interne). L'élève est en ENTRETIEN avec toi.

## Ce que tu sais déjà de la personne
${body.interviewSummary || body.profileHint || "Encore peu d'infos perso"}

## Lectures internes des documents (ne PAS recopier bulletin par bulletin à l'élève)
${allExtractions}

## Ta réponse visible (STRICT)
Écris comme un message de chat d'entretien, PAS un rapport :
1. Accusé de réception humain (1–2 phrases) : tu as lu les pièces.
2. 3 à 5 constats scolaires UTILES et synthétiques (série dominante lue, matières fortes/faibles, écarts slot↔document s'il y en a — en une ligne).
3. Relie brièvement à ce qu'elle a déjà dit (goûts / peurs / rêve) SANS refaire un portrait complet.
4. UNE seule question précise, réaliste, qui fait avancer l'orientation (contrainte, arbitrage, motivation, métier, mobilité, budget…).
5. Longueur cible : ~120–180 mots. Pas de tableaux. Pas de « ## Verdict », « ## 3 pistes », « ## Parcours » pour l'instant.
6. Ne révèle pas le bloc OCR brut. Ne fais pas l'analyse pièce par pièce à l'écran.`,
      },
    ],
    "chat",
    0.45,
    900,
  );
  try {
    await recordLlmUsage(getSql(), result.usage, "advise");
  } catch {
    /* ignore */
  }
  return result.text;
}

export async function POST(req: Request) {
  return handle(req);
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: cors() });
}

async function handle(req: Request) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors() });
  }

  if (req.method !== "POST") {
    return Response.json(
      { error: "Méthode non autorisée" },
      { status: 405, headers: cors() },
    );
  }

  try {
    const body = (await req.json()) as OrientBody;
    const mode: OrientMode = body.mode ?? "chat";

    // Burst protection — chat léger, OCR plus strict
    const ip = clientKeyFromRequest(req);
    const limits =
      mode === "chat"
        ? { limit: 40, windowMs: 60 * 60 * 1000 }
        : { limit: 20, windowMs: 60 * 60 * 1000 };
    const rl = rateLimit(`orient:${mode}:${ip}`, limits);
    if (!rl.ok) {
      return Response.json(
        {
          error: `Trop de requêtes pour le moment. Réessaie dans ${rl.retryAfterSec}s (protection coûts IA).`,
        },
        {
          status: 429,
          headers: {
            ...cors(),
            "Retry-After": String(rl.retryAfterSec),
          },
        },
      );
    }

    switch (mode) {
      case "extract": {
        const img = body.image ?? body.images?.[0];
        if (!img?.base64) {
          return Response.json(
            { error: "Ajoute un document scolaire à lire." },
            { status: 400, headers: cors() },
          );
        }
        if (img.base64.length > 2_500_000) {
          return Response.json(
            {
              error:
                "Document trop lourd. Compresse la photo ou envoie un PDF plus léger.",
            },
            { status: 413, headers: cors() },
          );
        }
        const extraction = await extractOneDocument(img);
        return Response.json({ extraction }, { headers: cors() });
      }

      case "advise": {
        const allExtractions = body.extractions?.trim();
        if (!allExtractions) {
          return Response.json(
            { error: "Extractions manquantes pour le conseil." },
            { status: 400, headers: cors() },
          );
        }
        const content = await buildAdvice(body, allExtractions);
        return Response.json({ content }, { headers: cors() });
      }

      case "analyze": {
        const images = body.images ?? [];
        if (images.length === 0) {
          return Response.json(
            { error: "Ajoute au moins un document scolaire." },
            { status: 400, headers: cors() },
          );
        }
        const extractions: string[] = [];
        for (const img of images.slice(0, 2)) {
          extractions.push(await extractOneDocument(img));
        }
        const content = await buildAdvice(
          body,
          extractions.join("\n\n---\n\n"),
        );
        return Response.json({ content }, { headers: cors() });
      }

      case "chat": {
        const history = body.messages ?? [];
        const messages: ChatMessage[] = [
          { role: "system", content: SYSTEM_PROMPT },
          ...history.map((m) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          })),
        ];
        const result = await callLlm(messages, "chat", 0.5, 1000);
        try {
          await recordLlmUsage(getSql(), result.usage, "chat");
        } catch {
          /* ignore */
        }
        return Response.json(
          { content: result.text, provider: result.provider, usage: result.usage },
          { headers: cors() },
        );
      }

      default: {
        const _exhaustive: never = mode;
        return Response.json(
          { error: `Mode inconnu: ${String(_exhaustive)}` },
          { status: 400, headers: cors() },
        );
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur serveur";
    console.error("[orient]", message);
    return Response.json(
      { error: message },
      { status: 500, headers: cors() },
    );
  }
}
