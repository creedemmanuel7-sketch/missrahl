/** Env helpers for Vercel / local Node runtimes. */

export function env(name: string, fallback = ""): string {
  return (process.env[name] || fallback).trim();
}

export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) {
    throw new Error(`${name} manquante. Configure-la dans Vercel → Environment Variables.`);
  }
  return value;
}

export function friendCode(): string {
  return env("FRIEND_ACCESS_CODE", "feli2026");
}

/** Codes publics (séparés par virgule). Ouverts aux bacheliers / terminales. */
export function publicAccessCodes(): string[] {
  const raw = env("PUBLIC_ACCESS_CODE", "bac2026");
  return raw
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
}

/** Accepte le code ami historique OU un code public. */
export function isAcceptedPlatformCode(code?: string): boolean {
  const trimmed = (code || "").trim();
  if (!trimmed) return false;
  if (trimmed === friendCode()) return true;
  return publicAccessCodes().some((c) => c === trimmed);
}

export function reviewCode(): string {
  return env("REVIEW_ACCESS_CODE", "cresoncred");
}

export function pinSecret(): string {
  return env("PIN_SECRET", `miss-rahl-${friendCode()}`);
}

export function mistralKey(): string | undefined {
  const key = env("MISTRAL_API_KEY");
  return key || undefined;
}

export function geminiKey(): string | undefined {
  return env("GEMINI_API_KEY") || env("GOOGLE_GENERATIVE_AI_API_KEY") || undefined;
}

export function groqKey(): string | undefined {
  const key = env("GROQ_API_KEY");
  return key || undefined;
}

export function authSecret(): string {
  return env("AUTH_SECRET", pinSecret());
}

export function googleClientId(): string {
  return env("GOOGLE_CLIENT_ID");
}

export function googleClientSecret(): string {
  return env("GOOGLE_CLIENT_SECRET");
}

export function cors(
  extraHeaders?: Record<string, string>,
): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Credentials": "true",
    ...extraHeaders,
  };
}
