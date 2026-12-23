import { ESCAPE_REASONS } from "./escape.ts";
import type { Run, Targets } from "./schemas.ts";
import { failsOnProduction, passesOnTrialFix } from "./score.ts";

const MAX_REPORT = 8000;

/** REQ-NEW-001: reads the project and the report out of an issue made with the form, or says what is wrong. */
export function parseIssue(title: string, body: string, targets: Targets): { ok: true; target: string; report: string } | { ok: false; problem: string } {
  const text = body.replaceAll("\r\n", "\n");
  const found = /^### Project\n+(.+?)\n+### What happened\n+([\s\S]+)$/.exec(text.trim());
  const project = found?.[1]?.trim();
  const report = found?.[2]?.trim();
  if (!project || !report) return { ok: false, problem: "This issue was not made with the bug report form." };
  const target = Object.entries(targets).find(([, t]) => t.name === project)?.[0];
  if (!target) return { ok: false, problem: "This project is not one of the choices in the form." };
  if (report.length > MAX_REPORT) return { ok: false, problem: `The report is longer than ${MAX_REPORT} characters.` };
  return { ok: true, target, report: `# ${title.replace(/\s+/g, " ").trim()}\n\n${report}\n` };
}

/** Text from a session, safe to post: no mentions, links, images or HTML. */
export function plain(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/[\\`*_[\]<>#|~]/g, "\\$&")
    .replace(/@(?=\w)/g, "@\u200b")
    .replace(/https?:\/\//g, "")
    .trim();
}

/** A code block whose fence is longer than any run of backticks inside it. */
export function codeBlock(language: string, code: string): string {
  const longest = Math.max(2, ...[...code.matchAll(/`+/g)].map((m) => m[0].length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${language}\n${code.trimEnd()}\n${fence}`;
}

/** REQ-NEW-002: the comment for a new report. States only what the checks showed. */
export function resultComment(run: Run, repo: string): string {
  const { submission, test } = run.session;
  const version = `Checked on [${repo} at ${run.commit.slice(0, 7)}](https://github.com/${repo}/tree/${run.commit}) with ${plain(run.model)}.`;
  if (!submission) return `## No answer\n\nClaude stopped before it reached a verdict.\n\n${version}`;
  const quotes = (list: readonly { path: string; quote: string }[]) => list.map((q) => `- ${plain(q.path)}\n\n${codeBlock("", q.quote)}`).join("\n\n");

  if (submission.verdict === "works_as_specified") return `## This is how it is meant to work\n\n${plain(submission.summary)}\n\nThe requirement:\n\n${quotes(submission.specification)}\n\n${version}`;
  if (submission.verdict === "needs_information") return `## More detail is needed\n\n${plain(submission.summary)}\n\n${submission.questions.map((q) => `- ${plain(q)}`).join("\n")}\n\n${version}`;
  if (submission.verdict === "could_not_reproduce" || !test || !submission.escape || !run.verification) return `## Could not reproduce it\n\n${plain(submission.summary)}\n\n${version}`;

  const fails = failsOnProduction(run.verification);
  const trial = passesOnTrialFix(run.verification);
  const headline = fails && trial ? "Reproduced, with a failing test" : "A test was written, but it is not proven";
  const reason = ESCAPE_REASONS[submission.escape.reason];
  return [
    `## ${headline}`,
    plain(submission.summary),
    submission.steps.map((s, i) => `${i + 1}. ${plain(s)}`).join("\n"),
    `**Should happen:** ${plain(submission.expected)}\n**Happens:** ${plain(submission.actual)}`,
    `### The test\n\nSave as ${plain(test.path)}.\n\n${codeBlock("ts", test.source)}`,
    `- ${fails ? "Fails three times out of three on the current version." : "**Does not fail every time on the current version.**"}\n- ${trial ? "Passes with a small trial fix, and the project's own tests still pass." : "**Did not pass with a trial fix, so it may be testing the wrong thing.**"}`,
    `### How it slipped through: ${reason.label.toLowerCase()}`,
    plain(submission.escape.explanation),
    quotes(submission.escape.evidence),
    `**To catch the next one:** ${plain(submission.escape.prevention)}`,
    `${version} There is no known fix to check this test against yet, so a person should read it before using it.`,
  ].join("\n\n");
}
