// scripts/hooks/protect-paths.ts
import { allow, block, readInput } from "./lib.js";
import { checkPaths } from "./rules.js";
const reason = checkPaths(await readInput());
if (reason) block(reason);
allow();
