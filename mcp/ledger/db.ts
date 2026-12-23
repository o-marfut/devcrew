import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
export type Verdict = "approve" | "changes_requested" | "blocked" | "failed";
export type RunRecord = {
  issue: string;
  branch: string | null;
  pr: string | null;
  verdict: Verdict;
  iterations: number;
  failedStep: string | null;
  reason: string | null;
};
export type Db = Database.Database;
export function openDb(file = process.env.DEVCREW_LEDGER ?? ".devcrew/ledger.db"): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.exec(`CREATE TABLE IF NOT EXISTS runs (
id INTEGER PRIMARY KEY AUTOINCREMENT,
created_at TEXT NOT NULL DEFAULT (datetime('now')),
issue TEXT NOT NULL,
branch TEXT,
pr TEXT,
verdict TEXT NOT NULL,
iterations INTEGER NOT NULL,
failed_step TEXT,
reason TEXT
)`);
  return db;
}
export function recordRun(db: Db, run: RunRecord): number {
  const res = db
    .prepare(
      `INSERT INTO runs (issue, branch, pr, verdict, iterations,
failed_step, reason)
VALUES (@issue, @branch, @pr, @verdict, @iterations,
@failedStep, @reason)`,
    )
    .run(run);
  return Number(res.lastInsertRowid);
}
export function listRuns(db: Db, limit = 20, verdict?: Verdict) {
  const where = verdict ? "WHERE verdict = @verdict" : "";
  return db
    .prepare(`SELECT * FROM runs ${where} ORDER BY id DESC LIMIT @limit`)
    .all({ limit, verdict });
}
export function runStats(db: Db, days = 30) {
  const since = `-${days} days`;
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total,
AVG(verdict = 'approve') AS approveRate,
AVG(iterations) AS avgIterations
FROM runs WHERE created_at >= datetime('now', @since)`,
    )
    .get({ since });
  const failedBySteps = db
    .prepare(
      `SELECT failed_step AS step, COUNT(*) AS count FROM runs
WHERE failed_step IS NOT NULL AND created_at >= datetime('now',
@since)
GROUP BY failed_step ORDER BY count DESC`,
    )
    .all({ since });
  return { days, ...(totals as object), failedBySteps };
}
export function slowestIssues(db: Db, limit = 5, days = 30) {
  const since = `-${days} days`;
  return db
    .prepare(
      `SELECT issue,
MAX(iterations) AS maxIterations,
SUM(iterations) AS totalIterations,
COUNT(*) AS runs,
MAX(created_at) AS lastRunAt
FROM runs WHERE created_at >= datetime('now', @since)
GROUP BY issue
ORDER BY maxIterations DESC, totalIterations DESC, runs DESC
LIMIT @limit`,
    )
    .all({ since, limit });
}
