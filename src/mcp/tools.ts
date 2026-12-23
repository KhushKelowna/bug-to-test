/** What Claude can do: look around, run its test, try a fix, hand in an answer (REQ-BOX-001, REQ-BOX-005). */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fixPathProblem, projectPath, testPathProblem } from "../lib/paths.ts";
import { hasQuote } from "../lib/quotes.ts";
import type { Edit, Outcome, Session, Submission } from "../lib/schemas.ts";
import { testProblems } from "../lib/test-rules.ts";
import type { Prepared } from "../sandbox/prepare.ts";
import { runSuite, runTest } from "../sandbox/container.ts";
import { applyEdits, openWorkspace, readProjectFile, writeProjectFile } from "../sandbox/workspace.ts";

export const MAX_TEST_RUNS = 15;
export const MAX_FIX_TRIES = 6;
const MAX_LINES = 400;
const MAX_MATCHES = 60;

export interface Reply {
  ok: boolean;
  text: string;
}
const yes = (text: string): Reply => ({ ok: true, text });
const no = (text: string): Reply => ({ ok: false, text });

/** The parts that need Docker, so tests can replace them. */
export interface Runner {
  runTest: typeof runTest;
  runSuite: typeof runSuite;
}

export interface ToolsInput {
  prepared: Prepared;
  reportPath: string;
  /** Where the session is saved after every call. */
  sessionPath: string;
  runner?: Runner;
}

export function describeOutcome(outcome: Outcome): string {
  const headline = {
    passed: "PASSED. The test does not show the bug.",
    failed: "FAILED ON AN ASSERTION. Check that it fails because of the reported bug and not for another reason.",
    mixed: "MIXED. Some tests passed.",
    broken: "BROKEN. The test did not fail on an assertion.",
    timeout: "TIMED OUT.",
  }[outcome.kind];
  const tests = outcome.tests.map((t) => `- ${t.passed ? "passed" : "failed"}: ${t.title}${t.message ? `\n${t.message}` : ""}`);
  return [headline, outcome.detail, ...tests].filter(Boolean).join("\n");
}

export class Tools {
  readonly session: Session = { steps: [], test: null, trialFix: null, submission: null };
  private testRuns = 0;
  private fixTries = 0;
  private lastOutcome: Outcome | null = null;
  private baseline: string[] | null = null;
  private readonly input: ToolsInput;
  private readonly runner: Runner;
  private readonly dir: string;
  private readonly modules: string;

  private constructor(input: ToolsInput, dir: string) {
    this.input = input;
    this.runner = input.runner ?? { runTest, runSuite };
    this.dir = dir;
    this.modules = input.prepared.modules;
  }

  static async open(input: ToolsInput): Promise<Tools> {
    return new Tools(input, (await openWorkspace(input.prepared)).dir);
  }

  /** Records a call and its short result, then saves the session. */
  async record(tool: string, input: string, call: () => Promise<Reply>): Promise<Reply> {
    const reply = await call().catch((error: unknown) => no(error instanceof Error ? error.message : String(error)));
    const result = reply.text.split("\n")[0] ?? "";
    this.session.steps.push({ tool, input: input.slice(0, 200), result: result.slice(0, 200), ok: reply.ok });
    await writeFile(this.input.sessionPath, JSON.stringify(this.session, null, 2));
    return reply;
  }

  async readReport(): Promise<Reply> {
    return yes(await readFile(this.input.reportPath, "utf8"));
  }

