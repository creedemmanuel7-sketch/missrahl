import {
  createHmac,
  randomBytes,
  randomUUID,
} from "node:crypto";
import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { getDatabase, type DatabaseConnection } from "@netlify/database";
import { getUser } from "@netlify/identity";
import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";

loadEnv({ path: resolve(process.cwd(), ".env") });

type Sql = DatabaseConnection["sql"];

type DocPayload = {
  name: string;
  mimeType: string;
  base64: string;
};

type Body = {
  action?:
    | "open"
    | "open_oauth"
    | "resume"
    | "sync"
    | "list"
    | "list_archived"
    | "archive"
    | "restore"
    | "get"
    | "analyze_choice"
    | "save_choice"
    | "sync_docs"
    | "get_docs"
    | "delete_account";
  accessCode?: string;
  reviewCode?: string;
  friendName?: string;
  personalPin?: string;
  sessionToken?: string;
  conversationId?: string;
  serie?: string;
  city?: string;
  budget?: string;
  docsCount?: number;
  statedChoice?: string;
  transcript?: { role: "user" | "assistant"; content: string }[];
  docs?: Record<string, DocPayload | undefined>;
  /** Si true, merge avec le blob existant au lieu de remplacer tout. */
  docsMerge?: boolean;
  /** Slots à retirer du blob (avec docsMerge). */
  removeSlots?: string[];
  deviceType?: string;
  timezone?: string;
  userAgent?: string;
  authIntent?: "signup" | "login";
};

type ConversationRow = {
  id: string;
  friendName: string;
  accessCode: string;
  serie: string | null;
  city: string | null;
  budget: string | null;
  docsCount: number;
  statedChoice: string | null;
  createdAt: string;
  updatedAt: string;
  email: string | null;
  authProvider: string | null;
  deviceType: string | null;
  geoCountry: string | null;
  geoCity: string | null;
  timezone: string | null;
  lastActiveAt: string | null;
  mentorHiddenAt: string | null;
};

type MessageRow = {
  id: number;
  conversationId: string;
  role: string;
  content: string;
  createdAt: string;
};

type AdviceRow = {
  id: number;
  conversationId: string;
  content: string;
  createdAt: string;
};

class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function friendCode(): string {
  try {
    return (
      Netlify.env.get("FRIEND_ACCESS_CODE") ||
      process.env.FRIEND_ACCESS_CODE ||
      "feli2026"
    );
  } catch {
    return process.env.FRIEND_ACCESS_CODE || "feli2026";
  }
}

function reviewCode(): string {
  try {
    return (
      Netlify.env.get("REVIEW_ACCESS_CODE") ||
      process.env.REVIEW_ACCESS_CODE ||
      "cresoncred"
    );
  } catch {
    return process.env.REVIEW_ACCESS_CODE || "cresoncred";
  }
}

function pinSecret(): string {
  try {
    return (
      Netlify.env.get("PIN_SECRET") ||
      process.env.PIN_SECRET ||
      `miss-rahl-${friendCode()}`
    );
  } catch {
    return process.env.PIN_SECRET || `miss-rahl-${friendCode()}`;
  }
}

function getMistralKey(): string | undefined {
  try {
    const k = Netlify.env.get("MISTRAL_API_KEY");
    if (k) return k;
  } catch {
    // local
  }
  return process.env.MISTRAL_API_KEY;
}

function publicAccessCodes(): string[] {
  try {
    const raw =
      Netlify.env.get("PUBLIC_ACCESS_CODE") ||
      process.env.PUBLIC_ACCESS_CODE ||
      "bac2026";
    return raw
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
  } catch {
    const raw = process.env.PUBLIC_ACCESS_CODE || "bac2026";
    return raw
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
  }
}

function isAcceptedPlatformCode(code?: string): boolean {
  const trimmed = (code || "").trim();
  if (!trimmed) return false;
  if (trimmed === friendCode()) return true;
  return publicAccessCodes().some((c) => c === trimmed);
}

function requireFriend(code?: string) {
  if (!isAcceptedPlatformCode(code)) {
    throw new HttpError("Code d’accès incorrect.", 401);
  }
}

