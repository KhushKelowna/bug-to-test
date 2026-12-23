import { z } from "zod";
import type { Outcome } from "./schemas.ts";

const ReportSchema = z.object({
  testResults: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      message: z.string().default(""),
      assertionResults: z.array(z.object({ fullName: z.string(), status: z.string(), failureMessages: z.array(z.string()).nullish() })),
    }),
  ),
});

// eslint-disable-next-line no-control-regex
const COLOUR = /\u001b\[[0-9;]*m/g;

/** A failure message without colours, stack lines or container paths. */
export function cleanMessage(message: string): string {
  return message
    .replace(COLOUR, "")
    .split("\n")
    .filter((line) => !/^\s+at .*(?:\(|file:|\/|node:)/.test(line))
    .join("\n")
    .replaceAll("/work/", "")
    .trim()
    .slice(0, 1500);
}

const broken = (detail: string): Outcome => ({ kind: "broken", tests: [], detail });

/** REQ-PROOF-001: reads Vitest's JSON report of one test file. */
export function readOutcome(report: unknown): Outcome {
  const parsed = ReportSchema.safeParse(report);
  if (!parsed.success) return broken("Vitest did not write a report.");
  const files = parsed.data.testResults;
  const results = files.flatMap((file) => file.assertionResults);
  if (results.length === 0) return broken(cleanMessage(files.map((f) => f.message).join("\n")) || "No test ran.");

  const tests = results.map((r) => ({ title: r.fullName, passed: r.status === "passed", message: cleanMessage((r.failureMessages ?? []).join("\n")) }));
  if (tests.every((t) => t.passed)) {
    const failedFile = files.find((f) => f.status === "failed");
    return failedFile ? { kind: "broken", tests, detail: cleanMessage(failedFile.message) || "The file failed outside its tests." } : { kind: "passed", tests, detail: "" };
  }
  const other = results.find((r) => r.status !== "passed" && !isAssertion(r.failureMessages ?? []));
  if (other) return { kind: "broken", tests, detail: "A test stopped on an error that is not an assertion. If the crash is the bug, assert that the call does not throw." };
  if (tests.some((t) => t.passed)) return { kind: "mixed", tests, detail: "Some tests passed. Every test must fail because of the bug." };
  return { kind: "failed", tests, detail: "" };
}

function isAssertion(messages: readonly string[]): boolean {
  return messages.length > 0 && messages.every((m) => /^(?:AssertionError|Error: expect\()/.test(m.replace(COLOUR, "").trim()));
}

/** Names of the failed tests in a whole-suite report, or null when there is no report. A file that cannot load counts once. */
export function failedTests(report: unknown, root = "/work/"): string[] | null {
  const parsed = ReportSchema.safeParse(report);
  if (!parsed.success) return null;
  return parsed.data.testResults.flatMap((file) => {
    const name = file.name.replace(root, "");
    const failed = file.assertionResults.filter((r) => r.status === "failed").map((r) => `${name}: ${r.fullName}`);
    return failed.length === 0 && file.status === "failed" ? [`${name}: could not run`] : failed;
  });
}
