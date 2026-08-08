import { useEffect, useMemo } from "react";
import type { UploadedImage } from "../lib/api";

/** Aperçu multi-pages via le viewer PDF du navigateur (scroll / swipe). */
export function PdfPreviewModal({
  image,
  title,
  onClose,
}: {
  image: UploadedImage;
  title: string;
  onClose: () => void;
}) {
  const url = useMemo(() => {
    if (image.previewUrl?.startsWith("blob:")) return image.previewUrl;
    const binary = atob(image.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: image.mimeType || "application/pdf" });
    return URL.createObjectURL(blob);
  }, [image]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (url.startsWith("blob:") && url !== image.previewUrl) {
        URL.revokeObjectURL(url);
      }
    };
  }, [onClose, url, image.previewUrl]);

  return (
    <div className="pdf-modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="pdf-modal">
        <div className="pdf-modal-head">
          <div>
            <strong>{title}</strong>
            <span className="pdf-modal-name">{image.name}</span>
          </div>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            Fermer
          </button>
        </div>
        <p className="pdf-modal-hint">
          Fais défiler pour voir toutes les pages du bulletin.
        </p>
        <iframe className="pdf-modal-frame" title={title} src={url} />
        <a className="btn btn-soft pdf-modal-open" href={url} target="_blank" rel="noreferrer">
          Ouvrir dans un onglet
        </a>
      </div>
    </div>
  );
}
