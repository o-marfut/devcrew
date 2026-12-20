// scripts/hooks/tests-only.ts
import { allow, block, readInput } from "./lib.js";
import { checkTestsOnly } from "./rules.js";
const reason = checkTestsOnly(await readInput());
if (reason) block(reason);
allow();
