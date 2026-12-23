/**
 * Downloads one commit of a target and installs its packages, before any model runs. Sources land in
 * .work/src/<target>-<sha>, packages in .work/modules/<target>-<lock hash> so commits share them.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { z } from "zod";
import type { Target } from "../lib/schemas.ts";

const exec = promisify(execFile);
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const WORK = process.env["BUG_WORK_DIR"] ?? join(ROOT, ".work");

export interface Prepared {
  /** The project's files at the commit, with no .git and no packages. */
  source: string;
  modules: string;
}

const cleanEnv = () => ({ ...process.env, CLAUDE_CODE_OAUTH_TOKEN: undefined, npm_config_update_notifier: "false" });

export async function prepare(name: string, target: Target, commit: string): Promise<Prepared> {
  const source = join(WORK, "src", `${name}-${commit.slice(0, 10)}`);
  if (!existsSync(source)) {
    const temp = `${source}.partial`;
    await rm(temp, { recursive: true, force: true });
    await mkdir(temp, { recursive: true });
    const git = (...args: string[]) => exec("git", args, { cwd: temp, env: cleanEnv() });
    await git("init", "-q");
    await git("fetch", "-q", "--depth", "1", `https://github.com/${target.repo}`, commit);
    await git("checkout", "-q", "FETCH_HEAD");
    await rm(join(temp, ".git"), { recursive: true });
    await rename(temp, source);
  }

  const lock = await readFile(join(source, "package-lock.json"), "utf8");
  const modulesRoot = join(WORK, "modules", `${name}-${createHash("sha256").update(lock).digest("hex").slice(0, 10)}`);
  const modules = join(modulesRoot, "node_modules");
  if (!existsSync(join(modulesRoot, "ready"))) {
    await rm(modulesRoot, { recursive: true, force: true });
    await mkdir(modulesRoot, { recursive: true });
    for (const file of ["package.json", "package-lock.json"]) await cp(join(source, file), join(modulesRoot, file));
    const npm = (...args: string[]) => exec("npm", [...args, "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: modulesRoot, env: cleanEnv(), maxBuffer: 1e8 });
    await npm("ci");
    const { version } = z.object({ version: z.string() }).parse(JSON.parse(await readFile(join(modules, "vitest", "package.json"), "utf8")));
    await npm("install", "--no-save", `@vitest/coverage-v8@${version}`);
    // Mount points for the caches Vitest writes: the packages are mounted read-only.
    for (const dir of [".vite", ".vite-temp", ".cache"]) await mkdir(join(modules, dir), { recursive: true });
    await writeFile(join(modulesRoot, "ready"), "");
  }

  if (target.generate && !existsSync(join(source, ".generated"))) {
    const [command = "", ...args] = target.generate;
    const link = join(source, "node_modules");
    await symlink(modules, link);
    try {
      await exec(join(source, command), args, { cwd: source, env: cleanEnv() });
    } finally {
      await rm(link);
    }
    await writeFile(join(source, ".generated"), "");
  }
  return { source, modules };
}
