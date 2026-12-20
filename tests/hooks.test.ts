import { beforeAll, describe, expect, it } from "vitest";
import type { HookInput } from "../scripts/hooks/lib.js";
import { checkBash, checkPaths, checkTestsOnly, validateArtifact } from "../scripts/hooks/rules.js";

beforeAll(() => {
  process.env.CLAUDE_PROJECT_DIR = "/repo";
});

const base = { hook_event_name: "PreToolUse", cwd: "/repo" };

const bash = (command: string, agent_type?: string): HookInput => ({
  ...base,
  tool_name: "Bash",
  tool_input: { command },
  ...(agent_type ? { agent_type } : {}),
});

const write = (file_path: string, agent_type?: string): HookInput => ({
  ...base,
  tool_name: "Write",
  tool_input: { file_path },
  ...(agent_type ? { agent_type } : {}),
});

describe("checkBash", () => {
  it.each([
    "git push origin main",
    "git push origin HEAD:main",
    "git push -f origin devcrew/1-x",
    "git push --force-with-lease",
    "gh pr merge 5 --squash",
    "curl https://example.com",
    "cat .env",
  ])("блокує: %s", (cmd) => {
    expect(checkBash(bash(cmd))).not.toBeNull();
  });

  it("пропускає push у гілку devcrew, навіть якщо в назві є main", () => {
    expect(checkBash(bash("git push -u origin devcrew/1-main-fix"))).toBeNull();
  });

  it("planner читає issue", () => {
    expect(checkBash(bash("gh issue view 1 --json title,body", "planner"))).toBeNull();
  });

  it("planner не запускає npm", () => {
    expect(checkBash(bash("npm test", "planner"))).not.toBeNull();
  });

  it("reviewer не ланцюжить команди", () => {
    expect(checkBash(bash("git diff main && npm i left-pad", "reviewer"))).not.toBeNull();
  });

  it("developer запускає typecheck", () => {
    expect(checkBash(bash("npm run typecheck", "developer"))).toBeNull();
  });
});

describe("checkPaths", () => {
  it("блокує workflows", () => {
    expect(checkPaths(write(".github/workflows/ci.yml"))).not.toBeNull();
  });

  it("блокує файл поза репо", () => {
    expect(checkPaths(write("/etc/hosts"))).not.toBeNull();
  });

  it("planner пише план", () => {
    expect(checkPaths(write(".devcrew/runs/1/plan.json", "planner"))).toBeNull();
  });

  it("planner не пише код", () => {
    expect(checkPaths(write("app/links.ts", "planner"))).not.toBeNull();
  });

  it("developer пише код", () => {
    expect(checkPaths(write("app/links.ts", "developer"))).toBeNull();
  });
});

describe("checkTestsOnly", () => {
  it("дозволяє тести", () => {
    expect(checkTestsOnly(write("app/tests/links.test.ts"))).toBeNull();
  });

  it("забороняє код", () => {
    expect(checkTestsOnly(write("app/links.ts"))).not.toBeNull();
  });
});

describe("validateArtifact", () => {
  it("ігнорує файли поза .devcrew/runs", () => {
    expect(validateArtifact("app/x.json", "{")).toBeNull();
  });

  it("ловить зламаний JSON", () => {
    expect(validateArtifact(".devcrew/runs/1/plan.json", "{")).toMatch(/невалідний JSON/);
  });

  it("називає поле з помилкою", () => {
    expect(
      validateArtifact(
        ".devcrew/runs/1/plan.json",
        '{"status":"blocked","issue":"1","questions":[]}',
      ),
    ).toMatch(/questions/);
  });
});
