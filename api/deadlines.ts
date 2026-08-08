import {
  cors,
  readDeadlinesForUi,
  runDeadlineRefresh,
} from "../src/lib/server/deadlines.js";

async function handle(req: Request) {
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
    console.error("[deadlines]", message);
    return Response.json({ error: message }, { status: 500, headers: cors() });
  }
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
