// schemas/dev-report.ts
import { z } from "zod";

export const DevReport = z.object({
  iteration: z.number().int().min(1).max(2),
  stepsDone: z.array(z.string()),
  filesChanged: z.array(z.string()),
  commits: z.array(z.string().regex(/^[0-9a-f]{7,40}$/)).min(1),
  typecheck: z.enum(["pass", "fail"]),
  notes: z.string().default(""),
});

export type DevReport = z.infer<typeof DevReport>;
