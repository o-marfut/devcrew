import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { listRuns, openDb, recordRun, runStats, slowestIssues } from "./db.js";
const db = openDb();
const server = new McpServer({ name: "devcrew-ledger", version: "1.0.0" });
const asText = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});
const verdict = z.enum(["approve", "changes_requested", "blocked", "failed"]);
server.registerTool(
  "record_run",
  {
    description: "Записати підсумок запуску /ship. Викликай один раз наприкінці запуску.",
    inputSchema: {
      issue: z.string(),
      branch: z.string().nullable(),
      pr: z.string().nullable(),
      verdict,
      iterations: z.number().int().min(0).max(2),
      failedStep: z.string().nullable(),
      reason: z.string().nullable(),
    },
  },
  async (run) => asText({ id: recordRun(db, run) }),
);
server.registerTool(
  "list_runs",
  {
    description: "Останні запуски DevCrew, нові спершу. Можна фільтрувати заverdict.",
    inputSchema: {
      limit: z.number().int().min(1).max(100).default(20),
      verdict: verdict.optional(),
    },
  },
  async ({ limit, verdict: v }) => asText(listRuns(db, limit, v)),
);
server.registerTool(
  "run_stats",
  {
    description:
      "Статистика за N днів: кількість, частка approve, середні ітерації, на яких кроках падає.",
    inputSchema: { days: z.number().int().min(1).max(365).default(30) },
  },
  async ({ days }) => asText(runStats(db, days)),
);
server.registerTool(
  "slowest_issues",
  {
    description:
      "Issue, які йшли найважче: з найбільшою кількістю ітерацій (кіл review → виправлення). " +
      "Групує запуски за issue і повертає топ: maxIterations, totalIterations, runs, lastRunAt. " +
      "Використовуй, коли питають, які задачі були найповільнішими, найпроблемнішими, " +
      "найдовше доводились до approve або найчастіше поверталися на доопрацювання.",
    inputSchema: {
      limit: z.number().int().min(1).max(50).default(5),
      days: z.number().int().min(1).max(365).default(30),
    },
  },
  async ({ limit, days }) => asText(slowestIssues(db, limit, days)),
);
await server.connect(new StdioServerTransport());
console.error("devcrew-ledger: ready");
