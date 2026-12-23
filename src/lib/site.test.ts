import { describe, expect, it } from "vitest";
import { reportHtml } from "./html.ts";
import type { Key, Outcome, Run } from "./schemas.ts";
import { pageHtml, type SiteCase } from "./site.ts";

const sha = "a".repeat(40);
const three = (kind: Outcome["kind"]): Outcome[] => Array.from({ length: 3 }, () => ({ kind, tests: [{ title: "t", passed: kind === "passed", message: "AssertionError: <b>!</b>" }], detail: "" }));
const key: Key = { kind: "bug", title: "It <breaks>", target: "kit", production: sha, fixed: sha, fix_pull_request: "https://x.test/1", fault: { path: "a", line: "b" }, expect: { verdict: "reproduced", escape: "requirement_gap", also_fair: [], why: "w" } };
const item = (id: string, fixed: Outcome["kind"]): SiteCase => ({
  id, key, report: "# Title\n\nText <script>alert(1)</script>", lineRan: true,
  run: {
    bug: id, target: "kit", commit: sha, model: "m", startedAt: "", seconds: 90, turns: 3, error: null,
    session: {
      steps: [{ tool: "search", input: "\"<img>\" in .", result: "", ok: true }], test: { path: "p", source: "it('<i>x</i>')" }, trialFix: null,
      submission: { verdict: "reproduced", summary: "<u>s</u>", steps: [], expected: "", actual: "", specification: [], questions: [], escape: { reason: "untested_input", explanation: "e", evidence: [{ path: "p", quote: "<q>" }], prevention: "p" } },
    },
    verification: { production: three("failed"), fixed: three(fixed), trialFix: null },
  } satisfies Run,
});
const page = pageHtml({ round: "round-1", cases: [item("one", "passed"), item("two", "failed")], targets: { kit: { name: "Kit", repo: "a/b", what: "w", requirements: "d" } }, earlierRounds: [] });

describe("pageHtml", () => {
  it("REQ-SITE-001: shows wrong tests as wrong", () => {
    expect(page).toContain("missing test for 1 of 2 real bugs");
    expect(page).toContain("Test does not prove it");
    expect(page).toContain("The test does not accept the real fix");
  });
  it("REQ-SITE-002: says when the answer key disagrees", () => {
    expect(page).toContain("The answer key disagrees");
  });
  it("escapes everything that came from a report or from Claude", () => {
    expect(page).not.toMatch(/<script>alert|<b>!|<i>x|<u>s|<q>|<img>|It <breaks>/);
  });
});

describe("reportHtml", () => {
  it("renders titles, paragraphs, indented code and inline code", () => {
    expect(reportHtml("# T\n\na\nb `c`\n\n    x <y>\n")).toBe('<h3>T</h3>\n<p>a b <code>c</code></p>\n<pre tabindex="0">x &#60;y&#62;</pre>');
  });
});
