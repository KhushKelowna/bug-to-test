/** One Claude session on one report, through the Claude Code CLI (REQ-LLM-001). */
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claudeArgs, SERVER, systemPrompt, TASK } from "../lib/prompt.ts";
import { RunSchema, SessionSchema, type Run, type Session, type Target } from "../lib/schemas.ts";
import { holdsSecret } from "../lib/secrets.ts";
import { readStream } from "../lib/stream.ts";
import { ROOT, type Prepared } from "./prepare.ts";
import { prove } from "./verify.ts";

export const MODEL = process.env["BUG_MODEL"] ?? "claude-sonnet-5-6";
const SESSION_TIMEOUT_MS = 20 * 60_000;

function runCli(args: string[], cwd: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env["CLAUDE_BIN"] ?? "claude", args, { cwd, env: { ...process.env, MCP_TOOL_TIMEOUT: "600000" }, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), SESSION_TIMEOUT_MS);
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", () => {
      clearTimeout(timer);
      resolve({ stdout, stderr });
    });
    child.stdin.end(TASK);
  });
}

export interface HandleInput {
  bug: string;
  targetName: string;
  target: Target;
  commit: string;
  reportPath: string;
  production: Prepared;
  fixed: Prepared | null;
}

/** Runs the session, then proves whatever test it handed in. Throws when Claude never really ran. */
export async function handleReport(input: HandleInput): Promise<Run> {
  const started = Date.now();
  const cwd = await mkdtemp(join(tmpdir(), "bug-session-"));
  try {
    const sessionPath = join(cwd, "session.json");
    const settingsPath = join(cwd, "settings.json");
    const mcpConfigPath = join(cwd, "mcp.json");
    await writeFile(settingsPath, JSON.stringify({ ...input.production, reportPath: input.reportPath, sessionPath }));
    const server = { command: join(ROOT, "node_modules", ".bin", "tsx"), args: [join(ROOT, "src", "mcp", "server.ts")], env: { BUG_SESSION: settingsPath } };
    await writeFile(mcpConfigPath, JSON.stringify({ mcpServers: { [SERVER]: server } }));

    const { stdout, stderr } = await runCli(claudeArgs({ model: MODEL, systemPrompt: systemPrompt(input.target), mcpConfigPath }), cwd);
    const stream = readStream(stdout);
    if (!stream.ok) throw new Error(`${stream.problem} ${stderr.trim().slice(0, 300)}`.trim());

    const saved = await readFile(sessionPath, "utf8").catch(() => null);
    const empty: Session = { steps: [], test: null, trialFix: null, submission: null };
    const session = saved === null ? empty : SessionSchema.parse(JSON.parse(saved));
    const { test, trialFix } = session;
    const verification =
      session.submission?.verdict === "reproduced" && test ? await prove({ test, production: input.production, fixed: input.fixed, trialFix }) : null;

    const run = RunSchema.parse({
      bug: input.bug,
      target: input.targetName,
      commit: input.commit,
      model: stream.model,
      startedAt: new Date(started).toISOString(),
      seconds: Math.round((Date.now() - started) / 1000),
      turns: stream.turns,
      error: session.submission ? null : "Claude stopped without submitting an answer.",
      session,
      verification,
    });
    if (holdsSecret(JSON.stringify(run), process.env["CLAUDE_CODE_OAUTH_TOKEN"])) throw new Error("The run contains the Claude token, so it was not saved.");
    return run;
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
