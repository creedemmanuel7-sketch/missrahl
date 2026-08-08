import {
  createHmac,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { deleteDocsBlob, mergeDocsBlob, readDocsBlob } from "../src/lib/server/blob.js";
import { getSql, type Sql } from "../src/lib/server/db.js";
import {
  friendCode as envFriendCode,
  isAcceptedPlatformCode,
  mistralKey,
  pinSecret as envPinSecret,
  reviewCode as envReviewCode,
  cors,
} from "../src/lib/server/env.js";
import { resolveSessionUser } from "../src/lib/server/session.js";
import { summarizeLlmUsage } from "../src/lib/server/llmUsage.js";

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
    | "save_feedback"
    | "sync_docs"
    | "get_docs"
    | "delete_account"
    | "usage_stats"
    | "list_threads"
    | "new_thread"
    | "open_thread";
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
  messageIndex?: number;
  vote?: "up" | "down";
  note?: string;
  messageSnippet?: string;
  threadId?: string;
  threadTitle?: string;
  usageRange?: "7d" | "30d" | "90d" | "month";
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
  return envFriendCode();
}

function reviewCode(): string {
  return envReviewCode();
}

function pinSecret(): string {
  return envPinSecret();
}

function getMistralKey(): string | undefined {
  return mistralKey();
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

function geoFromRequest(req: Request): {
  country: string | null;
  city: string | null;
} {
  return {
    country: req.headers.get("x-vercel-ip-country"),
    city: req.headers.get("x-vercel-ip-city"),
  };
}

async function touchPresence(
  sql: Sql,
  conversationId: string,
  body: Body,
  req: Request,
  _context: unknown,
  extras?: {
    email?: string | null;
    authProvider?: string | null;
  },
) {
  const geo = geoFromRequest(req);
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
  await sql`
    CREATE TABLE IF NOT EXISTS message_feedback (
      id serial PRIMARY KEY NOT NULL,
      conversation_id text NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      message_index integer NOT NULL,
      vote text NOT NULL,
      note text,
      message_snippet text,
      created_at timestamp DEFAULT now() NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS chat_threads (
      id text PRIMARY KEY NOT NULL,
      conversation_id text NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      title text NOT NULL,
      messages jsonb NOT NULL DEFAULT '[]'::jsonb,
      created_at timestamp DEFAULT now() NOT NULL,
      updated_at timestamp DEFAULT now() NOT NULL
    )
  `;
}

async function saveFeedback(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  const vote = body.vote;
  if (vote !== "up" && vote !== "down") {
    throw new HttpError("Vote invalide.", 400);
  }
  const messageIndex =
    typeof body.messageIndex === "number" ? body.messageIndex : -1;
  if (messageIndex < 0) {
    throw new HttpError("Index de message invalide.", 400);
  }
  const note = (body.note || "").trim().slice(0, 800) || null;
  const snippet = (body.messageSnippet || "").trim().slice(0, 400) || null;
  await sql`
    INSERT INTO message_feedback (conversation_id, message_index, vote, note, message_snippet)
    VALUES (
      ${body.conversationId},
      ${messageIndex},
      ${vote},
      ${note},
      ${snippet}
    )
  `;
  return { ok: true };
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
  const sessionToken = String(row.session_token || "");
  // Docs hors payload session (trop lourds) — le client appelle get_docs
  return { conversation: conv, messages, docs: {}, sessionToken };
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
  return resolveSessionUser(req);
}

async function openWithOAuth(
  sql: Sql,
  body: Body,
  req: Request,
  context: unknown,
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

async function resumeSession(sql: Sql, body: Body, req: Request) {
  requireFriend(body.accessCode);
  if (!body.conversationId) {
    throw new HttpError("Session manquante.", 401);
  }

  if (body.sessionToken?.trim()) {
    const rows = (await sql`
      SELECT * FROM conversations
      WHERE id = ${body.conversationId}
        AND access_code = ${friendCode()}
        AND session_token = ${body.sessionToken.trim()}
      LIMIT 1
    `) as Record<string, unknown>[];
    if (rows[0]) {
      return sessionBundle(sql, rows[0]);
    }
  }

  // Cookie Google encore valide → réouvrir sans repasser par le sélecteur de compte
  const identity = await resolveIdentityUser(req);
  if (identity) {
    const byId = (await sql`
      SELECT * FROM conversations
      WHERE id = ${body.conversationId}
        AND access_code = ${friendCode()}
        AND identity_user_id = ${identity.id}
      LIMIT 1
    `) as Record<string, unknown>[];
    if (byId[0]) {
      const token = newSessionToken();
      await sql`
        UPDATE conversations
        SET session_token = ${token}, updated_at = now(), last_active_at = now()
        WHERE id = ${body.conversationId}
      `;
      const updated = (await sql`
        SELECT * FROM conversations WHERE id = ${body.conversationId} LIMIT 1
      `) as Record<string, unknown>[];
      return sessionBundle(sql, updated[0]!);
    }
  }

  throw new HttpError("Session expirée. Reconnecte-toi avec Google.", 401);
}

async function loadDocs(conversationId: string) {
  return readDocsBlob(conversationId);
}

async function syncDocs(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  if (!body.docs && !(body.removeSlots && body.removeSlots.length)) {
    throw new HttpError("docs manquants");
  }

  const upsert: Record<string, DocPayload | undefined> = {};
  if (body.docs) {
    for (const [k, v] of Object.entries(body.docs)) {
      upsert[k] = v;
    }
  }

  let merged: Record<string, DocPayload>;
  try {
    merged = await mergeDocsBlob(
      body.conversationId!,
      upsert,
      body.removeSlots || [],
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erreur stockage docs";
    throw new HttpError(`Sync docs échouée: ${msg.slice(0, 180)}`, 500);
  }

  const count = Object.keys(merged).length;

  await sql`
    UPDATE conversations SET
      docs_count = ${count},
      updated_at = now()
    WHERE id = ${body.conversationId}
  `;

  return { saved: true, docsCount: count, slots: Object.keys(merged) };
}

async function getDocs(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  const docs = await loadDocs(body.conversationId!);
  const count = Object.keys(docs).length;
  await sql`
    UPDATE conversations SET docs_count = ${count}, updated_at = now()
    WHERE id = ${body.conversationId}
  `;
  return { docs, docsCount: count };
}

function threadTitleFromMessages(
  messages: { role: string; content: string }[],
): string {
  const firstUser = messages.find((m) => m.role === "user");
  if (!firstUser?.content?.trim()) return "Entretien";
  const t = firstUser.content.trim().replace(/\s+/g, " ");
  return t.length > 48 ? `${t.slice(0, 45)}…` : t;
}

async function listThreads(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  const rows = (await sql`
    SELECT id, title, created_at, updated_at,
           jsonb_array_length(messages) AS message_count
    FROM chat_threads
    WHERE conversation_id = ${body.conversationId}
    ORDER BY updated_at DESC
    LIMIT 40
  `) as Record<string, unknown>[];
  return {
    threads: rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      messageCount: Number(r.message_count) || 0,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })),
  };
}

