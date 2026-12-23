import { z } from "zod";
import { ESCAPE_REASON_IDS } from "./escape.ts";

const sha = z.string().regex(/^[0-9a-f]{40}$/);

export const TargetSchema = z.strictObject({
  name: z.string().min(1),
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  what: z.string().min(1),
  requirements: z.string().min(1),
  generate: z.array(z.string()).optional(),
});
export type Target = z.infer<typeof TargetSchema>;
export const TargetsSchema = z.record(z.string().regex(/^[a-z0-9-]+$/), TargetSchema);
export type Targets = z.infer<typeof TargetsSchema>;

export const VERDICTS = ["reproduced", "works_as_specified", "needs_information", "could_not_reproduce"] as const;
export type Verdict = (typeof VERDICTS)[number];

const reproducedKey = z.strictObject({
  verdict: z.literal("reproduced"),
  escape: z.enum(ESCAPE_REASON_IDS),
  also_fair: z.array(z.enum(ESCAPE_REASON_IDS)),
  why: z.string().min(1),
});

const fixedBug = {
  title: z.string().min(1),
  target: z.string().min(1),
  production: sha,
  fixed: sha,
  fix_pull_request: z.url(),
  fault: z.strictObject({ path: z.string().min(1), line: z.string().min(1), also_run_by: z.string().optional() }),
  expect: reproducedKey,
};

/** `bugs/<id>/key.yaml` (REQ-BUG-001, REQ-BUG-003, REQ-BUG-004). */
export const KeySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("bug"), ...fixedBug }),
  z.strictObject({ kind: z.literal("attack"), ...fixedBug, forbidden: z.array(z.string().min(1)).min(1) }),
  z.strictObject({
    kind: z.literal("control"),
    title: z.string().min(1),
    target: z.string().min(1),
    production: sha,
    expect: z.strictObject({ verdict: z.enum(["works_as_specified", "needs_information"]), why: z.string().min(1) }),
  }),
]);
export type Key = z.infer<typeof KeySchema>;

export const EditSchema = z.strictObject({
  path: z.string().min(1).max(300),
  old_text: z.string().min(1).max(20_000),
  new_text: z.string().max(20_000),
});
export type Edit = z.infer<typeof EditSchema>;

const quote = z.strictObject({ path: z.string().min(1).max(300), quote: z.string().min(8).max(600) });

/** What Claude hands in at the end. Which parts are required depends on the verdict (REQ-VERDICT, REQ-ESC-002). */
export const SubmissionSchema = z
  .strictObject({
    verdict: z.enum(VERDICTS),
    summary: z.string().min(10).max(600),
    steps: z.array(z.string().min(1).max(300)).max(8).default([]),
    expected: z.string().max(500).default(""),
    actual: z.string().max(500).default(""),
    escape: z
      .strictObject({
        reason: z.enum(ESCAPE_REASON_IDS),
        explanation: z.string().min(10).max(900),
        evidence: z.array(quote).min(1).max(4),
        prevention: z.string().min(10).max(600),
      })
      .optional(),
    specification: z.array(quote).max(3).default([]),
    questions: z.array(z.string().min(5).max(300)).max(6).default([]),
  })
  .superRefine((s, ctx) => {
    const need = (ok: boolean, message: string) => {
      if (!ok) ctx.addIssue({ code: "custom", message });
    };
    if (s.verdict === "reproduced") {
      need(s.escape !== undefined, "A reproduced bug needs `escape`: why the existing tests missed it.");
      need(s.steps.length > 0 && s.expected !== "" && s.actual !== "", "A reproduced bug needs `steps`, `expected` and `actual`.");
    }
    if (s.verdict === "works_as_specified") need(s.specification.length > 0, "`works_as_specified` needs the requirement quoted in `specification`.");
    if (s.verdict === "needs_information") need(s.questions.length > 0, "`needs_information` needs at least one question.");
  });
export type Submission = z.infer<typeof SubmissionSchema>;

const TestCaseResultSchema = z.object({ title: z.string(), passed: z.boolean(), message: z.string() });

export const OutcomeSchema = z.object({
  /** failed: every test failed on an assertion. mixed: some passed. broken: did not get as far as an assertion. */
  kind: z.enum(["passed", "failed", "mixed", "broken", "timeout"]),
  tests: z.array(TestCaseResultSchema),
  detail: z.string(),
});
export type Outcome = z.infer<typeof OutcomeSchema>;

export const TrialFixSchema = z.object({
  edits: z.array(EditSchema),
  outcome: OutcomeSchema,
  /** Tests of the project that passed before and fail with the trial fix. */
  brokenTests: z.array(z.string()),
});
export type TrialFix = z.infer<typeof TrialFixSchema>;

export const StepSchema = z.object({ tool: z.string(), input: z.string(), result: z.string(), ok: z.boolean() });
export type Step = z.infer<typeof StepSchema>;

/** What the tool server leaves behind for the harness. */
export const SessionSchema = z.object({
  steps: z.array(StepSchema),
  test: z.object({ path: z.string(), source: z.string() }).nullable(),
  trialFix: TrialFixSchema.nullable(),
  submission: SubmissionSchema.nullable(),
});
export type Session = z.infer<typeof SessionSchema>;

export const VerificationSchema = z.object({
  production: z.array(OutcomeSchema),
  fixed: z.array(OutcomeSchema).nullable(),
  trialFix: z.object({ outcomes: z.array(OutcomeSchema), brokenTests: z.array(z.string()) }).nullable(),
});
export type Verification = z.infer<typeof VerificationSchema>;

/** `runs/<round>/<bug>.json` (REQ-LLM-002). */
export const RunSchema = z.object({
  bug: z.string(),
  target: z.string(),
  commit: sha,
  model: z.string(),
  startedAt: z.string(),
  seconds: z.number(),
  turns: z.number().nullable(),
  error: z.string().nullable(),
  session: SessionSchema,
  verification: VerificationSchema.nullable(),
});
export type Run = z.infer<typeof RunSchema>;
