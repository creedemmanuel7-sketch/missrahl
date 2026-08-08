/** Génère une synthèse parents imprimable — sans dépendre des pop-ups. */

export type ParentsExportInput = {
  friendName: string;
  serie: string;
  city: string;
  budget: string;
  docsCount: number;
  messages: { role: "user" | "assistant"; content: string }[];
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mdLiteToHtml(md: string): string {
  const escaped = escapeHtml(md);
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>\n?)+/g, (block) => `<ul>${block}</ul>`)
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br/>");
}

function buildParentsHtml(input: ParentsExportInput): string {
  const title = `Synthèse Miss Rahl — ${input.friendName || "élève"}`;
  const when = new Date().toLocaleString("fr-FR");
  const dialogue = input.messages
    .map((m) => {
      const who = m.role === "user" ? "Élève" : "Miss Rahl";
      return `<article class="msg ${m.role}"><h3>${who}</h3><div class="body"><p>${mdLiteToHtml(m.content)}</p></div></article>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light; }
  body { font-family: Georgia, "Times New Roman", serif; color: #1a1a1a; max-width: 42rem; margin: 1.5rem auto; padding: 0 1.25rem 3rem; line-height: 1.55; }
  h1 { font-size: 1.45rem; margin: 0 0 0.35rem; }
  .meta { color: #555; font-size: 0.9rem; margin-bottom: 1.5rem; }
  .disclaimer { background: #f3f0e8; border-left: 3px solid #1a433a; padding: 0.75rem 1rem; margin: 1rem 0 1.5rem; font-size: 0.9rem; }
  .profil { list-style: none; padding: 0; margin: 0 0 1.5rem; }
  .profil li { margin: 0.25rem 0; }
  .msg { margin: 1.1rem 0; padding-bottom: 0.85rem; border-bottom: 1px solid #e5e1d8; }
  .msg h3 { font-size: 0.95rem; margin: 0 0 0.35rem; color: #1a433a; }
  .msg.user h3 { color: #444; }
  .body p { margin: 0.4rem 0; }
  ul { margin: 0.4rem 0; padding-left: 1.2rem; }
  @media print {
    body { margin: 0; max-width: none; }
    .no-print { display: none !important; }
  }
</style>
</head>
<body>
  <p class="no-print" style="margin-bottom:1rem">
    <button onclick="window.print()" style="padding:0.6rem 1rem;font-size:1rem;cursor:pointer">
      Imprimer / Enregistrer en PDF
    </button>
  </p>
  <h1>${escapeHtml(title)}</h1>
  <p class="meta">Généré le ${escapeHtml(when)} · Miss Rahl (orientation post-bac Togo)</p>
  <div class="disclaimer">
    Les dates d’inscription et frais restent <strong>indicatifs</strong> :
    vérifiez toujours sur les sites officiels (edusup.gouv.tg, établissements).
    Miss Rahl oriente ; elle ne remplace pas un conseiller humain.
  </div>
  <h2>Profil</h2>
  <ul class="profil">
    <li><strong>Prénom :</strong> ${escapeHtml(input.friendName || "—")}</li>
    <li><strong>Série :</strong> ${escapeHtml(input.serie || "—")}</li>
    <li><strong>Ville :</strong> ${escapeHtml(input.city || "—")}</li>
    <li><strong>Budget :</strong> ${escapeHtml(input.budget || "—")}</li>
    <li><strong>Documents :</strong> ${input.docsCount}/8</li>
  </ul>
  <h2>Échanges</h2>
  ${dialogue || "<p>Aucun message.</p>"}
</body>
</html>`;
}

/**
 * Impression via iframe invisible — ne dépend pas des pop-ups navigateur.
 * Fallback : téléchargement HTML si print impossible.
 */
export function openParentsPrintView(input: ParentsExportInput) {
  const html = buildParentsHtml(input);
  const filename = `miss-rahl-synthese-${(input.friendName || "eleve")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "-")}-${Date.now()}.html`;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "Impression synthèse parents");
  iframe.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;";
  document.body.appendChild(iframe);

  const frame = iframe.contentWindow;
  const doc = frame?.document;
  if (!frame || !doc) {
    iframe.remove();
    downloadHtml(html, filename);
    return { mode: "download" as const };
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 1500);
  };

  const triggerPrint = () => {
    try {
      frame.focus();
      frame.print();
      cleanup();
    } catch {
      iframe.remove();
      downloadHtml(html, filename);
    }
  };

  // Laisser le document se peindre avant print
  window.setTimeout(triggerPrint, 250);
  return { mode: "print" as const };
}

function downloadHtml(html: string, filename: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
