export type AuthUser = {
  id: string;
  email?: string;
  name?: string;
};

/** Traite le retour OAuth Google (?auth=ok|error). */
export async function processAuthCallback(): Promise<AuthUser | null> {
  const params = new URLSearchParams(window.location.search);
  const auth = params.get("auth");
  if (auth === "error") {
    const msg =
      params.get("msg") || "Connexion Google annulée ou refusée.";
    window.history.replaceState(null, "", window.location.pathname);
    throw new Error(decodeURIComponent(msg.replace(/\+/g, " ")));
  }
  if (auth === "ok") {
    window.history.replaceState(null, "", window.location.pathname);
    return currentUser();
  }
  return currentUser();
}

/** Redirection Google OAuth (plein écran). */
export function loginWithGoogle(intent: "signup" | "login" = "signup"): void {
  const q = new URLSearchParams({ action: "google", intent });
  window.location.assign(`/api/auth?${q.toString()}`);
}

export function stashLoginContext(
  inviteCode: string,
  displayName: string,
  authIntent: "signup" | "login" = "signup",
) {
  sessionStorage.setItem("miss-rahl-pending-invite", inviteCode.trim());
  sessionStorage.setItem("miss-rahl-pending-name", displayName.trim());
  sessionStorage.setItem("miss-rahl-pending-intent", authIntent);
}

export function readPendingLoginContext() {
  return {
    inviteCode: sessionStorage.getItem("miss-rahl-pending-invite") || "",
    displayName: sessionStorage.getItem("miss-rahl-pending-name") || "",
    authIntent:
      sessionStorage.getItem("miss-rahl-pending-intent") === "login"
        ? ("login" as const)
        : ("signup" as const),
  };
}

export function clearPendingLoginContext() {
  sessionStorage.removeItem("miss-rahl-pending-invite");
  sessionStorage.removeItem("miss-rahl-pending-name");
  sessionStorage.removeItem("miss-rahl-pending-intent");
}

export async function currentUser(): Promise<AuthUser | null> {
  try {
    const res = await fetch("/api/auth?action=me", {
      credentials: "include",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: AuthUser | null };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function signOutIdentity(): Promise<void> {
  try {
    await fetch("/api/auth?action=logout", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // déjà déconnecté
  }
}

export function subscribeAuth(cb: (user: AuthUser | null) => void): () => void {
  let cancelled = false;
  void currentUser().then((user) => {
    if (!cancelled) cb(user);
  });
  const onFocus = () => {
    void currentUser().then((user) => {
      if (!cancelled) cb(user);
    });
  };
  window.addEventListener("focus", onFocus);
  return () => {
    cancelled = true;
    window.removeEventListener("focus", onFocus);
  };
}

/** Plus de JWT côté client (cookie HttpOnly). Conservé pour compat. */
export function readIdentityJwt(): string | null {
  return null;
}
