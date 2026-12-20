// scripts/hooks/require-green.ts
import { execSync } from "node:child_process";
import { allow, block, projectDir, readInput } from "./lib.js";
const input = await readInput();
// Якщо агент уже продовжує роботу після цього хука — відпускаємо, щоб не зациклитися.
// Червоний typecheck тоді потрапить у dev-report.json, і його побачать tester і оркестратор.
if (input.stop_hook_active) allow();
try {
  execSync("npm run typecheck --silent", { cwd: projectDir(input), stdio: "pipe" });
  allow();
} catch (e) {
  const out = String((e as { stdout?: Buffer }).stdout ?? "");
  block(`typecheck червоний. Виправ помилки перед
завершенням:\n${out.slice(-3000)}`);
}
