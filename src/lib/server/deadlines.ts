import {
  DEADLINE_SOURCE_ALLOWLIST,
  INSCRIPTION_ITEMS,
} from "../../data/inscriptions.js";
import { readDeadlineMeta, writeDeadlineMeta } from "./blob.js";
import { getSql, type Sql } from "./db.js";
import { cors } from "./env.js";

export type DeadlineSnapshot = {
  sourceId: string;
  url: string;
  fetchedAt: string;
  ok: boolean;
  status?: number;
  titleHint?: string;
  textSample?: string;
  needsReview: boolean;
  error?: string;
};

async function ensureDeadlineSchema(sql: Sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS deadline_snapshots (
      id serial PRIMARY KEY NOT NULL,
      source_id text NOT NULL,
      url text NOT NULL,
      fetched_at timestamp DEFAULT now() NOT NULL,
      ok boolean DEFAULT false NOT NULL,
      http_status integer,
      title_hint text,
      text_sample text,
      needs_review boolean DEFAULT true NOT NULL,
      error text
    )
  `;
}

function extractTitle(html: string): string | undefined {
  const m = html.match(/<title[^>]*>([^<]{1,180})<\/title>/i);
  return m?.[1]?.replace(/\s+/g, " ").trim();
}

function stripSample(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 800);
}

async function fetchSource(source: {
  id: string;
  url: string;
}): Promise<DeadlineSnapshot> {
  const fetchedAt = new Date().toISOString();
  try {
    const res = await fetch(source.url, {
      headers: {
        "User-Agent": "MissRahlDeadlineBot/1.0 (+https://missrahl.vercel.app)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });
    const html = await res.text();
    const titleHint = extractTitle(html);
    const textSample = stripSample(html);
    const looksEmpty = textSample.length < 40;
    return {
      sourceId: source.id,
      url: source.url,
      fetchedAt,
      ok: res.ok && !looksEmpty,
      status: res.status,
      titleHint,
      textSample,
      needsReview:
        !res.ok ||
        looksEmpty ||
        !/inscription|concours|dossier|rentr/i.test(textSample),
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (e) {
    return {
      sourceId: source.id,
      url: source.url,
      fetchedAt,
      ok: false,
      needsReview: true,
      error: e instanceof Error ? e.message : "fetch failed",
    };
  }
}

export async function runDeadlineRefresh() {
  const snapshots: DeadlineSnapshot[] = [];
  for (const source of DEADLINE_SOURCE_ALLOWLIST) {
    snapshots.push(await fetchSource(source));
  }

  try {
    const sql = getSql();
    await ensureDeadlineSchema(sql);
    for (const s of snapshots) {
      await sql`
        INSERT INTO deadline_snapshots (
          source_id, url, fetched_at, ok, http_status,
          title_hint, text_sample, needs_review, error
        ) VALUES (
          ${s.sourceId},
          ${s.url},
          ${s.fetchedAt},
          ${s.ok},
          ${s.status ?? null},
          ${s.titleHint ?? null},
          ${s.textSample ?? null},
          ${s.needsReview},
          ${s.error ?? null}
        )
      `;
    }
  } catch {
    // DB optionnelle
  }

  try {
    await writeDeadlineMeta({
      refreshedAt: new Date().toISOString(),
      snapshots: snapshots.map((s) => ({
        sourceId: s.sourceId,
        url: s.url,
        ok: s.ok,
        needsReview: s.needsReview,
        titleHint: s.titleHint,
        error: s.error,
      })),
      needsReviewCount: snapshots.filter((s) => s.needsReview).length,
    });
  } catch {
    // blob optionnel
  }

  return {
    refreshed: true,
    count: snapshots.length,
    needsReviewCount: snapshots.filter((s) => s.needsReview).length,
    snapshots: snapshots.map((s) => ({
      sourceId: s.sourceId,
      ok: s.ok,
      needsReview: s.needsReview,
      titleHint: s.titleHint,
      error: s.error,
    })),
  };
}

export async function readDeadlinesForUi() {
  let refreshedAt: string | null = null;
  let needsReviewCount = 0;
  try {
    const meta = await readDeadlineMeta<{
      refreshedAt?: string;
      needsReviewCount?: number;
    }>();
    refreshedAt = meta?.refreshedAt ?? null;
    needsReviewCount = meta?.needsReviewCount ?? 0;
  } catch {
    // ignore
  }

  return {
    source: refreshedAt ? "cache" : "static",
    refreshedAt,
    needsReviewCount,
    items: INSCRIPTION_ITEMS,
    allowlist: DEADLINE_SOURCE_ALLOWLIST,
  };
}

export { cors };
