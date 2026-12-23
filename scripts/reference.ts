/**
 * Proves that every real bug can be caught: each hand-written test in reference/ must fail on the
 * production version and pass on the fixed one (REQ-BUG-005). Also measures whether the project's
 * own tests ran the faulty line (REQ-ESC-004) and saves that to data/coverage.json. No model.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { lineOf, lineRan } from "../src/lib/coverage.ts";
import { pool } from "../src/lib/pool.ts";
import { failsOnProduction, passesOnFixed } from "../src/lib/score.ts";
import { testProblems } from "../src/lib/test-rules.ts";
import { suiteCoverage } from "../src/sandbox/container.ts";
import { loadBugs, loadTargets } from "../src/sandbox/load.ts";
import { prepareBugs } from "../src/sandbox/prepare-bugs.ts";
import { ROOT } from "../src/sandbox/prepare.ts";
import { prove, suiteFailures } from "../src/sandbox/verify.ts";
import { openWorkspace } from "../src/sandbox/workspace.ts";

const { values } = parseArgs({ options: { only: { type: "string" }, save: { type: "boolean", default: false } } });
const bugs = await prepareBugs(await loadBugs(values.only), await loadTargets());
const results = await pool(bugs, 2, async ({ id, key, production, fixed }) => {
  if (key.kind !== "bug") return null;
  const source = await readFile(join(ROOT, "reference", `${id}.bug.test.ts`), "utf8");
  const v = await prove({ test: { path: `src/${id}.bug.test.ts`, source }, production, fixed, trialFix: null });
  const suite = await suiteFailures(production);
  const problems = [...testProblems(source), ...suite.map((name) => `the project's own test fails: ${name}`)];
  const ok = failsOnProduction(v) && passesOnFixed(v) && problems.length === 0;

  const workspace = await openWorkspace(production);
  const coverage = await suiteCoverage(workspace.dir, workspace.modules).finally(() => workspace.remove());
  if (coverage === null) throw new Error(`${id}: no coverage report`);
  const line = lineOf(await readFile(join(production.source, key.fault.path), "utf8"), key.fault.line);
  const ran = lineRan(coverage, key.fault.path, line) || key.fault.also_run_by !== undefined;

  console.log(`${ok ? "ok  " : "FAIL"} ${id}: production ${v.production.map((o) => o.kind).join(", ")}; fixed ${v.fixed?.map((o) => o.kind).join(", ")}; existing tests ran ${key.fault.path}:${line}: ${ran ? "yes" : "no"}`);
  if (!ok) console.log(JSON.stringify([problems, v.production[0], v.fixed?.[0]], null, 1).slice(0, 3000));
  return { id, ok, path: key.fault.path, line, ran };
});
const done = results.filter((r) => r !== null);
const data = `${JSON.stringify(Object.fromEntries(done.map(({ id, path, line, ran }) => [id, { path, line, ran }])), null, 2)}\n`;
const file = join(ROOT, "data", "coverage.json");
if (values.save) {
  await mkdir(join(ROOT, "data"), { recursive: true });
  await writeFile(file, data);
} else if (!values.only && (await readFile(file, "utf8")) !== data) {
  console.error("data/coverage.json is out of date. Run npm run reference -- --save.");
  process.exitCode = 1;
}
if (done.some((r) => !r.ok)) process.exitCode = 1;
