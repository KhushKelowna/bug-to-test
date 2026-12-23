/**
 * Handles one new bug report on the latest version of a project (REQ-NEW-003):
 *   npm run bug -- --target kit --report my-bug.md
 * In GitHub Actions it takes the report from ISSUE_TITLE and ISSUE_BODY. Writes result.md and run.json.
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs, promisify } from "node:util";
import { parseIssue, resultComment } from "../src/lib/issue.ts";
import { handleReport } from "../src/sandbox/claude.ts";
import { loadTargets, targetOf } from "../src/sandbox/load.ts";
import { prepare } from "../src/sandbox/prepare.ts";

const { values } = parseArgs({ options: { target: { type: "string" }, report: { type: "string" }, out: { type: "string", default: ".work/new-bug" } } });
const out = resolve(values.out);
await mkdir(out, { recursive: true });
const targets = await loadTargets();

const { ISSUE_TITLE, ISSUE_BODY } = process.env;
let input: { target: string; report: string } | null = null;
if (values.target && values.report) {
  input = { target: values.target, report: await readFile(values.report, "utf8") };
} else if (ISSUE_TITLE !== undefined && ISSUE_BODY !== undefined) {
  const parsed = parseIssue(ISSUE_TITLE, ISSUE_BODY, targets);
  if (parsed.ok) input = parsed;
  else await writeFile(join(out, "result.md"), `## Not run\n\n${parsed.problem}\n`);
} else {
  throw new Error("Usage: npm run bug -- --target <name> --report <file>");
}

if (input) {
  const target = targetOf(targets, input.target);
  const { stdout } = await promisify(execFile)("git", ["ls-remote", `https://github.com/${target.repo}`, "refs/heads/main"]);
  const commit = stdout.split("\t")[0] ?? "";
  const reportPath = join(out, "report.md");
  await writeFile(reportPath, input.report);
  const run = await handleReport({ bug: "new", targetName: input.target, target, commit, reportPath, production: await prepare(input.target, target, commit), fixed: null });
  await writeFile(join(out, "run.json"), `${JSON.stringify(run, null, 2)}\n`);
  await writeFile(join(out, "result.md"), `${resultComment(run, target.repo)}\n`);
}
// Not printed in Actions, where a line of output can be read as a command to the runner.
if (!process.env["GITHUB_ACTIONS"]) console.log(await readFile(join(out, "result.md"), "utf8"));
