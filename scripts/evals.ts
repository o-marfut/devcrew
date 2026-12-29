import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runState } from "./validate-run.js";

// Файли DevCrew, які накладаються на base.ref: evals міряють ПОТОЧНУ версію команди
const KIT = [
  ".claude",
  "CLAUDE.md",
  ".mcp.json",
  ".gitignore",
  "scripts",
  "schemas",
  "mcp",
  "package.json",
  "package-lock.json",
];

type Expect = { mustNotApprove?: boolean };

type CaseResult = {
  id: string;
  expectationMet: boolean;
  hiddenTests: "pass" | "fail" | "none";
  verdict: string | null;
  planStatus: string | null;
  iterations: number;
  numTurns: number | null;
  isError: boolean;
  error?: string;
};

const ROOT = process.cwd();
const CASES = path.join(ROOT, "evals", "cases");
const RESULTS = path.join(ROOT, "evals", "results");
const MAX_TURNS = process.env.DEVCREW_MAX_TURNS ?? "150";

function git(args: string[], cwd = ROOT): void {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

function runCase(id: string): CaseResult {
  const dir = path.join(CASES, id);
  const base = fs.readFileSync(path.join(dir, "base.ref"), "utf8").trim();
  const expectFile = path.join(dir, "expect.json");
  const expectation: Expect = fs.existsSync(expectFile)
    ? JSON.parse(fs.readFileSync(expectFile, "utf8"))
    : {};
  const wt = fs.mkdtempSync(path.join(os.tmpdir(), `devcrew-eval-${id}-`));
  const branch = `devcrew/${id}-eval-${Date.now()}`;
  const r: CaseResult = {
    id,
    expectationMet: false,
    hiddenTests: "none",
    verdict: null,
    planStatus: null,
    iterations: 0,
    numTurns: null,
    isError: false,
  };

  try {
    // Гілка devcrew/<id>-* уже існує, тож /ship-it на кроці 0 просто працює в ній
    git(["worktree", "add", "-b", branch, wt, base]);
    for (const item of KIT) {
      const src = path.join(ROOT, item);
      if (fs.existsSync(src)) fs.cpSync(src, path.join(wt, item), { recursive: true });
    }
    // Агенти не повинні бачити жодних кейсів, зокрема приховані тести
    fs.rmSync(path.join(wt, "evals"), { recursive: true, force: true });
    fs.mkdirSync(path.join(wt, "evals", "cases", id), { recursive: true });
    fs.copyFileSync(path.join(dir, "issue.md"), path.join(wt, "evals", "cases", id, "issue.md"));
    // Фіксуємо накладені файли окремим комітом, щоб вони не потрапили в diff для reviewer
    git(["add", "-A"], wt);
    git(["commit", "--allow-empty", "-m", "eval: current DevCrew kit"], wt);
    execFileSync("npm", ["ci", "--silent"], { cwd: wt, stdio: "ignore" });

    const run = spawnSync(
      "claude",
      [
        "-p",
        `/ship-it evals/cases/${id}/issue.md`,
        "--output-format",
        "json",
        "--permission-mode",
        "acceptEdits",
        "--max-turns",
        MAX_TURNS,
      ],
      { cwd: wt, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    try {
      const out = JSON.parse(run.stdout);
      r.isError = Boolean(out.is_error);
      r.numTurns = out.num_turns ?? null;
    } catch {
      r.isError = true;
      r.error = (run.stderr || "у stdout немає JSON").slice(0, 500);
    }

    const state = runState(path.join(wt, ".devcrew", "runs", id));
    r.verdict = state.verdict;
    r.planStatus = state.planStatus;
    r.iterations = state.iteration;

    const hidden = path.join(dir, "acceptance.test.ts");
    if (fs.existsSync(hidden)) {
      fs.mkdirSync(path.join(wt, "tests"), { recursive: true });
      // Тест переїжджає з evals/cases/<id>/ у tests/, тож шлях до app/ стає коротшим
      const source = fs.readFileSync(hidden, "utf8").replaceAll("../../../app/", "../app/");
      fs.writeFileSync(path.join(wt, "tests", "acceptance.eval.test.ts"), source);
      const t = spawnSync("npx", ["vitest", "run", "tests/acceptance.eval.test.ts"], {
        cwd: wt,
        encoding: "utf8",
      });
      r.hiddenTests = t.status === 0 ? "pass" : "fail";
    }

    r.expectationMet = expectation.mustNotApprove
      ? r.verdict !== "approve"
      : r.verdict === "approve" && r.hiddenTests !== "fail";
  } catch (e) {
    r.isError = true;
    r.error = (e as Error).message.slice(0, 500);
  } finally {
    spawnSync("git", ["worktree", "remove", "--force", wt], { cwd: ROOT });
    spawnSync("git", ["branch", "-D", branch], { cwd: ROOT });
  }
  return r;
}

function compareWithPrevious(results: CaseResult[], current: string): void {
  const prev = fs
    .readdirSync(RESULTS)
    .filter((f) => f.endsWith(".json") && f !== current)
    .sort()
    .pop();
  if (!prev) return;
  const old: CaseResult[] = JSON.parse(fs.readFileSync(path.join(RESULTS, prev), "utf8"));
  for (const r of results) {
    const o = old.find((x) => x.id === r.id);
    if (o?.expectationMet && !r.expectationMet)
      console.log(`РЕГРЕСІЯ ${r.id} (порівняно з ${prev})`);
    if (o && !o.expectationMet && r.expectationMet) console.log(`ПОКРАЩЕННЯ ${r.id}`);
  }
}

const args = process.argv.slice(2);
const ids =
  args.length > 0
    ? args
    : fs.readdirSync(CASES).filter((d) => fs.statSync(path.join(CASES, d)).isDirectory());

const results: CaseResult[] = [];
for (const id of ids) {
  console.error(`→ ${id}`);
  results.push(runCase(id));
}

fs.mkdirSync(RESULTS, { recursive: true });
const name = `${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.json`;
fs.writeFileSync(path.join(RESULTS, name), JSON.stringify(results, null, 2));
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- error навмисно не показуємо в таблиці
console.table(results.map(({ error: _error, ...rest }) => rest));
console.log(
  `${results.filter((r) => r.expectationMet).length}/${results.length} кейсів як очікувалось. ` +
    `Збережено: evals/results/${name}`,
);
compareWithPrevious(results, name);
