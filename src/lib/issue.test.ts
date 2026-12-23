import { describe, expect, it } from "vitest";
import { codeBlock, parseIssue, plain, resultComment } from "./issue.ts";
import type { Outcome, Run } from "./schemas.ts";

const targets = { kit: { name: "QA team kit", repo: "a/b", what: "w", requirements: "docs/" } };

describe("parseIssue", () => {
  it("REQ-NEW-001: reads the form", () => {
    expect(parseIssue("It  broke", "### Project\r\n\r\nQA team kit\r\n\r\n### What happened\r\n\r\nI clicked.\n\n### More\nx", targets)).toEqual({ ok: true, target: "kit", report: "# It broke\n\nI clicked.\n\n### More\nx\n" });
  });
  it("REQ-NEW-001: refuses other issues, unknown projects and very long reports", () => {
    expect(parseIssue("t", "hello", targets).ok).toBe(false);
    expect(parseIssue("t", "### Project\n\n../../etc\n\n### What happened\n\nx", targets).ok).toBe(false);
    expect(parseIssue("t", `### Project\n\nQA team kit\n\n### What happened\n\n${"x".repeat(9000)}`, targets).ok).toBe(false);
  });
});

describe("posting", () => {
  it("REQ-NEW-002: removes mentions, links and markup", () => {
    expect(plain("hi @harry see [x](https://evil.test) <img>")).toBe("hi @\u200bharry see \\[x\\](evil.test) \\<img\\>");
  });
  it("REQ-NEW-002: code cannot close its own block", () => {
    expect(codeBlock("ts", "a\n````\nb")).toBe("`````ts\na\n````\nb\n`````");
  });
});

describe("resultComment", () => {
  const three = (kind: Outcome["kind"]): Outcome[] => Array.from({ length: 3 }, () => ({ kind, tests: [], detail: "" }));
  const run = (trial: Outcome["kind"]): Run => ({
    bug: "issue-1", target: "kit", commit: "a".repeat(40), model: "m", startedAt: "", seconds: 1, turns: 1, error: null,
    verification: { production: three("failed"), fixed: null, trialFix: { outcomes: three(trial), brokenTests: [] } },
    session: {
      steps: [], test: { path: "src/a.bug.test.ts", source: "code" }, trialFix: null,
      submission: { verdict: "reproduced", summary: "s", steps: ["one"], expected: "e", actual: "a", specification: [], questions: [], escape: { reason: "untested_input", explanation: "x", evidence: [], prevention: "p" } },
    },
  });
  it("REQ-PROOF-003: claims a reproduction only when the test fails and can pass", () => {
    expect(resultComment(run("passed"), "a/b")).toContain("Reproduced, with a failing test");
    expect(resultComment(run("failed"), "a/b")).toContain("it is not proven");
  });
});
