import type { Config, Context } from "@netlify/functions";
import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import { schoolsContextForAI } from "../../src/data/schools";

loadEnv({ path: resolve(process.cwd(), ".env") });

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

const EXTRACT_GRADES_PROMPT = `Tu es un lecteur OCR expert de bulletins scolaires et relevés de bac TOGOLAIS.

MISSION UNIQUE : lire le document et extraire fidèlement identité + notes. AUCUNE orientation, AUCUN conseil.

## PRIORITÉ ABSOLUE — identité sur le document
1. Lis d'abord l'EN-TÊTE / cartouche : établissement, année scolaire, classe, série, période.
2. L'emplacement d'upload n'est qu'une HYPOTHÈSE. Ce n'est PAS une vérité.
3. Si le document dit « Terminale D », « Tle D », « 2nde C », etc. → reporte-le même si le slot dit autre chose.
4. Ne dis JAMAIS « série non précisée » si tu vois A/B/C/D/E/F/G/D1/C1 près de la classe.
5. Variantes : 2nde/Seconde, 1ère/Première, Tle/Terminale ; S1/S2 ; Bac I/II ; séries A–G.

## Géométrie des notes
Matière à GAUCHE, note sur LA MÊME ligne à DROITE. Jamais la note de la ligne voisine.
Si flou : note ? + confiance basse.

## Format (texte compact, listes — évite les très larges tableaux)
### Identité lue
- Classe :
- Série :
- Période :
- Année :
- Établissement :
- Type : bulletin | Bac I | Bac II | autre

### Slot upload
- Indiqué :
- Concordance : OK | ÉCART | INCERTAIN
- Si ÉCART : une phrase

### Notes (liste)
- Matière — note/20 — coeff? — confiance haute/moyenne/basse

### Synthèse
- Moyenne générale (si écrite) :
- Mentions bac (si) :
- Points douteux :`;

type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string | ContentPart[];
};

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: string }
  | { type: "document_url"; document_url: string };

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

function getApiKey(): string | undefined {
  try {
    const fromNetlify = Netlify.env.get("MISTRAL_API_KEY");
    if (fromNetlify) return fromNetlify;
  } catch {
    // hors runtime Netlify
  }
  return process.env.MISTRAL_API_KEY;
}

async function callMistral(
  messages: ChatMessage[],
  model: string,
  temperature: number,
  maxTokens = 1200,
): Promise<string> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("MISTRAL_API_KEY manquante. Ajoute-la dans .env");
  }

  const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      messages,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Mistral ${response.status}: ${errText.slice(0, 400)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content?.trim() || "Pas de réponse.";
}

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
  return (
    img.mimeType === "application/pdf" || img.mimeType.includes("pdf")
  );
}

async function extractOneDocument(img: LabeledImage): Promise<string> {
  const slotHint = img.label || img.slotId || "non précisé";
  const visionModel = "pixtral-12b-2409";
  const docModel = "mistral-small-latest";
  const extraction = await callMistral(
    [
      { role: "system", content: EXTRACT_GRADES_PROMPT },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Emplacement d'upload (INDICE SEULEMENT) : ${slotHint}

Lis le document.
1) Classe, série, période, année TELLES QU'ÉCRITES.
2) Notes ligne par ligne.
3) Si slot ≠ document → Concordance = ÉCART.
4) N'invente pas la série depuis le slot.`,
          },
          filePartFromImage(img),
        ],
      },
    ],
    isPdfImage(img) ? docModel : visionModel,
    0.05,
    1800,
  );
  return `## Pièce (slot upload : ${slotHint})\n\n${extraction}`;
}

/** Après lecture des docs : tour d'entretien, pas un mémoire. */
async function buildAdvice(body: OrientBody, allExtractions: string): Promise<string> {
  return callMistral(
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
    "mistral-small-latest",
    0.45,
    900,
  );
}

export default async (req: Request, _context: Context) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (req.method !== "POST") {
    return Response.json(
      { error: "Méthode non autorisée" },
      { status: 405, headers: corsHeaders() },
    );
  }

  try {
    const body = (await req.json()) as OrientBody;
    const mode: OrientMode = body.mode ?? "chat";

    switch (mode) {
      case "extract": {
        const img = body.image ?? body.images?.[0];
        if (!img?.base64) {
          return Response.json(
            { error: "Ajoute un document scolaire à lire." },
            { status: 400, headers: corsHeaders() },
          );
        }
        if (img.base64.length > 2_500_000) {
          return Response.json(
            {
              error:
                "Document trop lourd. Compresse la photo ou envoie un PDF plus léger.",
            },
            { status: 413, headers: corsHeaders() },
          );
        }
        const extraction = await extractOneDocument(img);
        return Response.json({ extraction }, { headers: corsHeaders() });
      }

      case "advise": {
        const allExtractions = body.extractions?.trim();
        if (!allExtractions) {
          return Response.json(
            { error: "Extractions manquantes pour le conseil." },
            { status: 400, headers: corsHeaders() },
          );
        }
        const content = await buildAdvice(body, allExtractions);
        return Response.json({ content }, { headers: corsHeaders() });
      }

      case "analyze": {
        const images = body.images ?? [];
        if (images.length === 0) {
          return Response.json(
            { error: "Ajoute au moins un document scolaire." },
            { status: 400, headers: corsHeaders() },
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
        return Response.json({ content }, { headers: corsHeaders() });
      }

      case "chat": {
        const history = body.messages ?? [];
        const mistralMessages: ChatMessage[] = [
          { role: "system", content: SYSTEM_PROMPT },
          ...history.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        ];
        const content = await callMistral(
          mistralMessages,
          "mistral-small-latest",
          0.5,
          1000,
        );
        return Response.json({ content }, { headers: corsHeaders() });
      }

      default: {
        const _exhaustive: never = mode;
        return Response.json(
          { error: `Mode inconnu: ${String(_exhaustive)}` },
          { status: 400, headers: corsHeaders() },
        );
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur serveur";
    return Response.json(
      { error: message },
      { status: 500, headers: corsHeaders() },
    );
  }
};

function corsHeaders(): HeadersInit {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

export const config: Config = {
  path: "/api/orient",
};
