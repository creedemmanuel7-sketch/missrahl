import {
  clearSessionCookieHeader,
  createSessionToken,
  resolveSessionUser,
  sessionCookieHeader,
} from "../src/lib/server/session.js";
import {
  cors,
  googleClientId,
  googleClientSecret,
} from "../src/lib/server/env.js";

function requestUrl(req: Request): URL {
  try {
    return new URL(req.url);
  } catch {
    const host =
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      "localhost";
    const proto = req.headers.get("x-forwarded-proto") || "https";
    return new URL(req.url, `${proto}://${host}`);
  }
}

function originOf(req: Request): string {
  const url = requestUrl(req);
  const proto =
    req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  const host =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    url.host;
  return `${proto}://${host}`;
}

async function handle(req: Request) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors() });
  }

  const url = requestUrl(req);
  const action = url.searchParams.get("action") || "me";

  if (action === "logout") {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors(),
        "Set-Cookie": clearSessionCookieHeader(),
      },
    });
  }

  if (action === "google") {
    const clientId = googleClientId();
    if (!clientId) {
      return Response.json(
        {
          error:
            "GOOGLE_CLIENT_ID manquant. Crée un client OAuth Google et ajoute-le sur Vercel.",
        },
        { status: 500, headers: cors() },
      );
    }
    const intent = url.searchParams.get("intent") === "login" ? "login" : "signup";
    const redirectUri = `${originOf(req)}/api/auth?action=callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("access_type", "online");
    // login : ne pas forcer le sélecteur à chaque fois si session Google déjà là
    if (intent === "signup") {
      authUrl.searchParams.set("prompt", "select_account");
    }
    authUrl.searchParams.set("state", `miss-rahl:${intent}`);
    return Response.redirect(authUrl.toString(), 302);
  }

  if (action === "callback") {
    const code = url.searchParams.get("code");
    const err = url.searchParams.get("error");
    const origin = originOf(req);
    if (err || !code) {
      const desc =
        url.searchParams.get("error_description") ||
        err ||
        "Connexion Google annulée";
      return Response.redirect(
        `${origin}/?auth=error&msg=${encodeURIComponent(desc)}`,
        302,
      );
    }

    const clientId = googleClientId();
    const clientSecret = googleClientSecret();
    if (!clientId || !clientSecret) {
      return Response.redirect(
        `${origin}/?auth=error&msg=${encodeURIComponent("OAuth Google non configuré")}`,
        302,
      );
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth?action=callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const t = await tokenRes.text();
      return Response.redirect(
        `${origin}/?auth=error&msg=${encodeURIComponent(`Token Google: ${t.slice(0, 120)}`)}`,
        302,
      );
    }

    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) {
      return Response.redirect(
        `${origin}/?auth=error&msg=${encodeURIComponent("Pas de access_token Google")}`,
        302,
      );
    }

    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      { headers: { Authorization: `Bearer ${tokens.access_token}` } },
    );
    if (!profileRes.ok) {
      return Response.redirect(
        `${origin}/?auth=error&msg=${encodeURIComponent("Profil Google inaccessible")}`,
        302,
      );
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
    };
    if (!profile.sub) {
      return Response.redirect(
        `${origin}/?auth=error&msg=${encodeURIComponent("Profil Google invalide")}`,
        302,
      );
    }

    const session = createSessionToken({
      id: profile.sub,
      email: profile.email,
      name: profile.name,
    });

    return new Response(null, {
      status: 302,
      headers: {
        // Retour explicite sur Miss Rahl (pas sur Google)
        Location: `${origin}/?auth=ok&src=miss-rahl`,
        "Set-Cookie": sessionCookieHeader(session),
        "Cache-Control": "no-store",
      },
    });
  }

  const user = resolveSessionUser(req);
  if (!user) {
    return Response.json({ user: null }, { status: 200, headers: cors() });
  }
  return Response.json(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    },
    { headers: cors() },
  );
}

export async function GET(req: Request) {
  return handle(req);
}

export async function POST(req: Request) {
  return handle(req);
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: cors() });
}
