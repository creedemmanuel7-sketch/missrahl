import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { env } from "./env.js";

export type Sql = NeonQueryFunction<false, false>;

let cached: Sql | null = null;

export function getSql(): Sql {
  if (cached) return cached;
  const url = env("POSTGRES_URL") || env("DATABASE_URL");
  if (!url) {
    throw new Error(
      "POSTGRES_URL manquante. Ajoute Neon (ou une URL Postgres) sur le projet Vercel.",
    );
  }
  cached = neon(url);
  return cached;
}