async function archiveActiveToThread(
  sql: Sql,
  conversationId: string,
  friendName: string,
) {
  const existing = await loadMessages(sql, conversationId);
  const substantive = existing.filter(
    (m) =>
      !(
        m.role === "assistant" &&
        existing.length <= 1 &&
        /Miss Rahl/i.test(m.content)
      ),
  );
  // Archive if there's at least one user message
  if (!existing.some((m) => m.role === "user")) return null;

  const id = randomUUID();
  const title = threadTitleFromMessages(existing);
  const payload = existing.map((m) => ({ role: m.role, content: m.content }));
  await sql`
    INSERT INTO chat_threads (id, conversation_id, title, messages, created_at, updated_at)
    VALUES (
      ${id},
      ${conversationId},
      ${title},
      ${JSON.stringify(payload)}::jsonb,
      now(),
      now()
    )
  `;
  void friendName;
  void substantive;
  return id;
}

async function newThread(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  const convId = body.conversationId!;
  await archiveActiveToThread(sql, convId, body.friendName || "");

  await sql`DELETE FROM messages WHERE conversation_id = ${convId}`;
  const name = body.friendName?.trim() || "toi";
  const opening = `Salut ${name}, je suis **Miss Rahl** — *Repères pour l’Avenir, Honnêteté & Lucidité*.

On va faire ça comme un vrai entretien : je te pose des questions précises, tu réponds, et on avance ensemble. Pas de long rapport d’un coup.

> **Important :** les dates d’inscription et frais restent **indicatifs**. Vérifie toujours sur les sites officiels (edusup.gouv.tg, établissements) avant de décider.

**Pour commencer :** qu’est-ce que tu aimes faire quand tu n’es pas en classe ?`;

  await sql`
    INSERT INTO messages (conversation_id, role, content)
    VALUES (${convId}, ${"assistant"}, ${opening})
  `;
  const messages = await loadMessages(sql, convId);
  const threads = await listThreads(sql, body);
  return { messages, ...threads };
}

