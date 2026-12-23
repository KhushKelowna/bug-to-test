import { posix } from "node:path";

/**
 * REQ-BOX-002: a path inside the project as a clean relative path, or null when it leaves the
 * project or reaches into node_modules. Symlinks are checked where the file is opened.
 */
export function projectPath(input: string): string | null {
  if (input.includes("\0") || input.includes("\\") || input.startsWith("/") || input.startsWith("~")) return null;
  const path = posix.normalize(input.trim() === "" ? "." : input.trim()).replace(/\/$/, "");
  if (path === ".." || path.startsWith("../")) return null;
  if (path.split("/").some((part) => part === "node_modules" || part === ".git")) return null;
  return path;
}

const BUG_TEST = /^src\/(?:[\w.[\]()-]+\/)*[\w.-]+\.bug\.test\.ts$/;

/** REQ-RULE-001: why a test cannot be saved at this path, or null when it can. */
export function testPathProblem(input: string): string | null {
  const path = projectPath(input);
  if (path === null || !BUG_TEST.test(path)) return "Save the test under src/ with a name ending in .bug.test.ts, for example src/lib/basket.bug.test.ts.";
  return null;
}

/** Whether a trial fix may change this file: product code only, never tests, settings or dependencies. */
export function fixPathProblem(input: string): string | null {
  const path = projectPath(input);
  if (path === null) return `${input} is outside the project.`;
  if (/\.test\.tsx?$/.test(path)) return `${path} is a test. A trial fix may change only the product's code.`;
  if (!/\.(?:ts|tsx|js|mjs|css|sh)$/.test(path) || /(?:^|\/)[\w.-]*config\.\w+$/.test(path)) return `${path} is not product code. A trial fix may change only the product's code.`;
  return null;
}
