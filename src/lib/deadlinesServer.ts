/** Compat : logique deadlines côté serveur Vercel. */
export {
  cors,
  readDeadlinesForUi,
  runDeadlineRefresh,
  type DeadlineSnapshot,
} from "./server/deadlines.js";
