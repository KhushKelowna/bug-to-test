import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it("guards the default folders when the folder settings were not filled in", () => {
  const input = JSON.stringify({
    tool_name: "Write",
    tool_input: { file_path: `${process.cwd()}/tests/login.spec.ts`, content: "await page.waitForTimeout(1000);" },
  });
  const args = ["scripts/guard-hook.ts", "--tests", "${user_config.tests_dir}", "--pages", "${user_config.pages_dir}"];
  const hook = spawnSync("node_modules/.bin/tsx", args, { input, encoding: "utf8" });
  expect(hook.status).toBe(2);
});
