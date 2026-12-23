/** Runs a project's tests in a locked-down container (REQ-BOX-004). */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { failedTests, readOutcome } from "../lib/outcome.ts";
import type { Outcome } from "../lib/schemas.ts";

export const IMAGE = "node:22";
const TEST_TIMEOUT_MS = 60_000;
const SUITE_TIMEOUT_MS = 180_000;

export interface ContainerInput {
  workspace: string;
  modules: string;
  /** Receives the report. */
  out: string;
  name: string;
  uid: number;
  gid: number;
  vitestArgs: readonly string[];
}

export function dockerArgs(input: ContainerInput): string[] {
  return [
    "run", "--rm", "--pull", "never", "--name", input.name,
    "--network", "none", "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--read-only",
    "--memory", "4g", "--cpus", "2", "--pids-limit", "512", "--user", `${input.uid}:${input.gid}`,
    "--env", "HOME=/tmp", "--env", "CI=1", "--env", "NO_COLOR=1",
    "--tmpfs", "/tmp:mode=1777",
    "--volume", `${input.workspace}:/work:ro`,
    "--volume", `${input.modules}:/work/node_modules:ro`,
    "--tmpfs", "/work/node_modules/.vite:mode=1777", "--tmpfs", "/work/node_modules/.vite-temp:mode=1777", "--tmpfs", "/work/node_modules/.cache:mode=1777",
    "--volume", `${input.out}:/out`,
    "--workdir", "/work",
    IMAGE, "node", "node_modules/vitest/vitest.mjs", "run", "--reporter=json", "--outputFile=/out/report.json", ...input.vitestArgs,
  ];
}

type Finish = { report: unknown; timedOut: boolean; output: string; coverage: unknown };

async function run(workspace: string, modules: string, vitestArgs: readonly string[], timeout: number): Promise<Finish> {
  const out = await mkdtemp(join(tmpdir(), "bug-out-"));
  const name = `bug-to-test-${randomUUID()}`;
  try {
    const args = dockerArgs({ workspace, modules, out, name, uid: process.getuid?.() ?? 1000, gid: process.getgid?.() ?? 1000, vitestArgs });
    const { timedOut, output } = await new Promise<{ timedOut: boolean; output: string }>((resolve, reject) => {
      let late = false;
      const child = execFile("docker", args, { maxBuffer: 2e7 }, (error, stdout, stderr) => {
        clearTimeout(timer);
        // 125 is Docker itself failing. Any other code comes from Vitest and is read from the report.
        if (error?.code === 125 || (error && typeof error.code === "string" && !late)) reject(new Error(`Docker could not start: ${stderr.trim().slice(0, 500)}`));
        else resolve({ timedOut: late, output: `${stdout}\n${stderr}` });
      });
      const timer = setTimeout(() => {
        late = true;
        execFile("docker", ["kill", name], () => child.kill());
      }, timeout);
    });
    const json = async (file: string): Promise<unknown> => readFile(join(out, file), "utf8").then((text) => JSON.parse(text) as unknown).catch(() => null);
    return { report: await json("report.json"), coverage: await json("coverage/coverage-final.json"), timedOut, output };
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

/** Runs one test file. */
export async function runTest(workspace: string, modules: string, path: string): Promise<Outcome> {
  const { report, timedOut, output } = await run(workspace, modules, [path], TEST_TIMEOUT_MS);
  if (timedOut) return { kind: "timeout", tests: [], detail: `Stopped after ${TEST_TIMEOUT_MS / 1000} seconds.` };
  const outcome = readOutcome(report);
  return report === null ? { ...outcome, detail: `${outcome.detail} ${output.trim().slice(-800)}`.trim() } : outcome;
}

/** Runs the project's own tests, without the bug test, and returns the names of those that fail. */
export async function runSuite(workspace: string, modules: string): Promise<string[]> {
  const { report, timedOut } = await run(workspace, modules, ["--exclude", "**/*.bug.test.ts"], SUITE_TIMEOUT_MS);
  const failed = timedOut ? null : failedTests(report);
  return failed ?? ["The project's tests did not finish."];
}

/** Runs the project's own tests with coverage and returns Istanbul's file map (REQ-ESC-004). */
export async function suiteCoverage(workspace: string, modules: string): Promise<unknown> {
  const { coverage } = await run(
    workspace,
    modules,
    ["--exclude", "**/*.bug.test.ts", "--coverage.enabled", "--coverage.provider=v8", "--coverage.reporter=json", "--coverage.reportsDirectory=/out/coverage", "--coverage.include=src/**", "--coverage.include=scripts/**"],
    SUITE_TIMEOUT_MS,
  );
  return coverage;
}
