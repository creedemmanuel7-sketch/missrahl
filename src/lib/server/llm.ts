import { mistralKey, geminiKey, groqKey } from "./env.js";

export type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string | ContentPart[];
};

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: string }
  | { type: "document_url"; document_url: string };

export type LlmUsage = {
  provider: "mistral" | "gemini" | "groq";
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type LlmResult = {
  text: string;
  provider: string;
  usage: LlmUsage;
};

// re-export keys for callers
export { geminiKey, groqKey, mistralKey };

function isRetryable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|403|402|quota|rate.?limit|capacity|timeout|timed out|503|502|overloaded|insufficient/i.test(
    msg,
  );
}

function textFromMessages(messages: ChatMessage[]): {
  system: string;
  userParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
} {
  let system = "";
  const userParts: Array<{
    text?: string;
    inlineData?: { mimeType: string; data: string };
  }> = [];

  for (const m of messages) {
    if (m.role === "system") {
      system += typeof m.content === "string" ? m.content : "";
      continue;
    }
    if (typeof m.content === "string") {
      userParts.push({ text: `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content}` });
      continue;
    }
    for (const part of m.content) {
      if (part.type === "text") {
        userParts.push({ text: part.text });
      } else if (part.type === "image_url") {
        const dataUrl = part.image_url;
        const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          userParts.push({
            inlineData: { mimeType: match[1]!, data: match[2]! },
          });
        }
      } else if (part.type === "document_url") {
        const dataUrl = part.document_url;
        const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          userParts.push({
            inlineData: { mimeType: match[1]!, data: match[2]! },
          });
        }
      }
    }
  }
  return { system, userParts };
}

async function callMistral(
  messages: ChatMessage[],
  model: string,
  temperature: number,
  maxTokens: number,
): Promise<LlmResult> {
  const apiKey = mistralKey();
  if (!apiKey) throw new Error("MISTRAL_API_KEY manquante");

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
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };
  const promptTokens = data.usage?.prompt_tokens ?? 0;
  const completionTokens = data.usage?.completion_tokens ?? 0;
  return {
    text: data.choices?.[0]?.message?.content?.trim() || "Pas de réponse.",
    provider: `mistral:${model}`,
    usage: {
      provider: "mistral",
      model,
      promptTokens,
      completionTokens,
      totalTokens: data.usage?.total_tokens ?? promptTokens + completionTokens,
    },
  };
}

async function callGemini(
  messages: ChatMessage[],
  model: string,
  temperature: number,
  maxTokens: number,
): Promise<LlmResult> {
  const apiKey = geminiKey();
  if (!apiKey) throw new Error("GEMINI_API_KEY manquante");

  const { system, userParts } = textFromMessages(messages);
  const contents = [
    {
      role: "user",
      parts: userParts.map((p) =>
        p.inlineData
          ? { inline_data: { mime_type: p.inlineData.mimeType, data: p.inlineData.data } }
          : { text: p.text || "" },
      ),
    },
  ];

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini ${response.status}: ${errText.slice(0, 400)}`);
  }

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || "")
    .join("")
    .trim();
  const promptTokens = data.usageMetadata?.promptTokenCount ?? 0;
  const completionTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
  return {
    text: text || "Pas de réponse.",
    provider: `gemini:${model}`,
    usage: {
      provider: "gemini",
      model,
      promptTokens,
      completionTokens,
      totalTokens:
        data.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens,
    },
  };
}

async function callGroq(
  messages: ChatMessage[],
  model: string,
  temperature: number,
  maxTokens: number,
): Promise<LlmResult> {
  const apiKey = groqKey();
  if (!apiKey) throw new Error("GROQ_API_KEY manquante");

  const flat = messages.map((m) => {
    if (typeof m.content === "string") return { role: m.role, content: m.content };
    const text = m.content
      .map((p) => {
        if (p.type === "text") return p.text;
        return "[document image — relire avec un modèle vision]";
      })
      .join("\n");
    return { role: m.role, content: text };
  });

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      messages: flat,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Groq ${response.status}: ${errText.slice(0, 400)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };
  const promptTokens = data.usage?.prompt_tokens ?? 0;
  const completionTokens = data.usage?.completion_tokens ?? 0;
  return {
    text: data.choices?.[0]?.message?.content?.trim() || "Pas de réponse.",
    provider: `groq:${model}`,
    usage: {
      provider: "groq",
      model,
      promptTokens,
      completionTokens,
      totalTokens: data.usage?.total_tokens ?? promptTokens + completionTokens,
    },
  };
}

export type LlmKind = "chat" | "vision" | "document";

/**
 * Relais : Mistral → Gemini → Groq (texte).
 * Vision : Mistral Pixtral → Gemini Flash (Groq ignoré pour OCR).
 */
export async function callLlm(
  messages: ChatMessage[],
  kind: LlmKind,
  temperature: number,
  maxTokens = 1200,
): Promise<LlmResult> {
  const errors: string[] = [];

  const mistralModel =
    kind === "vision"
      ? "pixtral-12b-2409"
      : kind === "document"
        ? "mistral-small-latest"
        : "mistral-small-latest";

  if (mistralKey()) {
    try {
      return await callMistral(messages, mistralModel, temperature, maxTokens);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
      if (!isRetryable(e) && errors.length === 1 && !geminiKey() && !groqKey()) {
        throw e;
      }
    }
  } else {
    errors.push("MISTRAL_API_KEY absente");
  }

  if (geminiKey()) {
    try {
      const model = "gemini-2.0-flash";
      return await callGemini(messages, model, temperature, maxTokens);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  } else {
    errors.push("GEMINI_API_KEY absente");
  }

  const hasVisionParts = messages.some(
    (m) =>
      Array.isArray(m.content) &&
      m.content.some((p) => p.type === "image_url" || p.type === "document_url"),
  );
  if (groqKey() && !hasVisionParts) {
    try {
      const model = "llama-3.3-70b-versatile";
      return await callGroq(messages, model, temperature, maxTokens);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  throw new Error(
    `Tous les fournisseurs IA ont échoué. Détails: ${errors.slice(0, 3).join(" | ")}`,
  );
}
