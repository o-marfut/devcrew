import { describe, expect, it } from "vitest";
import { Plan, Review, TestReport } from "../schemas/index.js";
describe("Plan", () => {
  it("blocked план вимагає питань", () => {
    expect(Plan.safeParse({ status: "blocked", issue: "1", questions: [] }).success).toBe(false);
  });
  it("ready план вимагає кроків", () => {
    const r = Plan.safeParse({
      status: "ready",
      issue: "1",
      summary: "Додати alias",
      acceptance: ["alias працює"],
      steps: [],
    });
    expect(r.success).toBe(false);
  });
});
describe("Review", () => {
  const major = {
    category: "correctness",
    severity: "major",
    file: "app/links.ts",
    line: 10,
    message: "Немає перевірки на зайнятий alias",
  };
  it("approve з major відхиляється", () => {
    const r = Review.safeParse({
      iteration: 1,
      verdict: "approve",
      summary: "Виглядає добре",
      findings: [major],
    });
    expect(r.success).toBe(false);
  });
  it("changes_requested без blocker/major відхиляється", () => {
    const r = Review.safeParse({
      iteration: 1,
      verdict: "changes_requested",
      summary: "Дрібниці",
      findings: [],
    });
    expect(r.success).toBe(false);
  });
});
describe("TestReport", () => {
  it("passed суперечить failed > 0", () => {
    const r = TestReport.safeParse({
      iteration: 1,
      passed: true,
      total: 3,
      failed: 1,
      coverage: 90,
      testsAdded: [],
      acceptanceCovered: [],
    });
    expect(r.success).toBe(false);
  });
});
