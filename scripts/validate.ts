/** Checks the bugs, targets and recorded runs without Docker or a model. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { testProblems } from "../src/lib/test-rules.ts";
import { loadBugs, loadRounds, loadTargets, targetOf } from "../src/sandbox/load.ts";
import { ROOT } from "../src/sandbox/prepare.ts";

const targets = await loadTargets();
const bugs = await loadBugs();
const problems: string[] = [];
for (const { id, key, report } of bugs) {
  targetOf(targets, key.target);
  if (!/^# \S/.test(report)) problems.push(`${id}: the report needs a title line`);
  if (key.kind === "control") continue;
  // REQ-BUG-002: the report must not point at the code.
  const file = key.fault.path.split("/").at(-1) ?? "";
  if (report.includes(key.fault.path) || (file !== "page.tsx" && report.includes(file))) problems.push(`${id}: the report names the faulty file`);
  if (key.kind === "bug" && !existsSync(join(ROOT, "reference", `${id}.bug.test.ts`))) problems.push(`${id}: no reference test`);
}
const ids = new Set(bugs.map((b) => b.id));
const rounds = await loadRounds();
for (const { round, runs } of rounds) {
  for (const [id, run] of runs) {
    if (!ids.has(id)) problems.push(`${round}/${id}: no such bug`);
    if (run.session.test && testProblems(run.session.test.source).length > 0) problems.push(`${round}/${id}: the recorded test breaks the rules`);
  }
}
for (const problem of problems) console.error(problem);
console.log(`${bugs.length} reports, ${rounds.length} rounds, ${problems.length} problems.`);
if (problems.length > 0) process.exitCode = 1;
