import type { Sql } from "./db.js";
import type { LlmUsage } from "./llm.js";

export async function ensureLlmUsageTable(sql: Sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS llm_usage (
      id serial PRIMARY KEY NOT NULL,
      provider text NOT NULL,
      model text,
      kind text,
      prompt_tokens integer NOT NULL DEFAULT 0,
      completion_tokens integer NOT NULL DEFAULT 0,
      total_tokens integer NOT NULL DEFAULT 0,
      created_at timestamp DEFAULT now() NOT NULL
    )
  `;
}

export async function recordLlmUsage(
  sql: Sql,
  usage: LlmUsage,
  kind: string,
) {
  try {
    await ensureLlmUsageTable(sql);
    await sql`
      INSERT INTO llm_usage (provider, model, kind, prompt_tokens, completion_tokens, total_tokens)
      VALUES (
        ${usage.provider},
        ${usage.model},
        ${kind},
        ${usage.promptTokens},
        ${usage.completionTokens},
        ${usage.totalTokens}
      )
    `;
  } catch {
    // Ne jamais casser le chat pour un compteur
  }
}

export type UsageByProvider = {
  provider: string;
  calls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type UsageRange = "7d" | "30d" | "90d" | "month";

export type UsageDayPoint = {
  date: string; // YYYY-MM-DD
  mistral: number;
  gemini: number;
  groq: number;
  total: number;
  calls: number;
};

export type UsageStats = {
  range: UsageRange;
  byProvider: UsageByProvider[];
  last24h: UsageByProvider[];
  series: UsageDayPoint[];
  totalTokens: number;
  periodTokens: number;
};

function mapProviderRows(rows: Record<string, unknown>[]): UsageByProvider[] {
  return rows.map((r) => ({
    provider: String(r.provider),
    calls: Number(r.calls) || 0,
    promptTokens: Number(r.prompt_tokens) || 0,
    completionTokens: Number(r.completion_tokens) || 0,
    totalTokens: Number(r.total_tokens) || 0,
  }));
}

function fillSeries(
  rows: Record<string, unknown>[],
  range: UsageRange,
): UsageDayPoint[] {
  const byDate = new Map<
    string,
    { mistral: number; gemini: number; groq: number; total: number; calls: number }
  >();

  for (const r of rows) {
    const date = String(r.day).slice(0, 10);
    const provider = String(r.provider);
    const tokens = Number(r.total_tokens) || 0;
    const calls = Number(r.calls) || 0;
    const cur = byDate.get(date) ?? {
      mistral: 0,
      gemini: 0,
      groq: 0,
      total: 0,
      calls: 0,
    };
    if (provider === "mistral") cur.mistral += tokens;
    else if (provider === "gemini") cur.gemini += tokens;
    else if (provider === "groq") cur.groq += tokens;
    cur.total += tokens;
    cur.calls += calls;
    byDate.set(date, cur);
  }

  const days =
    range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const out: UsageDayPoint[] = [];
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const cur = byDate.get(key) ?? {
      mistral: 0,
      gemini: 0,
      groq: 0,
      total: 0,
      calls: 0,
    };
    out.push({ date: key, ...cur });
  }
  return out;
}

export async function summarizeLlmUsage(
  sql: Sql,
  range: UsageRange = "30d",
): Promise<UsageStats> {
  await ensureLlmUsageTable(sql);

  const all = (await sql`
    SELECT
      provider,
      COUNT(*)::int AS calls,
      COALESCE(SUM(prompt_tokens), 0)::int AS prompt_tokens,
      COALESCE(SUM(completion_tokens), 0)::int AS completion_tokens,
      COALESCE(SUM(total_tokens), 0)::int AS total_tokens
    FROM llm_usage
    GROUP BY provider
    ORDER BY provider
  `) as Record<string, unknown>[];

  const day = (await sql`
    SELECT
      provider,
      COUNT(*)::int AS calls,
      COALESCE(SUM(prompt_tokens), 0)::int AS prompt_tokens,
      COALESCE(SUM(completion_tokens), 0)::int AS completion_tokens,
      COALESCE(SUM(total_tokens), 0)::int AS total_tokens
    FROM llm_usage
    WHERE created_at > now() - interval '24 hours'
    GROUP BY provider
    ORDER BY provider
  `) as Record<string, unknown>[];

  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;

  const seriesRows = (await sql`
    SELECT
      to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
      provider,
      COUNT(*)::int AS calls,
      COALESCE(SUM(total_tokens), 0)::int AS total_tokens
    FROM llm_usage
    WHERE created_at > now() - (${String(days)} || ' days')::interval
    GROUP BY 1, provider
    ORDER BY 1 ASC
  `) as Record<string, unknown>[];

  const byProvider = mapProviderRows(all);
  const last24h = mapProviderRows(day);
  const series = fillSeries(seriesRows, range);
  const periodTokens = series.reduce((s, p) => s + p.total, 0);

  return {
    range,
    byProvider,
    last24h,
    series,
    totalTokens: byProvider.reduce((s, p) => s + p.totalTokens, 0),
    periodTokens,
  };
}
