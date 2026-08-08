import type { Config } from "@netlify/functions";
import { runDeadlineRefresh } from "../../src/lib/deadlinesServer";

/** Cron lun/jeu 06:00 UTC — pas de path custom. */
export default async () => {
  const result = await runDeadlineRefresh();
  return Response.json(result);
};

export const config: Config = {
  schedule: "0 6 * * 1,4",
};
