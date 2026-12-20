import { Plan } from "./plan.js";
import { DevReport } from "./dev-report.js";
import { TestReport } from "./test-report.js";
import { Review } from "./review.js";

export const ARTIFACTS = [
  { step: "plan", file: "plan.json", schema: Plan },
  { step: "develop", file: "dev-report.json", schema: DevReport },
  { step: "test", file: "test-report.json", schema: TestReport },
  { step: "review", file: "review.json", schema: Review },
] as const;

export type Step = (typeof ARTIFACTS)[number]["step"];

export function schemaFor(fileName: string) {
  return ARTIFACTS.find((a) => a.file === fileName)?.schema;
}

export { Plan, DevReport, TestReport, Review };
