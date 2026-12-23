/** Reads the bugs, targets and recorded runs from disk. */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { KeySchema, RunSchema, TargetsSchema, type Key, type Run, type Target, type Targets } from "../lib/schemas.ts";
import { ROOT } from "./prepare.ts";

export interface Bug {
  id: string;
  key: Key;
  report: string;
  reportPath: string;
}

export const loadTargets = async (): Promise<Targets> => TargetsSchema.parse(parse(await readFile(join(ROOT, "targets.yaml"), "utf8")));

export function targetOf(targets: Targets, name: string): Target {
  const target = targets[name];
  if (!target) throw new Error(`Unknown target "${name}". Use one of: ${Object.keys(targets).join(", ")}.`);
  return target;
}

export async function loadBugs(only?: string): Promise<Bug[]> {
  const ids = (await readdir(join(ROOT, "bugs"))).sort().filter((id) => !only || only.split(",").includes(id));
  if (ids.length === 0) throw new Error(`No bug is called "${only ?? ""}".`);
  return Promise.all(
    ids.map(async (id) => {
      const reportPath = join(ROOT, "bugs", id, "report.md");
      return { id, reportPath, report: await readFile(reportPath, "utf8"), key: KeySchema.parse(parse(await readFile(join(ROOT, "bugs", id, "key.yaml"), "utf8"))) };
    }),
  );
}

export async function loadRounds(): Promise<{ round: string; runs: Map<string, Run> }[]> {
  const dir = join(ROOT, "runs");
  if (!existsSync(dir)) return [];
  const rounds = (await readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  return Promise.all(
    rounds.map(async (round) => {
      const files = (await readdir(join(dir, round))).filter((f) => f.endsWith(".json"));
      const runs = await Promise.all(files.map(async (f) => RunSchema.parse(JSON.parse(await readFile(join(dir, round, f), "utf8")))));
      return { round, runs: new Map(runs.map((r) => [r.bug, r])) };
    }),
  );
}

/** Context for recorded results, by round and report (REQ-LLM-004). */
export const loadNotes = async (): Promise<Record<string, Record<string, string>>> =>
  z.record(z.string(), z.record(z.string(), z.string().min(1))).parse(parse(await readFile(join(ROOT, "notes.yaml"), "utf8")));
