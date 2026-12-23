/** Repeats every recorded check with no model, and fails if any outcome changed (REQ-PROOF-005). */
import { parseArgs } from "node:util";
import { pool } from "../src/lib/pool.ts";
import type { Verification } from "../src/lib/schemas.ts";
import { loadBugs, loadRounds, loadTargets } from "../src/sandbox/load.ts";
import { prepareBugs } from "../src/sandbox/prepare-bugs.ts";
import { prove } from "../src/sandbox/verify.ts";

const { values } = parseArgs({ options: { round: { type: "string" }, only: { type: "string" } } });
const bugs = await loadBugs(values.only);
const rounds = (await loadRounds()).filter((r) => !values.round || r.round === values.round);
const work = rounds.flatMap(({ round, runs }) => bugs.flatMap((bug) => (runs.has(bug.id) ? [{ round, bug, run: runs.get(bug.id) }] : [])));
for (const { round, bug, run } of work) if (run && run.commit !== bug.key.production) throw new Error(`${round}/${bug.id} was recorded on another commit.`);
const checks = work.flatMap(({ round, bug, run }) => (run?.verification && run.session.test ? [{ round, bug, session: run.session, test: run.session.test, recorded: run.verification }] : []));

const ready = new Map((await prepareBugs([...new Set(checks.map((c) => c.bug))], await loadTargets())).map((b) => [b.id, b]));
const short = (v: Verification) =>
  `production ${v.production.map((o) => o.kind).join("/")}, real fix ${v.fixed?.map((o) => o.kind).join("/") ?? "none"}, trial fix ${v.trialFix ? `${v.trialFix.outcomes.map((o) => o.kind).join("/")} breaking ${v.trialFix.brokenTests.length}` : "none"}`;

const same = await pool(checks, 2, async ({ round, bug, session, test, recorded }) => {
  const prepared = ready.get(bug.id);
  if (!prepared) throw new Error(`${bug.id} is not prepared`);
  const now = short(await prove({ test, production: prepared.production, fixed: prepared.fixed, trialFix: session.trialFix }));
  const ok = now === short(recorded);
  console.log(`${ok ? "same   " : "CHANGED"} ${round}/${bug.id}: ${now}${ok ? "" : ` (recorded: ${short(recorded)})`}`);
  return ok;
});
console.log(`${same.filter(Boolean).length} of ${same.length} recorded checks gave the same outcome.`);
if (same.includes(false)) process.exitCode = 1;
