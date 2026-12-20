// scripts/hooks/guard-bash.ts
import { allow, block, readInput } from "./lib.js";
import { checkBash } from "./rules.js";
const reason = checkBash(await readInput());
if (reason) block(reason);
allow();
