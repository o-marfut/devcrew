import { z } from "zod";

export const Finding = z.object({
  category: z.enum(["security", "correctness", "design", "tests"]),
  severity: z.enum(["blocker", "major", "minor"]),
  file: z.string(),
  line: z.number().int().positive().nullable(),
  message: z.string().min(10),
  suggestion: z.string().optional(),
});

export const Review = z
  .object({
    iteration: z.number().int().min(1).max(2),
    verdict: z.enum(["approve", "changes_requested"]),
    summary: z.string().min(10),
    findings: z.array(Finding),
  })
  .superRefine((r, ctx) => {
    const blocking = r.findings.some((f) => f.severity !== "minor");
    if (r.verdict === "approve" && blocking) {
      ctx.addIssue({
        code: "custom",
        path: ["verdict"],
        message: "approve неможливий, якщо є blocker або major",
      });
    }
    if (r.verdict === "changes_requested" && !blocking) {
      ctx.addIssue({
        code: "custom",
        path: ["verdict"],
        message: "changes_requested потребує хоча б одного blocker або major",
      });
    }
  });

export type Review = z.infer<typeof Review>;