function requireReview(code?: string) {
  if (!code || code.trim() !== reviewCode()) {
    throw new HttpError("Code mentor incorrect.", 401);
  }
}

function normalizePin(pin: string): string {
  return pin.trim().replace(/\s+/g, "");
}

function assertPin(pin?: string): string {
  const value = normalizePin(pin || "");
  if (value.length < 4 || value.length > 12) {
    throw new HttpError(
      "Code secret perso : 4 à 12 caractères (chiffres/lettres). À retenir, comme un mot de passe.",
      400,
    );
  }
  if (!/^[a-zA-Z0-9]+$/.test(value)) {
    throw new HttpError(
      "Code secret : uniquement lettres et chiffres (sans espace).",
      400,
    );
  }
  return value;
}

/** Empreinte stable pour retrouver le dossier sans stocker le PIN en clair. */
function pinLookupKey(accessCode: string, pin: string): string {
  return createHmac("sha256", pinSecret())
    .update(`${accessCode}:${normalizePin(pin).toLowerCase()}`)
    .digest("hex");
}

function newSessionToken(): string {
  return randomBytes(32).toString("hex");
}

function mapConversation(row: Record<string, unknown>): ConversationRow {
  return {
    id: String(row.id),
    friendName: String(row.friend_name ?? "Amie"),
    accessCode: String(row.access_code ?? ""),
    serie: (row.serie as string | null) ?? null,
    city: (row.city as string | null) ?? null,
    budget: (row.budget as string | null) ?? null,
    docsCount: Number(row.docs_count ?? 0),
    statedChoice: (row.stated_choice as string | null) ?? null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
    email: (row.email as string | null) ?? null,
    authProvider: (row.auth_provider as string | null) ?? null,
    deviceType: (row.device_type as string | null) ?? null,
    geoCountry: (row.geo_country as string | null) ?? null,
    geoCity: (row.geo_city as string | null) ?? null,
    timezone: (row.timezone as string | null) ?? null,
    lastActiveAt:
      row.last_active_at != null ? String(row.last_active_at) : null,
    mentorHiddenAt:
      row.mentor_hidden_at != null ? String(row.mentor_hidden_at) : null,
  };
}

function normalizeDeviceType(value?: string | null): string | null {
  const v = value?.trim().toLowerCase();
  if (v === "mobile" || v === "desktop" || v === "tablet") return v;
  return null;
}

function deviceFromUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null;
  if (/iPad|Tablet/i.test(ua)) return "tablet";
  if (/Mobi|Android|iPhone|iPod/i.test(ua)) return "mobile";
  return "desktop";
}

function geoFromContext(context: Context): {
  country: string | null;
  city: string | null;
} {
  const geo = context.geo;
  return {
    country: geo?.country?.name || geo?.country?.code || null,
    city: geo?.city || null,
  };
}

async function touchPresence(
  sql: Sql,
  conversationId: string,
  body: Body,
  req: Request,
  context: Context,
  extras?: {
    email?: string | null;
    authProvider?: string | null;
  },
) {
  const geo = geoFromContext(context);
  const uaHeader = req.headers.get("user-agent");
  const device =
    normalizeDeviceType(body.deviceType) ||
    deviceFromUserAgent(body.userAgent) ||
    deviceFromUserAgent(uaHeader);
  const timezone = body.timezone?.trim().slice(0, 80) || null;
  const ua = (body.userAgent || uaHeader || "").slice(0, 240) || null;

  await sql`
    UPDATE conversations SET
      last_active_at = now(),
      updated_at = now(),
      email = COALESCE(${extras?.email ?? null}, email),
      auth_provider = COALESCE(${extras?.authProvider ?? null}, auth_provider),
      device_type = COALESCE(${device}, device_type),
      geo_country = COALESCE(${geo.country}, geo_country),
      geo_city = COALESCE(${geo.city}, geo_city),
      timezone = COALESCE(${timezone}, timezone),
      user_agent = COALESCE(${ua}, user_agent)
    WHERE id = ${conversationId}
  `;
}

function mapMessage(row: Record<string, unknown>): MessageRow {
  return {
    id: Number(row.id),
    conversationId: String(row.conversation_id),
    role: String(row.role),
    content: String(row.content),
    createdAt: String(row.created_at ?? ""),
  };
}

