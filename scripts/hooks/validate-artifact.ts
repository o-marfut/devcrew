// scripts/hooks/validate-artifact.ts
import fs from "node:fs";
import path from "node:path";
import { allow, block, readInput, relPath } from "./lib.js";
import { validateArtifact } from "./rules.js";
const input = await readInput();
const file = String(input.tool_input?.file_path ?? "");
const rel = relPath(input, file);
if (!rel || !rel.startsWith(".devcrew/runs/") || !rel.endsWith(".json")) allow();
const raw = fs.readFileSync(path.resolve(input.cwd, file), "utf8");
const reason = validateArtifact(rel, raw);
if (reason) block(reason);
allow();
