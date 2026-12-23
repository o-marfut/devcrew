import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ARTIFACTS, type Step } from "../schemas/index.js";
export type RunState = {
  lastValidStep: Step | null;
  iteration: number;
  planStatus: "ready" | "blocked" | null;
  testsPassed: boolean | null;
  verdict: "approve" | "changes_requested" | null;
  errors: string[];
};
export function runState(runDir: string): RunState {
  const state: RunState = {
    lastValidStep: null,
    iteration: 0,
    planStatus: null,
    testsPassed: null,
    verdict: null,
    errors: [],
  };
  for (const a of ARTIFACTS) {
    const file = path.join(runDir, a.file);
    if (!fs.existsSync(file)) break;
    let parsed;
    try {
      parsed = a.schema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
    } catch (e) {
      state.errors.push(`${a.file}: ${(e as Error).message}`);
      break;
    }
    if (!parsed.success) {
      state.errors.push(`${a.file}: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
      break;
    }
    const data = parsed.data as Record<string, unknown>;
    if (a.step === "plan") {
      state.planStatus = data.status as RunState["planStatus"];
      state.lastValidStep = "plan";
      if (state.planStatus === "blocked") break;
      continue;
    }
    const iteration = data.iteration as number;
    if (a.step === "develop") state.iteration = iteration;
    else if (iteration !== state.iteration) break; // артефакт із попередньої
    if (a.step === "test") state.testsPassed = data.passed as boolean;
    if (a.step === "review") state.verdict = data.verdict as RunState["verdict"];
    state.lastValidStep = a.step;
  }
  return state;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const n = process.argv[2];
  if (!n) {
    console.error("usage: validate-run.ts <N>");
    process.exit(1);
  }
  console.log(JSON.stringify(runState(path.join(".devcrew/runs", n))));
}