function mapAdvice(row: Record<string, unknown>): AdviceRow {
  return {
    id: Number(row.id),
    conversationId: String(row.conversation_id),
    content: String(row.content),
    createdAt: String(row.created_at ?? ""),
  };
}

async function ensureSchema(sql: Sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS conversations (
      id text PRIMARY KEY NOT NULL,
      friend_name text DEFAULT 'Amie' NOT NULL,
      access_code text NOT NULL,
      serie text,
      city text,
      budget text,
      docs_count integer DEFAULT 0 NOT NULL,
      stated_choice text,
      created_at timestamp DEFAULT now() NOT NULL,
      updated_at timestamp DEFAULT now() NOT NULL
    )
  `;
  await sql`
    ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_access_code_key
  `;
  await sql`DROP INDEX IF EXISTS conversations_code_name_uidx`;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS pin_lookup text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS session_token text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS identity_user_id text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS email text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS auth_provider text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS device_type text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS geo_country text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS geo_city text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS timezone text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS user_agent text
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS last_active_at timestamp
  `;
  await sql`
    ALTER TABLE conversations ADD COLUMN IF NOT EXISTS mentor_hidden_at timestamp
  `;
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS conversations_pin_lookup_uidx
    ON conversations (pin_lookup)
    WHERE pin_lookup IS NOT NULL
  `;
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS conversations_identity_user_uidx
    ON conversations (identity_user_id)
    WHERE identity_user_id IS NOT NULL
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS messages (
      id serial PRIMARY KEY NOT NULL,
      conversation_id text NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role text NOT NULL,
      content text NOT NULL,
      created_at timestamp DEFAULT now() NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS advice_notes (
      id serial PRIMARY KEY NOT NULL,
      conversation_id text NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      content text NOT NULL,
      created_at timestamp DEFAULT now() NOT NULL
    )
  `;
}

async function loadMessages(sql: Sql, conversationId: string) {
  const rows = (await sql`
    SELECT * FROM messages WHERE conversation_id = ${conversationId} ORDER BY id ASC
  `) as Record<string, unknown>[];
  return rows.map(mapMessage);
}

async function sessionBundle(sql: Sql, row: Record<string, unknown>) {
  const conv = mapConversation(row);
  const messages = await loadMessages(sql, conv.id);
  const docs = await readDocsBlob(conv.id);
  const sessionToken = String(row.session_token || "");
  return { conversation: conv, messages, docs, sessionToken };
}

async function requireStudentSession(sql: Sql, body: Body) {
  requireFriend(body.accessCode);
  if (!body.conversationId || !body.sessionToken?.trim()) {
    throw new HttpError("Session invalide. Reconnecte-toi.", 401);
  }
  const rows = (await sql`
    SELECT * FROM conversations
    WHERE id = ${body.conversationId}
      AND access_code = ${friendCode()}
      AND session_token = ${body.sessionToken.trim()}
    LIMIT 1
  `) as Record<string, unknown>[];
  if (!rows[0]) {
    throw new HttpError("Session expirée ou accès refusé. Reconnecte-toi.", 401);
  }
  return rows[0];
}

