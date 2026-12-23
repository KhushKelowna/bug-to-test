/**
 * Gives every report to Claude once and records the runs (REQ-LLM-002):
 *   npm run round -- --round round-1 [--only <id,id>]
 * Reports that already have a run in the round are left alone. Uses your Claude plan.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pool } from "../src/lib/pool.ts";
import { scoreRun } from "../src/lib/score.ts";
import { handleReport } from "../src/sandbox/claude.ts";
import { loadBugs, loadTargets, targetOf } from "../src/sandbox/load.ts";
import { prepareBugs } from "../src/sandbox/prepare-bugs.ts";
import { ROOT } from "../src/sandbox/prepare.ts";

const { values } = parseArgs({ options: { round: { type: "string" }, only: { type: "string" } } });
if (!values.round || !/^round-\d+$/.test(values.round)) throw new Error("Name the round, for example --round round-1.");
const dir = join(ROOT, "runs", values.round);
await mkdir(dir, { recursive: true });

const targets = await loadTargets();
const waiting = (await loadBugs(values.only)).filter(({ id }) => !existsSync(join(dir, `${id}.json`)));
let failed = 0;
await pool(await prepareBugs(waiting, targets), 2, async ({ id, key, reportPath, production, fixed }) => {
  try {
    const run = await handleReport({ bug: id, targetName: key.target, target: targetOf(targets, key.target), commit: key.production, reportPath, production, fixed });
    await writeFile(join(dir, `${id}.json`), `${JSON.stringify(run, null, 2)}\n`, { flag: "wx" });
    const scored = scoreRun(key, run);
    console.log(`${scored.good ? "good" : "BAD "} ${id}: ${run.session.submission?.verdict ?? "no answer"}, ${scored.result}${scored.escape ? `, escape reason ${scored.escape}` : ""} (${run.turns} turns, ${run.seconds}s)`);
  } catch (error) {
    failed++;
    console.log(`ERROR ${id}: ${error instanceof Error ? error.message : String(error)}`);
  }
});
if (failed > 0) {
  console.error(`${failed} reports have no run. Run the same command again to fill them in.`);
  process.exitCode = 1;
}
