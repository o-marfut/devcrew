import { z } from "zod";

export const PlanStep = z.object({
  id: z.string().regex(/^S\d+$/, "id кроку має вигляд S1, S2, ..."),
  title: z.string().min(3),
  files: z.array(z.string()).min(1),
  details: z.string().min(10),
});

export const Plan = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ready"),
    issue: z.string(),
    summary: z.string().min(10),
    acceptance: z.array(z.string().min(5)).min(1),
    steps: z.array(PlanStep).min(1).max(10),
    risks: z.array(z.string()).default([]),
  }),
  z.object({
    status: z.literal("blocked"),
    issue: z.string(),
    questions: z.array(z.string().min(5)).min(1),
  }),
]);

export type Plan = z.infer<typeof Plan>;