async function resolveIdentityUser(req: Request): Promise<{
  id: string;
  email?: string;
  name?: string;
} | null> {
  try {
    const user = await getUser();
    if (user?.id) {
      return { id: user.id, email: user.email, name: user.name };
    }
  } catch {
    // Identity indisponible / hors contexte
  }

  const auth = req.headers.get("Authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!bearer) return null;

  try {
    const origin = new URL(req.url).origin;
    const res = await fetch(`${origin}/.netlify/identity/user`, {
      headers: { Authorization: `Bearer ${bearer}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      id?: string;
      email?: string;
      user_metadata?: { full_name?: string; name?: string };
    };
    if (!data.id) return null;
    return {
      id: data.id,
      email: data.email,
      name: data.user_metadata?.full_name || data.user_metadata?.name,
    };
  } catch {
    return null;
  }
}

async function openWithOAuth(
  sql: Sql,
  body: Body,
  req: Request,
  context: Context,
) {
  requireFriend(body.accessCode);
  const identity = await resolveIdentityUser(req);
  if (!identity) {
    throw new HttpError(
      "Connexion Google requise. Réessaie après t’être connecté(e).",
      401,
    );
  }

  const intent = body.authIntent === "login" ? "login" : "signup";
  const code = friendCode();
  const token = newSessionToken();
  const email = identity.email?.trim() || null;

  const existing = (await sql`
    SELECT * FROM conversations
    WHERE identity_user_id = ${identity.id}
    LIMIT 1
  `) as Record<string, unknown>[];

  if (existing[0]) {
    const id = String(existing[0].id);
    const keepName = String(existing[0].friend_name || "").trim();
    const nextName =
      intent === "login"
        ? keepName ||
          body.friendName?.trim() ||
          identity.name?.trim() ||
          identity.email?.split("@")[0] ||
          "Élève"
        : body.friendName?.trim() ||
          keepName ||
          identity.name?.trim() ||
          identity.email?.split("@")[0] ||
          "Élève";

    await sql`
      UPDATE conversations
      SET session_token = ${token},
          friend_name = ${nextName},
          updated_at = now()
      WHERE id = ${id}
    `;
    await touchPresence(sql, id, body, req, context, {
      email,
      authProvider: "google",
    });
    const updated = (await sql`
      SELECT * FROM conversations WHERE id = ${id} LIMIT 1
    `) as Record<string, unknown>[];
    return sessionBundle(sql, updated[0]!);
  }

  if (intent === "login") {
    throw new HttpError(
      "Aucun dossier trouvé pour ce compte Google. Choisis « S’inscrire » pour créer ton espace.",
      404,
    );
  }

  const name = body.friendName?.trim() || "";
  if (name.length < 2) {
    throw new HttpError(
      "Indique ton prénom (au moins 2 lettres) pour t’inscrire.",
      400,
    );
  }

  const id = randomUUID();
  await sql`
    INSERT INTO conversations (
      id, access_code, friend_name, serie, city, budget,
      identity_user_id, session_token, email, auth_provider, last_active_at
    )
    VALUES (
      ${id},
      ${code},
      ${name},
      ${body.serie || null},
      ${body.city || null},
      ${body.budget || null},
      ${identity.id},
      ${token},
      ${email},
      ${"google"},
      now()
    )
  `;
  await touchPresence(sql, id, body, req, context, {
    email,
    authProvider: "google",
  });
  const created = (await sql`
    SELECT * FROM conversations WHERE id = ${id} LIMIT 1
  `) as Record<string, unknown>[];

  return sessionBundle(sql, created[0]!);
}

async function openOrCreate(sql: Sql, body: Body) {
  requireFriend(body.accessCode);
  const code = friendCode();
  const name = body.friendName?.trim() || "Élève";
  if (name.length < 2) {
    throw new HttpError("Indique ton prénom (au moins 2 lettres).", 400);
  }
  const pin = assertPin(body.personalPin);
  const lookup = pinLookupKey(code, pin);
  const token = newSessionToken();

  const byPin = (await sql`
    SELECT * FROM conversations WHERE pin_lookup = ${lookup} LIMIT 1
  `) as Record<string, unknown>[];

  if (byPin[0]) {
    const updated = (await sql`
      UPDATE conversations
      SET session_token = ${token},
          friend_name = ${name},
          auth_provider = COALESCE(auth_provider, ${"pin"}),
          last_active_at = now(),
          updated_at = now()
      WHERE id = ${String(byPin[0].id)}
      RETURNING *
    `) as Record<string, unknown>[];
    return sessionBundle(sql, updated[0]!);
  }

  // Ancien dossier sans PIN (migration douce) : même prénom, encore non sécurisé
  const legacy = (await sql`
    SELECT * FROM conversations
    WHERE access_code = ${code}
      AND lower(friend_name) = ${name.toLowerCase()}
      AND pin_lookup IS NULL
    LIMIT 1
  `) as Record<string, unknown>[];

  if (legacy[0]) {
    try {
      const claimed = (await sql`
        UPDATE conversations
        SET pin_lookup = ${lookup},
            session_token = ${token},
            friend_name = ${name},
            updated_at = now()
        WHERE id = ${String(legacy[0].id)}
        RETURNING *
      `) as Record<string, unknown>[];
      return sessionBundle(sql, claimed[0]!);
    } catch {
      throw new HttpError(
        "Ce code secret est déjà utilisé. Choisis-en un autre.",
        409,
      );
    }
  }

  const id = randomUUID();
  try {
    const created = (await sql`
      INSERT INTO conversations (
        id, access_code, friend_name, serie, city, budget, pin_lookup, session_token
      )
      VALUES (
        ${id},
        ${code},
        ${name},
        ${body.serie || null},
        ${body.city || null},
        ${body.budget || null},
        ${lookup},
        ${token}
      )
      RETURNING *
    `) as Record<string, unknown>[];
    return sessionBundle(sql, created[0]!);
  } catch {
    throw new HttpError(
      "Ce code secret est déjà pris par un autre élève. Choisis-en un autre (ex. aicha26).",
      409,
    );
  }
}

async function resumeSession(sql: Sql, body: Body) {
  requireFriend(body.accessCode);
  if (!body.sessionToken?.trim() || !body.conversationId) {
    throw new HttpError("Session manquante.", 401);
  }
  const rows = (await sql`
    SELECT * FROM conversations
    WHERE id = ${body.conversationId}
      AND access_code = ${friendCode()}
      AND session_token = ${body.sessionToken.trim()}
    LIMIT 1
  `) as Record<string, unknown>[];
  if (!rows[0]) {
    throw new HttpError("Session expirée. Reconnecte-toi avec ton code secret.", 401);
  }
  // Rotation légère optionnelle : on garde le même token pour fluidité hors-ligne
  return sessionBundle(sql, rows[0]);
}

function docsStore() {
  return getStore({ name: "friend-docs", consistency: "strong" });
}

async function readDocsBlob(conversationId: string) {
  try {
    const store = docsStore();
    const data = (await store.get(`conv:${conversationId}`, {
      type: "json",
    })) as { docs?: Record<string, DocPayload> } | null;
    return data?.docs ?? {};
  } catch {
    return {};
  }
}

async function syncDocs(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  if (!body.docs && !(body.removeSlots && body.removeSlots.length)) {
    throw new HttpError("docs manquants");
  }

  const store = docsStore();
  const existing = body.docsMerge
    ? await readDocsBlob(body.conversationId!)
    : {};

  const merged: Record<string, DocPayload> = { ...existing };

  if (body.removeSlots?.length) {
    for (const key of body.removeSlots) {
      delete merged[key];
    }
  }

  if (body.docs) {
    for (const [key, value] of Object.entries(body.docs)) {
      if (!value?.base64) {
        delete merged[key];
        continue;
      }
      merged[key] = {
        name: value.name || key,
        mimeType: value.mimeType || "image/jpeg",
        base64: value.base64,
      };
    }
  }

  await store.setJSON(`conv:${body.conversationId}`, {
    docs: merged,
    updatedAt: new Date().toISOString(),
  });

  const count =
    typeof body.docsCount === "number"
      ? body.docsCount
      : Object.keys(merged).length;

  await sql`
    UPDATE conversations SET
      docs_count = ${count},
      updated_at = now()
    WHERE id = ${body.conversationId}
  `;

  return { saved: true, docsCount: count };
}

async function getDocs(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  const docs = await readDocsBlob(body.conversationId!);
  return { docs };
}

async function deleteAccount(sql: Sql, body: Body) {
  const row = await requireStudentSession(sql, body);
  const id = String(row.id);

  try {
    const store = docsStore();
    await store.delete(`conv:${id}`);
  } catch {
    // blob déjà absent ou store indisponible — on continue la purge SQL
  }

  await sql`DELETE FROM conversations WHERE id = ${id}`;

  const still = (await sql`
    SELECT id FROM conversations WHERE id = ${id} LIMIT 1
  `) as Record<string, unknown>[];
  if (still[0]) {
    throw new HttpError(
      "La suppression a échoué côté serveur. Réessaie dans un instant.",
      500,
    );
  }

  return {
    deleted: true,
    message:
      "Compte et données effacés : discussions, notes d’analyse, photos/PDF et dossier associés. À la prochaine connexion Google, tu seras traité(e) comme un nouvel élève.",
  };
}

async function syncTranscript(
  sql: Sql,
  body: Body,
  req: Request,
  context: Context,
) {
  await requireStudentSession(sql, body);
  if (!body.transcript) throw new HttpError("transcript manquant");

  await sql`
    UPDATE conversations SET
      updated_at = now(),
      last_active_at = now(),
      serie = COALESCE(${body.serie ?? null}, serie),
      city = COALESCE(${body.city ?? null}, city),
      budget = COALESCE(${body.budget ?? null}, budget),
      docs_count = COALESCE(${body.docsCount ?? null}, docs_count),
      stated_choice = COALESCE(${body.statedChoice ?? null}, stated_choice)
    WHERE id = ${body.conversationId}
  `;

  await touchPresence(sql, body.conversationId!, body, req, context);

  await sql`DELETE FROM messages WHERE conversation_id = ${body.conversationId}`;

  for (const m of body.transcript) {
    await sql`
      INSERT INTO messages (conversation_id, role, content)
      VALUES (${body.conversationId}, ${m.role}, ${m.content})
    `;
  }

  const rows = await loadMessages(sql, body.conversationId!);
  const convRows = (await sql`
    SELECT * FROM conversations WHERE id = ${body.conversationId} LIMIT 1
  `) as Record<string, unknown>[];

  return {
    conversation: mapConversation(convRows[0]!),
    messages: rows,
    saved: true,
  };
}

async function listForReview(sql: Sql, body: Body, archived = false) {
  requireReview(body.reviewCode);
  const all = archived
    ? ((await sql`
        SELECT * FROM conversations
        WHERE mentor_hidden_at IS NOT NULL
        ORDER BY mentor_hidden_at DESC
      `) as Record<string, unknown>[])
    : ((await sql`
        SELECT * FROM conversations
        WHERE mentor_hidden_at IS NULL
        ORDER BY COALESCE(last_active_at, updated_at) DESC
      `) as Record<string, unknown>[]);
  return { conversations: all.map(mapConversation) };
}

async function archiveForReview(sql: Sql, body: Body) {
  requireReview(body.reviewCode);
  if (!body.conversationId) throw new HttpError("conversationId manquant");
  const rows = (await sql`
    UPDATE conversations
    SET mentor_hidden_at = now()
    WHERE id = ${body.conversationId}
    RETURNING *
  `) as Record<string, unknown>[];
  if (!rows[0]) throw new HttpError("Conversation introuvable", 404);
  return { conversation: mapConversation(rows[0]) };
}

async function restoreForReview(sql: Sql, body: Body) {
  requireReview(body.reviewCode);
  if (!body.conversationId) throw new HttpError("conversationId manquant");
  const rows = (await sql`
    UPDATE conversations
    SET mentor_hidden_at = NULL
    WHERE id = ${body.conversationId}
    RETURNING *
  `) as Record<string, unknown>[];
  if (!rows[0]) throw new HttpError("Conversation introuvable", 404);
  return { conversation: mapConversation(rows[0]) };
}

async function getForReview(sql: Sql, body: Body) {
  requireReview(body.reviewCode);
  if (!body.conversationId) throw new HttpError("conversationId manquant");

  const convRows = (await sql`
    SELECT * FROM conversations WHERE id = ${body.conversationId} LIMIT 1
  `) as Record<string, unknown>[];
  if (!convRows[0]) throw new HttpError("Conversation introuvable", 404);

  const rows = await loadMessages(sql, body.conversationId);
  const notes = (await sql`
    SELECT * FROM advice_notes WHERE conversation_id = ${body.conversationId} ORDER BY id DESC
  `) as Record<string, unknown>[];

  return {
    conversation: mapConversation(convRows[0]),
    messages: rows,
    adviceNotes: notes.map(mapAdvice),
  };
}

async function analyzeChoice(sql: Sql, body: Body) {
  requireReview(body.reviewCode);
  if (!body.conversationId) throw new HttpError("conversationId manquant");

  const data = await getForReview(sql, body);
  const transcript = data.messages
    .map((m) => `${m.role === "user" ? "Elle" : "Miss Rahl"}: ${m.content}`)
    .join("\n\n");

  const apiKey = getMistralKey();
  if (!apiKey) throw new Error("MISTRAL_API_KEY manquante");

  const prompt = `Tu es un mentor d'orientation au Togo. Tu analyses l'historique entre une jeune et Miss Rahl (IA).

Profil fiche: ${JSON.stringify({
    name: data.conversation.friendName,
    serie: data.conversation.serie,
    city: data.conversation.city,
    budget: data.conversation.budget,
    docs: data.conversation.docsCount,
    statedChoice: data.conversation.statedChoice || body.statedChoice || "non précisé",
  })}

HISTORIQUE:
${transcript}

Rédige en Markdown:
1. ## Synthèse du profil
2. ## Ce qu'elle semble vouloir
3. ## Si ce choix est raisonnable (oui / mitigé / non) — avec raisons
4. ## Alternative(s) concrètes au Togo (écoles/filières CAMES) si le choix est risqué
5. ## Ce que tu conseilles au proche (moi) de lui dire, avec tact

Sois lucide: aimer ≠ réussir. Appuie-toi sur notes/peurs/contraintes évoquées.`;

  const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "mistral-small-latest",
      temperature: 0.35,
      max_tokens: 2200,
      messages: [
        { role: "system", content: "Tu réponds en français, Markdown, sans flatterie." },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Mistral ${response.status}: ${await response.text()}`);
  }

  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = json.choices?.[0]?.message?.content?.trim() || "Pas d'analyse.";

  const noteRows = (await sql`
    INSERT INTO advice_notes (conversation_id, content)
    VALUES (${body.conversationId}, ${content})
    RETURNING *
  `) as Record<string, unknown>[];

  return { analysis: content, note: mapAdvice(noteRows[0]!) };
}

export default async (req: Request, context: Context) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors() });
  }
  if (req.method !== "POST") {
    return Response.json({ error: "POST only" }, { status: 405, headers: cors() });
  }

  try {
    const { sql } = getDatabase();
    await ensureSchema(sql);

    const body = (await req.json()) as Body;
    const action = body.action || "open";

    let result: unknown;
    switch (action) {
      case "open":
        result = await openOrCreate(sql, body);
        break;
      case "open_oauth":
        result = await openWithOAuth(sql, body, req, context);
        break;
      case "resume":
        result = await resumeSession(sql, body);
        break;
      case "sync":
        result = await syncTranscript(sql, body, req, context);
        break;
      case "sync_docs":
        result = await syncDocs(sql, body);
        break;
      case "get_docs":
        result = await getDocs(sql, body);
        break;
      case "delete_account":
        result = await deleteAccount(sql, body);
        break;
      case "list":
        result = await listForReview(sql, body, false);
        break;
      case "list_archived":
        result = await listForReview(sql, body, true);
        break;
      case "archive":
        result = await archiveForReview(sql, body);
        break;
      case "restore":
        result = await restoreForReview(sql, body);
        break;
      case "get":
        result = await getForReview(sql, body);
        break;
      case "analyze_choice":
        result = await analyzeChoice(sql, body);
        break;
      case "save_choice": {
        await requireStudentSession(sql, body);
        const rows = (await sql`
          UPDATE conversations
          SET stated_choice = ${body.statedChoice || null}, updated_at = now()
          WHERE id = ${body.conversationId}
          RETURNING *
        `) as Record<string, unknown>[];
        result = { conversation: mapConversation(rows[0]!) };
        break;
      }
      default: {
        const _exhaustive: never = action;
        throw new HttpError(`Action inconnue: ${String(_exhaustive)}`);
      }
    }

    return Response.json(result, { headers: cors() });
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers: cors() },
      );
    }
    const raw = error instanceof Error ? error.message : "Erreur";
    const message =
      raw.includes("Failed query") ||
      raw.includes("not been configured") ||
      raw.includes("ECONNREFUSED")
        ? "Base indisponible. Relance `npm run dev` (plugin Netlify), puis réessaie."
        : raw;
    const status =
      message.includes("incorrect") ||
      message.includes("refusé") ||
      message.includes("expirée") ||
      message.includes("Google")
        ? 401
        : 500;
    return Response.json({ error: message }, { status, headers: cors() });
  }
};

function cors(): HeadersInit {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

export const config: Config = {
  path: "/api/history",
};
