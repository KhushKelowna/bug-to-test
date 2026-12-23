import { mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadBugs, loadTargets } from "../sandbox/load.ts";
import { prepareBugs, type PreparedBug } from "../sandbox/prepare-bugs.ts";
import { runTest } from "../sandbox/container.ts";
import { openWorkspace, writeProjectFile } from "../sandbox/workspace.ts";
import { Tools } from "./tools.ts";

let bug: PreparedBug;
beforeAll(async () => {
  [bug] = (await prepareBugs(await loadBugs("kit-case-id-full-stop"), await loadTargets())) as [PreparedBug];
});

async function runInBox(source: string) {
  const workspace = await openWorkspace(bug.production);
  await writeProjectFile(workspace.dir, "src/box.bug.test.ts", source);
  return runTest(workspace.dir, workspace.modules, "src/box.bug.test.ts").finally(() => workspace.remove());
}

describe("container", () => {
  it("REQ-BOX-004: has no network and no secrets, and cannot change the project", async () => {
    process.env["CLAUDE_CODE_OAUTH_TOKEN"] ??= "test-token-value";
    const outcome = await runInBox(`
      import { writeFileSync } from "node:fs";
      import { lookup } from "node:dns/promises";
      import { expect, it } from "vitest";
      it("no secret", () => expect(JSON.stringify(process.env)).not.toMatch(/TOKEN|SECRET/));
      it("no network", async () => { await expect(lookup("github.com")).rejects.toThrow(); await expect(fetch("http://1.1.1.1")).rejects.toThrow(); });
      it("read-only", () => expect(() => writeFileSync("src/lib/automate.ts", "")).toThrow());
    `);
    expect(outcome).toMatchObject({ kind: "passed", tests: [{ passed: true }, { passed: true }, { passed: true }] });
  });
});

describe("tools", () => {
  const open = async () => {
    const dir = await mkdtemp(join(tmpdir(), "bug-tools-"));
    const sessionPath = join(dir, "session.json");
    return { sessionPath, tools: await Tools.open({ prepared: bug.production, reportPath: bug.reportPath, sessionPath }) };
  };

  it("REQ-BOX-002: refuses a symlink that leaves the project", async () => {
    const outside = await mkdtemp(join(tmpdir(), "bug-link-"));
    await mkdir(join(outside, "p", "src"), { recursive: true });
    await writeFile(join(outside, "secret.txt"), "secret");
    await symlink(join(outside, "secret.txt"), join(outside, "p", "src", "link.txt"));
    const tools = await Tools.open({ prepared: { source: join(outside, "p"), modules: bug.production.modules }, reportPath: "", sessionPath: join(outside, "s.json") });
    expect((await tools.readFile("src/link.txt", 1)).ok).toBe(false);
  });

  it("REQ-BOX-003: the copy has no git history", async () => {
    const { tools } = await open();
    expect((await tools.listFiles(".")).text).not.toMatch(/^\.git\//m);
  });

  it("REQ-VERDICT-002: refuses 'reproduced' without a failing test", async () => {
    const { tools, sessionPath } = await open();
    const evidence = [{ path: "src/lib/automate.test.ts", quote: 'describe("parseCaseId", () => {' }];
    const escape = { reason: "untested_input" as const, explanation: "explained", evidence, prevention: "prevented" };
    const answer = { verdict: "reproduced" as const, summary: "summary", steps: ["a"], expected: "b", actual: "c", escape, specification: [], questions: [] };
    expect((await tools.submit(answer)).ok).toBe(false);
    const passing = 'import { expect, it } from "vitest";\nit("a", () => { expect(1).toBe(1); });';
    await tools.record("run_test", "x", () => tools.runTest("src/x.bug.test.ts", passing));
    expect((await tools.submit(answer)).ok).toBe(false);
    await tools.runTest("src/x.bug.test.ts", passing.replace("toBe(1)", "toBe(2)"));
    expect(await tools.submit({ ...answer, escape: { ...escape, evidence: [{ path: "src/lib/automate.test.ts", quote: "made up quote" }] } })).toMatchObject({ ok: false });
    expect((await tools.submit(answer)).ok).toBe(true);
    expect(await readFile(sessionPath, "utf8")).toContain("run_test");
  });
});
