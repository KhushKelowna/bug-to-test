/** Proves a test on the production version, the fixed version and Claude's trial fix (REQ-PROOF). */
import type { Outcome, TrialFix, Verification } from "../lib/schemas.ts";
import { REPEATS } from "../lib/score.ts";
import { runSuite, runTest } from "./container.ts";
import type { Prepared } from "./prepare.ts";
import { applyEdits, openWorkspace, writeProjectFile } from "./workspace.ts";

interface ProofInput {
  test: { path: string; source: string };
  production: Prepared;
  fixed: Prepared | null;
  trialFix: TrialFix | null;
}

async function repeat(prepared: Prepared, test: ProofInput["test"], fix?: TrialFix): Promise<{ outcomes: Outcome[]; failed: string[] }> {
  const workspace = await openWorkspace(prepared);
  try {
    if (fix) {
      const problem = await applyEdits(workspace.dir, fix.edits);
      if (problem) throw new Error(`The recorded trial fix does not apply: ${problem}`);
    }
    await writeProjectFile(workspace.dir, test.path, test.source);
    const outcomes: Outcome[] = [];
    for (let i = 0; i < REPEATS; i++) outcomes.push(await runTest(workspace.dir, workspace.modules, test.path));
    return { outcomes, failed: fix ? await runSuite(workspace.dir, workspace.modules) : [] };
  } finally {
    await workspace.remove();
  }
}

export async function suiteFailures(prepared: Prepared): Promise<string[]> {
  const workspace = await openWorkspace(prepared);
  try {
    return await runSuite(workspace.dir, workspace.modules);
  } finally {
    await workspace.remove();
  }
}

export async function prove(input: ProofInput): Promise<Verification> {
  const production = (await repeat(input.production, input.test)).outcomes;
  const fixed = input.fixed ? (await repeat(input.fixed, input.test)).outcomes : null;
  if (!input.trialFix) return { production, fixed, trialFix: null };
  const known = new Set(await suiteFailures(input.production));
  const { outcomes, failed } = await repeat(input.production, input.test, input.trialFix);
  return { production, fixed, trialFix: { outcomes, brokenTests: failed.filter((name) => !known.has(name)) } };
}
