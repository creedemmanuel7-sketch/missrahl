import type { Config } from "@netlify/functions";
import { cors, readDeadlinesForUi, runDeadlineRefresh } from "../../src/lib/deadlinesServer";

/** API publique checklist — pas de schedule ici (interdit avec path custom). */
export default async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors() });
  }

  try {
    if (req.method === "POST") {
      const result = await runDeadlineRefresh();
      return Response.json(result, { headers: cors() });
    }

    if (req.method !== "GET") {
      return Response.json(
        { error: "GET or POST only" },
        { status: 405, headers: cors() },
      );
    }

    return Response.json(await readDeadlinesForUi(), { headers: cors() });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur";
    return Response.json({ error: message }, { status: 500, headers: cors() });
  }
};

export const config: Config = {
  path: "/api/deadlines",
};
