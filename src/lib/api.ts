import { compressImageFile, blobToBase64 } from "./compress";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface UploadedImage {
  id: string;
  name: string;
  mimeType: string;
  previewUrl: string;
  base64: string;
}

async function parseJsonResponse<T extends { error?: string }>(
  response: Response,
): Promise<T> {
  const text = await response.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(
      response.ok
        ? "Réponse vide du serveur."
        : `Erreur serveur (${response.status}). Réessaie dans un instant.`,
    );
  }
  if (trimmed.startsWith("<") || trimmed.toLowerCase().startsWith("<!doctype")) {
    throw new Error(
      response.status === 413 || response.status === 502 || response.status === 504
        ? "L’analyse a été coupée (fichiers trop lourds ou délai serveur). Réessaie : les docs sont déjà sauvegardés."
        : `Le serveur a renvoyé une page d’erreur (${response.status || "?"}) au lieu d’une réponse. Réessaie dans un instant.`,
    );
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      `Réponse illisible du serveur (${response.status}). Réessaie dans un instant.`,
    );
  }
}

export async function fileToUploadedImage(file: File): Promise<UploadedImage> {
  const compressed = await compressImageFile(file);
  const base64 = await blobToBase64(compressed.blob);
  const previewUrl = URL.createObjectURL(compressed.blob);
  return {
    id: `${compressed.name}-${compressed.blob.size}-${Date.now()}`,
    name: compressed.name,
    mimeType: compressed.mimeType,
    previewUrl,
    base64,
  };
}

export async function callOrient(payload: {
  mode: "chat";
  messages?: ChatMessage[];
  profileHint?: string;
  interviewSummary?: string;
}): Promise<string> {
  if (!navigator.onLine) {
    throw new Error(
      "Hors ligne : Miss Rahl a besoin d’Internet pour répondre. Ta question sera prête dès la reconnexion.",
    );
  }
  const response = await fetch("/api/orient", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await parseJsonResponse<{ content?: string; error?: string }>(
    response,
  );
  if (!response.ok) {
    throw new Error(data.error || `Erreur ${response.status}`);
  }
  return data.content || "Pas de réponse.";
}

export async function extractDocument(payload: {
  image: {
    mimeType: string;
    base64: string;
    label?: string;
    slotId?: string;
  };
}): Promise<string> {
  if (!navigator.onLine) {
    throw new Error(
      "L’analyse des bulletins nécessite Internet. Tes docs sont déjà sauvegardés — réessaie dès que tu as du réseau.",
    );
  }
  const response = await fetch("/api/orient", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "extract", image: payload.image }),
  });
  const data = await parseJsonResponse<{
    extraction?: string;
    error?: string;
  }>(response);
  if (!response.ok) {
    throw new Error(data.error || `Erreur ${response.status}`);
  }
  return data.extraction || "";
}

export async function adviseFromExtractions(payload: {
  extractions: string;
  profileHint?: string;
  interviewSummary?: string;
}): Promise<string> {
  if (!navigator.onLine) {
    throw new Error(
      "L’analyse des bulletins nécessite Internet. Tes docs sont déjà sauvegardés — réessaie dès que tu as du réseau.",
    );
  }
  const response = await fetch("/api/orient", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "advise", ...payload }),
  });
  const data = await parseJsonResponse<{ content?: string; error?: string }>(
    response,
  );
  if (!response.ok) {
    throw new Error(data.error || `Erreur ${response.status}`);
  }
  return data.content || "Pas de réponse.";
}
