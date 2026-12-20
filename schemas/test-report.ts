// schemas/test-report.ts
import { z } from "zod";

export const TestReport = z
  .object({
    iteration: z.number().int().min(1).max(2),
    passed: z.boolean(),
    total: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    coverage: z.number().min(0).max(100).nullable(),
    testsAdded: z.array(z.string()),
    acceptanceCovered: z.array(z.object({ criterion: z.string(), test: z.string() })),
    bugs: z.array(z.object({ title: z.string(), details: z.string() })).default([]),
  })
  .refine((r) => r.passed === (r.failed === 0), {
    message: "passed має дорівнювати failed === 0",
    path: ["passed"],
  });

export type TestReport = z.infer<typeof TestReport>;
