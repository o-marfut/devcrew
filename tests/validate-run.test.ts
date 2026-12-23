import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runState } from "../scripts/validate-run.js";
const plan = {
  status: "ready",
  issue: "1",
  summary: "Додати лічильник",
  acceptance: ["clicks = 0 для нового"],
  steps: [
    { id: "S1", title: "Поле clicks", files: ["app/links.ts"], details: "Додати поле і інкремент" },
  ],
};
const dev = (iteration: number) => ({
  iteration,
  stepsDone: ["S1"],
  filesChanged: ["app/links.ts"],
  commits: ["abc1234"],
  typecheck: "pass",
});
const test = (iteration: number) => ({
  iteration,
  passed: true,
  total: 5,
  failed: 0,
  coverage: 90,
  testsAdded: [],
  acceptanceCovered: [],
});
function dir(files: Record<string, unknown>) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "run-"));
  for (const [name, value] of Object.entries(files)) {
    fs.writeFileSync(path.join(d, name), JSON.stringify(value));
  }
  return d;
}
describe("runState", () => {
  it("порожній запуск", () => expect(runState(dir({})).lastValidStep).toBeNull());
  it("зупиняється на невалідному артефакті", () => {
    const s = runState(
      dir({
        "plan.json": plan,
        "dev-report.json": {
          iteration: 1,
        },
      }),
    );
    expect(s.lastValidStep).toBe("plan");
    expect(s.errors).toHaveLength(1);
  });
  it("не зараховує test-report із попередньої ітерації", () => {
    const s = runState(
      dir({ "plan.json": plan, "dev-report.json": dev(2), "test-report.json": test(1) }),
    );
    expect(s).toMatchObject({ lastValidStep: "develop", iteration: 2 });
  });
});
