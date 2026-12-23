import { describe, expect, it } from "vitest";
import {
  listRuns,
  openDb,
  recordRun,
  runStats,
  slowestIssues,
  type RunRecord,
} from "../mcp/ledger/db.js";
const run = (over: Partial<RunRecord> = {}): RunRecord => ({
  issue: "1",
  branch: "devcrew/1-x",
  pr: null,
  verdict: "approve",
  iterations: 1,
  failedStep: null,
  reason: null,
  ...over,
});
describe("ledger", () => {
  it("записує й читає запуски", () => {
    const db = openDb(":memory:");
    recordRun(db, run());
    recordRun(db, run({ issue: "2", verdict: "failed", failedStep: "test" }));
    expect(listRuns(db, 10)).toHaveLength(2);
    expect(listRuns(db, 10, "failed")).toHaveLength(1);
  });
  it("рахує статистику", () => {
    const db = openDb(":memory:");
    recordRun(db, run());
    recordRun(db, run({ verdict: "failed", failedStep: "test", iterations: 2 }));
    expect(runStats(db, 30)).toMatchObject({
      total: 2,
      approveRate: 0.5,
      failedBySteps: [{ step: "test", count: 1 }],
    });
  });
  it("повертає issue з найбільшою кількістю ітерацій", () => {
    const db = openDb(":memory:");
    recordRun(db, run({ issue: "1", iterations: 0 }));
    recordRun(db, run({ issue: "2", iterations: 2, verdict: "failed" }));
    recordRun(db, run({ issue: "2", iterations: 1 }));
    recordRun(db, run({ issue: "3", iterations: 2 }));
    expect(slowestIssues(db, 2, 30)).toMatchObject([
      { issue: "2", maxIterations: 2, totalIterations: 3, runs: 2 },
      { issue: "3", maxIterations: 2, totalIterations: 2, runs: 1 },
    ]);
  });
});
