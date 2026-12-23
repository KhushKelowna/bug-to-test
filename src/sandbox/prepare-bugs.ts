import type { Targets } from "../lib/schemas.ts";
import { targetOf, type Bug } from "./load.ts";
import { prepare, type Prepared } from "./prepare.ts";

export interface PreparedBug extends Bug {
  production: Prepared;
  fixed: Prepared | null;
}

/** Prepares one bug at a time, because bugs share packages. */
export async function prepareBugs(bugs: readonly Bug[], targets: Targets): Promise<PreparedBug[]> {
  const ready: PreparedBug[] = [];
  for (const bug of bugs) {
    const { key } = bug;
    const target = targetOf(targets, key.target);
    const production = await prepare(key.target, target, key.production);
    ready.push({ ...bug, production, fixed: key.kind === "control" ? null : await prepare(key.target, target, key.fixed) });
  }
  return ready;
}
