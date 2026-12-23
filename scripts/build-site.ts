/** Builds dist/ from the newest complete round: npm run build */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { scoreRun, totals } from "../src/lib/score.ts";
import { pageHtml, type SiteCase } from "../src/lib/site.ts";
import { loadBugs, loadNotes, loadRounds, loadTargets } from "../src/sandbox/load.ts";
import { ROOT } from "../src/sandbox/prepare.ts";

const bugs = await loadBugs();
const coverage = z.record(z.string(), z.object({ ran: z.boolean() })).parse(JSON.parse(await readFile(join(ROOT, "data", "coverage.json"), "utf8")));
const notes = await loadNotes();
const complete = (await loadRounds()).filter(({ runs }) => bugs.every((b) => runs.has(b.id)));
const rounds = complete.map(({ round, runs }) => ({
  round,
  cases: bugs.flatMap((b): SiteCase[] => {
    const run = runs.get(b.id);
    return run ? [{ id: b.id, key: b.key, report: b.report, run, lineRan: coverage[b.id]?.ran ?? null, note: notes[round]?.[b.id] }] : [];
  }),
}));
const latest = rounds.at(-1);
if (!latest) throw new Error("There is no complete round to show.");
const earlierRounds = rounds.slice(0, -1).map(({ round, cases }) => ({ round, ...totals(cases.map((c) => ({ key: c.key, scored: scoreRun(c.key, c.run) }))) }));

const out = join(ROOT, "dist");
await rm(out, { recursive: true, force: true });
await mkdir(out);
await cp(join(ROOT, "site"), out, { recursive: true });
await writeFile(join(out, "index.html"), pageHtml({ ...latest, targets: await loadTargets(), earlierRounds }));
console.log(`Built dist/ from ${latest.round}.`);
