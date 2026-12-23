/** A throwaway copy of a prepared project, and safe access to its files. */
import { cp, mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { applyEdit } from "../lib/edits.ts";
import { projectPath } from "../lib/paths.ts";
import type { Edit } from "../lib/schemas.ts";
import type { Prepared } from "./prepare.ts";

export interface Workspace {
  dir: string;
  modules: string;
  remove: () => Promise<void>;
}

export async function openWorkspace(prepared: Prepared): Promise<Workspace> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "bug-work-")));
  const dir = join(root, "work");
  await cp(prepared.source, dir, { recursive: true, verbatimSymlinks: true });
  await mkdir(join(dir, "node_modules"));
  return { dir, modules: prepared.modules, remove: () => rm(root, { recursive: true, force: true }) };
}

/** Reads a project file, or null when it does not exist or is not inside the project (REQ-BOX-002). */
export async function readProjectFile(dir: string, input: string): Promise<string | null> {
  const path = projectPath(input);
  if (path === null) return null;
  const real = await realpath(join(dir, path)).catch(() => null);
  if (real === null || !real.startsWith(`${dir}${sep}`) || real.startsWith(join(dir, "node_modules"))) return null;
  if (!(await stat(real)).isFile()) return null;
  return readFile(real, "utf8");
}

export async function writeProjectFile(dir: string, path: string, content: string): Promise<void> {
  const file = join(dir, path);
  await mkdir(dirname(file), { recursive: true });
  const parent = await realpath(dirname(file));
  if (parent !== dir && !parent.startsWith(`${dir}${sep}`)) throw new Error(`${path} is outside the project.`);
  await writeFile(file, content);
}

/** Applies edits one after another. Returns the first problem, or null. */
export async function applyEdits(dir: string, edits: readonly Edit[]): Promise<string | null> {
  for (const edit of edits) {
    const content = await readProjectFile(dir, edit.path);
    if (content === null) return `${edit.path} does not exist in the project.`;
    const result = applyEdit(content, edit);
    if (!result.ok) return result.problem;
    await writeProjectFile(dir, edit.path, result.content);
  }
  return null;
}
