import { put, del, list } from "@vercel/blob";

type DocPayload = {
  name: string;
  mimeType: string;
  base64: string;
};

type DocsBlob = {
  docs: Record<string, DocPayload>;
  updatedAt: string;
};

function legacyDocsPath(conversationId: string) {
  return `friend-docs/conv-${conversationId}.json`;
}

function slotPrefix(conversationId: string) {
  return `friend-docs/${conversationId}/`;
}

function slotPath(conversationId: string, slotId: string) {
  return `friend-docs/${conversationId}/${slotId}.json`;
}

function metaPath() {
  return `deadline-meta/last-refresh.json`;
}

async function fetchBlobJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function findBlobUrl(pathname: string): Promise<string | null> {
  try {
    const { blobs } = await list({ prefix: pathname, limit: 30 });
    const exact = blobs.find((b) => b.pathname === pathname);
    if (exact?.url) return exact.url;
    const loose = blobs.find((b) => b.pathname.includes(pathname.split("/").pop() || ""));
    return loose?.url ?? null;
  } catch {
    return null;
  }
}

async function readLegacyBundle(
  conversationId: string,
): Promise<Record<string, DocPayload>> {
  const url = await findBlobUrl(legacyDocsPath(conversationId));
  if (!url) return {};
  const data = (await fetchBlobJson(url)) as DocsBlob | null;
  if (!data?.docs || typeof data.docs !== "object") return {};
  return data.docs;
}

async function readSlotDocs(
  conversationId: string,
): Promise<Record<string, DocPayload>> {
  const prefix = slotPrefix(conversationId);
  try {
    const { blobs } = await list({ prefix, limit: 50 });
    const out: Record<string, DocPayload> = {};
    await Promise.all(
      blobs.map(async (b) => {
        if (!b.pathname.endsWith(".json")) return;
        const name = b.pathname.slice(prefix.length).replace(/\.json$/i, "");
        if (!name || name.includes("/")) return;
        const raw = (await fetchBlobJson(b.url)) as DocPayload | null;
        if (raw?.base64) {
          out[name] = {
            name: raw.name || name,
            mimeType: raw.mimeType || "application/octet-stream",
            base64: raw.base64,
          };
        }
      }),
    );
    return out;
  } catch {
    return {};
  }
}

export async function readDocsBlob(
  conversationId: string,
): Promise<Record<string, DocPayload>> {
  const slotted = await readSlotDocs(conversationId);
  if (Object.keys(slotted).length > 0) return slotted;
  return readLegacyBundle(conversationId);
}

async function writeOneSlot(
  conversationId: string,
  slotId: string,
  doc: DocPayload,
): Promise<void> {
  await put(slotPath(conversationId, slotId), JSON.stringify(doc), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 0,
  });
}

export async function writeDocsBlob(
  conversationId: string,
  docs: Record<string, DocPayload>,
): Promise<void> {
  const entries = Object.entries(docs);
  // Écriture slot-par-slot (évite un JSON monstre illisible / trop lourd)
  for (const [slotId, doc] of entries) {
    if (!doc?.base64) continue;
    await writeOneSlot(conversationId, slotId, {
      name: doc.name || slotId,
      mimeType: doc.mimeType || "application/octet-stream",
      base64: doc.base64,
    });
  }

  // Retirer les slots absents du nouveau set
  const prefix = slotPrefix(conversationId);
  try {
    const { blobs } = await list({ prefix, limit: 50 });
    const keep = new Set(entries.map(([k]) => k));
    for (const b of blobs) {
      const name = b.pathname.slice(prefix.length).replace(/\.json$/i, "");
      if (name && !keep.has(name)) {
        try {
          await del(b.url);
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
}

/** Merge partiel : n’écrit que les slots fournis, sans toucher aux autres. */
export async function mergeDocsBlob(
  conversationId: string,
  upsert: Record<string, DocPayload | undefined>,
  removeSlots: string[] = [],
): Promise<Record<string, DocPayload>> {
  for (const slotId of removeSlots) {
    const url = await findBlobUrl(slotPath(conversationId, slotId));
    if (url) {
      try {
        await del(url);
      } catch {
        /* ignore */
      }
    }
  }

  for (const [slotId, doc] of Object.entries(upsert)) {
    if (!doc?.base64) continue;
    await writeOneSlot(conversationId, slotId, {
      name: doc.name || slotId,
      mimeType: doc.mimeType || "application/octet-stream",
      base64: doc.base64,
    });
  }

  return readDocsBlob(conversationId);
}

export async function deleteDocsBlob(conversationId: string): Promise<void> {
  try {
    const { blobs: slotted } = await list({
      prefix: slotPrefix(conversationId),
      limit: 50,
    });
    for (const b of slotted) {
      try {
        await del(b.url);
      } catch {
        /* continue */
      }
    }
  } catch {
    /* ignore */
  }
  try {
    const url = await findBlobUrl(legacyDocsPath(conversationId));
    if (url) await del(url);
  } catch {
    /* ignore */
  }
}

export async function writeDeadlineMeta(meta: unknown): Promise<void> {
  await put(metaPath(), JSON.stringify(meta), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 0,
  });
}

export async function readDeadlineMeta<T>(): Promise<T | null> {
  const url = await findBlobUrl(metaPath());
  if (!url) return null;
  return (await fetchBlobJson(url)) as T | null;
}
