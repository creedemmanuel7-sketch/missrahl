/** Compresse une image pour upload mobile (JPEG, max 1280px). PDF : inchangé. */
export async function compressImageFile(
  file: File,
  opts: { maxSide?: number; quality?: number } = {},
): Promise<{ blob: Blob; mimeType: string; name: string }> {
  const maxSide = opts.maxSide ?? 1280;
  const quality = opts.quality ?? 0.72;

  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    const maxBytes = 8 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error("PDF trop lourd (max 8 Mo). Compresse-le ou envoie des photos.");
    }
    return {
      blob: file,
      mimeType: "application/pdf",
      name: file.name.toLowerCase().endsWith(".pdf") ? file.name : `${file.name}.pdf`,
    };
  }

  if (!file.type.startsWith("image/")) {
    throw new Error("Envoie une image (JPG/PNG) ou un PDF.");
  }

  if (file.type === "image/svg+xml" || file.type === "image/gif") {
    return { blob: file, mimeType: file.type, name: file.name };
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponible");
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Compression échouée"))),
        "image/jpeg",
        quality,
      );
    });

    const base = file.name.replace(/\.[^.]+$/, "") || "document";
    return {
      blob,
      mimeType: "image/jpeg",
      name: `${base}.jpg`,
    };
  } finally {
    bitmap.close();
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Lecture impossible"));
    reader.readAsDataURL(blob);
  });
}
