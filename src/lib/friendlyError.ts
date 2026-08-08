/** Messages d’erreur compréhensibles (IHM : erreur ≠ échec, pas de codes bruts). */
export function friendlyError(raw: string): string {
  const msg = raw.trim();
  const lower = msg.toLowerCase();

  if (!msg) return "Une erreur est survenue. Réessaie dans un instant.";

  if (
    lower.includes("network") ||
    lower.includes("failed to fetch") ||
    lower.includes("hors ligne") ||
    lower.includes("offline")
  ) {
    return "Pas de connexion pour le moment. Vérifie ton réseau, puis réessaie.";
  }

  if (
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("non autorisé") ||
    lower.includes("accès refusé") ||
    lower.includes("code")
  ) {
    return "Accès refusé. Vérifie le code plateforme, puis réessaie.";
  }

  if (lower.includes("timeout") || lower.includes("délai") || lower.includes("timed out")) {
    return "La réponse a mis trop longtemps. Réessaie — tes données sont déjà sauvegardées.";
  }

  if (lower.includes("<html") || lower.includes("unexpected token")) {
    return "Le serveur a répondu trop lentement. Réessaie dans quelques secondes.";
  }

  if (lower.includes("google") && (lower.includes("annul") || lower.includes("refus"))) {
    return "Connexion Google annulée. Tu peux réessayer quand tu veux.";
  }

  // Éviter d’afficher des codes techniques seuls
  if (/^erreur?\s*\d{3}$/i.test(msg) || /^error\s*\d{3}$/i.test(msg)) {
    return "Une erreur technique est survenue. Réessaie — si ça continue, dis-le à ton proche.";
  }

  return msg;
}
