import path from "node:path";
import { agentName, relPath, type HookInput } from "./lib.js";
import { schemaFor } from "../../schemas/index.js";

// ---------- Bash ----------

function pushesToMain(cmd: string): boolean {
  const m = cmd.match(/\bgit\s+push\b(.*)/);
  if (!m) return false;
  return (m[1] ?? "")
    .split(/\s+/)
    .some(
      (t) =>
        /^\+?(HEAD:)?(refs\/heads\/)?(main|master)$/.test(t) ||
        /:(refs\/heads\/)?(main|master)$/.test(t),
    );
}

const ALWAYS_DENY: Array<[RegExp, string]> = [
  [/\bgit\s+push\b.*(\s--force(-with-lease)?\b|\s-f\b|\s\+\S)/, "force push заборонений"],
  [/\bgh\s+pr\s+merge\b/, "зливати PR може лише людина"],
  [/\b(curl|wget|nc|ssh|scp)\b/, "мережеві виклики заборонені"],
  [/\brm\s+-\w*r\w*\s+(\/|~|\.\.)/, "видалення поза репозиторієм заборонене"],
  [/(^|[\s/])\.env\b/, "робота з .env заборонена"],
];

/** Агенти, яким дозволені лише читальні команди. */
const READ_ONLY: Record<string, RegExp[]> = {
  planner: [/^gh issue view\b/, /^git (log|status|show)\b/],
  reviewer: [/^git (diff|log|show|status)\b/],
};

export function checkBash(input: HookInput): string | null {
  const cmd = String(input.tool_input?.command ?? "").trim();
  if (pushesToMain(cmd)) return "push у main заборонений: працюй у гілці devcrew/*";
  for (const [re, reason] of ALWAYS_DENY) if (re.test(cmd)) return reason;

  const agent = agentName(input);
  const allowed = READ_ONLY[agent];
  if (allowed) {
    if (/[;&|`$><]/.test(cmd)) {
      return `${agent}: ланцюжки, підстановки й перенаправлення заборонені`;
    }
    if (!allowed.some((re) => re.test(cmd))) {
      return `${agent} може виконувати лише читальні команди`;
    }
  }
  return null;
}

// ---------- файли ----------

const PROTECTED = [/^\.github\/workflows\//, /^\.claude\//, /(^|\/)\.env/];
const ARTIFACTS_ONLY = new Set(["planner", "reviewer"]);

function targetFile(input: HookInput): string {
  return String(input.tool_input?.file_path ?? "");
}

export function checkPaths(input: HookInput): string | null {
  const rel = relPath(input, targetFile(input));
  if (rel === null) return `запис поза репозиторієм заборонений: ${targetFile(input)}`;
  if (PROTECTED.some((re) => re.test(rel))) {
    return `файл захищений, його змінює лише людина: ${rel}`;
  }
  const agent = agentName(input);
  if (ARTIFACTS_ONLY.has(agent) && !rel.startsWith(".devcrew/runs/")) {
    return `${agent} може писати лише в .devcrew/runs/, а не в ${rel}`;
  }
  return null;
}

export function checkTestsOnly(input: HookInput): string | null {
  const rel = relPath(input, targetFile(input));
  if (rel && (rel.startsWith("app/tests/") || rel.startsWith(".devcrew/runs/"))) return null;
  return `tester змінює лише app/tests/ і свій звіт. Баг у коді опиши в test-report.json: ${rel ?? targetFile(input)}`;
}

// ---------- артефакти ----------

export function validateArtifact(rel: string, raw: string): string | null {
  if (!rel.startsWith(".devcrew/runs/")) return null;
  const schema = schemaFor(path.posix.basename(rel));
  if (!schema) return null;

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    return `${rel}: невалідний JSON — ${(e as Error).message}`;
  }

  const result = schema.safeParse(data);
  if (result.success) return null;
  const issues = result.error.issues.map(
    (i) => `- ${i.path.join(".") || "(корінь)"}: ${i.message}`,
  );
  return `${rel} не відповідає схемі. Виправ і запиши файл знову:\n${issues.join("\n")}`;
}