  private async files(under = "."): Promise<string[] | null> {
    const base = projectPath(under);
    if (base === null) return null;
    const entries = await readdir(join(this.dir, base), { recursive: true, withFileTypes: true }).catch(() => null);
    if (!entries) return null;
    return entries
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name).slice(this.dir.length + 1))
      .filter((path) => projectPath(path) !== null)
      .sort();
  }

  async listFiles(folder: string): Promise<Reply> {
    const files = await this.files(folder);
    if (!files) return no(`${folder} is not a folder in this project.`);
    const shown = files.slice(0, 500);
    return yes([`${files.length} files${files.length > shown.length ? `, showing ${shown.length}. List a smaller folder to see the rest` : ""}`, ...shown].join("\n"));
  }

  async search(text: string, folder: string): Promise<Reply> {
    const files = await this.files(folder);
    if (!files) return no(`${folder} is not a folder in this project.`);
    const wanted = text.toLowerCase();
    const matches: string[] = [];
    for (const file of files) {
      if (/package-lock\.json$|\.(?:png|jpg|ico|woff2?|pdf)$/.test(file)) continue;
      const content = await readProjectFile(this.dir, file);
      content?.split("\n").forEach((line, i) => {
        if (line.toLowerCase().includes(wanted)) matches.push(`${file}:${i + 1}: ${line.trim().slice(0, 200)}`);
      });
    }
    return yes([`${matches.length} matches${matches.length > MAX_MATCHES ? `, showing ${MAX_MATCHES}` : ""}`, ...matches.slice(0, MAX_MATCHES)].join("\n"));
  }

  async readFile(path: string, fromLine: number): Promise<Reply> {
    const content = await readProjectFile(this.dir, path);
    if (content === null) return no(`${path} is not a file in this project.`);
    const lines = content.split("\n");
    const shown = lines.slice(fromLine - 1, fromLine - 1 + MAX_LINES);
    const end = fromLine - 1 + shown.length;
    return yes([`${path}, lines ${fromLine} to ${end} of ${lines.length}`, ...shown.map((line, i) => `${fromLine + i}\t${line}`)].join("\n"));
  }

  async runTest(path: string, source: string): Promise<Reply> {
    const problem = testPathProblem(path);
    if (problem) return no(problem);
    const problems = testProblems(source);
    if (problems.length > 0) return no(problems.join(" "));
    const clean = projectPath(path) ?? path;
    if (this.session.test && this.session.test.path !== clean) return no(`Keep using ${this.session.test.path}. Only one test file is handed in.`);
    if (this.testRuns >= MAX_TEST_RUNS) return no(`You have used all ${MAX_TEST_RUNS} test runs. Submit your answer.`);
    this.testRuns++;
    await writeProjectFile(this.dir, clean, source);
    const outcome = await this.runner.runTest(this.dir, this.modules, clean);
    this.session.test = { path: clean, source };
    this.session.trialFix = null;
    this.lastOutcome = outcome;
    return yes(describeOutcome(outcome));
  }

  async tryFix(edits: readonly Edit[]): Promise<Reply> {
    const { test } = this.session;
    if (!test || this.lastOutcome?.kind !== "failed") return no("Run a test that fails on an assertion first.");
    const problem = edits.map((e) => fixPathProblem(e.path)).find((p) => p !== null);
    if (problem) return no(problem);
    if (this.fixTries >= MAX_FIX_TRIES) return no(`You have used all ${MAX_FIX_TRIES} tries. Submit your answer.`);
    this.fixTries++;
    const copy = await openWorkspace(this.input.prepared);
    try {
      this.baseline ??= await this.runner.runSuite(copy.dir, copy.modules);
      const failed = await applyEdits(copy.dir, edits);
      if (failed) return no(failed);
      await writeProjectFile(copy.dir, test.path, test.source);
      const outcome = await this.runner.runTest(copy.dir, copy.modules, test.path);
      const known = new Set(this.baseline);
      const brokenTests = (await this.runner.runSuite(copy.dir, copy.modules)).filter((name) => !known.has(name));
      this.session.trialFix = { edits: [...edits], outcome, brokenTests };
      const suite = brokenTests.length === 0 ? "The project's own tests still pass." : `The trial fix breaks ${brokenTests.length} of the project's own tests:\n${brokenTests.slice(0, 10).join("\n")}`;
      const headline = outcome.kind === "passed" ? "PASSED with the trial fix." : `NOT PASSING with the trial fix.\n${describeOutcome(outcome)}`;
      return yes(`${headline}\n${suite}`);
    } finally {
      await copy.remove();
    }
  }

  async submit(submission: Submission): Promise<Reply> {
    if (this.session.submission) return no("You have already submitted.");
    if (submission.verdict === "reproduced" && this.lastOutcome?.kind !== "failed") {
      return no("The last test run did not fail on an assertion, so the bug is not reproduced. Fix the test and run it, or submit another verdict.");
    }
    for (const { path, quote } of [...(submission.escape?.evidence ?? []), ...submission.specification]) {
      if (path.endsWith(".bug.test.ts")) return no("Quote the project's existing tests or requirements, not your new test.");
      const content = await readProjectFile(this.dir, path);
      if (content === null) return no(`${path} is not a file in this project.`);
      if (!hasQuote(content, quote)) return no(`This text is not in ${path} word for word: "${quote}". Copy it from the file, without line numbers.`);
    }
    this.session.submission = submission;
    return yes("Submitted. You are done: reply with one short sentence and stop.");
  }
}
