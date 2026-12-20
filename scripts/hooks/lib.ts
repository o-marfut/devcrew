import path from "node:path";

export type HookInput = {
  hook_event_name: string;
  cwd: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  agent_type?: string;
  stop_hook_active?: boolean;
};

export async function readInput(): Promise<HookInput> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as HookInput;
}
export function block(reason: string): never {
  process.stderr.write(reason + "\n");
  process.exit(2);
}
export function allow(): never {
  process.exit(0);
}
export function projectDir(input: HookInput): string {
  return process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
}
/** Шлях відносно кореня проєкту з "/" як роздільником, або null, якщо файл
поза проєктом. */
export function relPath(input: HookInput, filePath: string): string | null {
  const abs = path.resolve(input.cwd, filePath);
  const rel = path.relative(projectDir(input), abs);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join("/");
}
/** Ім'я агента без префікса плагіна ("devcrew:tester" -> "tester"); "main"
для головної сесії. */
export function agentName(input: HookInput): string {
  return (input.agent_type ?? "main").split(":").pop() ?? "main";
}
