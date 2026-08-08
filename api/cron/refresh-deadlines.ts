import { runDeadlineRefresh } from "../../src/lib/server/deadlines.js";
import { env } from "../../src/lib/server/env.js";

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const cronSecret = env("CRON_SECRET");
  if (cronSecret && auth !== `Bearer ${cronSecret}`) {
    const isVercelCron = Boolean(req.headers.get("x-vercel-cron"));
    if (!isVercelCron) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const result = await runDeadlineRefresh();
    return Response.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur";
    console.error("[cron/refresh-deadlines]", message);
    return Response.json({ error: message }, { status: 500 });
  }
}