async function openThread(sql: Sql, body: Body) {
  await requireStudentSession(sql, body);
  const threadId = body.threadId?.trim();
  if (!threadId) throw new HttpError("Fil de discussion manquant.", 400);

  // Archive current active chat first
  await archiveActiveToThread(sql, body.conversationId!, body.friendName || "");

  const rows = (await sql`
    SELECT * FROM chat_threads
    WHERE id = ${threadId} AND conversation_id = ${body.conversationId}
    LIMIT 1
  `) as Record<string, unknown>[];
  if (!rows[0]) throw new HttpError("Discussion introuvable.", 404);

  const raw = rows[0].messages;
  const parsed = (
    typeof raw === "string" ? JSON.parse(raw) : raw
  ) as { role: string; content: string }[];

  await sql`DELETE FROM messages WHERE conversation_id = ${body.conversationId}`;
  for (const m of parsed) {
    await sql`
      INSERT INTO messages (conversation_id, role, content)
      VALUES (
        ${body.conversationId},
        ${m.role === "user" ? "user" : "assistant"},
        ${m.content}
      )
    `;
  }

  // Remove the opened archive so we don't duplicate when re-archiving later
  await sql`
    DELETE FROM chat_threads
    WHERE id = ${threadId} AND conversation_id = ${body.conversationId}
  `;

  const messages = await loadMessages(sql, body.conversationId!);
  const threads = await listThreads(sql, body);
  return { messages, ...threads, openedTitle: String(rows[0].title) };
}

async function deleteAccount(sql: Sql, body: Body) {
  const row = await requireStudentSession(sql, body);
  const id = String(row.id);

  try {
    await deleteDocsBlob(id);
  } catch {
    // blob déjà absent — on continue la purge SQL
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
  context: unknown,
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
      stated_choice = COALESCE(${body.statedChoice ?? null}, stated_choice)
    WHERE id = ${body.conversationId}
  `;

  await touchPresence(sql, body.conversationId!, body, req, context);

  const existing = await loadMessages(sql, body.conversationId!);
  // Garde-fou : une file hors-ligne périmée ne doit pas écraser un historique plus long
  if (
    existing.length > 0 &&
    body.transcript.length > 0 &&
    body.transcript.length < existing.length
  ) {
    return {
      saved: false,
      skipped: "shorter_transcript",
      messages: existing,
    };
  }

  await sql`DELETE FROM messages WHERE conversation_id = ${body.conversationId}`;

  for (const m of body.transcript) {
    await sql`
      INSERT INTO messages (conversation_id, role, content)
      VALUES (${body.conversationId}, ${m.role}, ${m.content})
    `;
  }

  const rows = await loadMessages(sql, body.conversationId!);
  return {
    saved: true,
    messages: rows,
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

async function handle(req: Request) {
  const context = {};
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors() });
  }
  if (req.method !== "POST") {
    return Response.json({ error: "POST only" }, { status: 405, headers: cors() });
  }

  try {
    const sql = getSql();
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
        result = await resumeSession(sql, body, req);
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
      case "save_feedback":
        result = await saveFeedback(sql, body);
        break;
      case "usage_stats": {
        requireReview(body.reviewCode);
        const range =
          body.usageRange === "7d" ||
          body.usageRange === "90d" ||
          body.usageRange === "month"
            ? body.usageRange
            : "30d";
        result = await summarizeLlmUsage(sql, range);
        break;
      }
      case "list_threads":
        result = await listThreads(sql, body);
        break;
      case "new_thread":
        result = await newThread(sql, body);
        break;
      case "open_thread":
        result = await openThread(sql, body);
        break;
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
        ? "Base indisponible. Vérifie POSTGRES_URL sur Vercel, puis réessaie."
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
}

export async function POST(req: Request) {
  return handle(req);
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: cors() });
}


