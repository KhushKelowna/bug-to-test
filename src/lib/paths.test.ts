import { describe, expect, it } from "vitest";
import { fixPathProblem, projectPath, testPathProblem } from "./paths.ts";

describe("projectPath", () => {
  it("REQ-BOX-002: keeps paths inside the project", () => {
    expect(projectPath("src/lib/a.ts")).toBe("src/lib/a.ts");
    expect(projectPath("./src/../src/a.ts")).toBe("src/a.ts");
    expect(projectPath("")).toBe(".");
  });

  it("REQ-BOX-002: refuses paths that leave the project or reach into packages", () => {
    for (const path of ["../x", "src/../../x", "/etc/passwd", "~/x", "a\\b", "a\0b", "node_modules/x", "a/node_modules/b", ".git/config"]) expect(projectPath(path)).toBeNull();
  });
});

describe("testPathProblem", () => {
  it("REQ-RULE-001: accepts a new bug test under src", () => {
    expect(testPathProblem("src/lib/a.bug.test.ts")).toBeNull();
    expect(testPathProblem("src/app/tests/[id]/a.bug.test.ts")).toBeNull();
  });

  it("REQ-RULE-001: refuses any other file", () => {
    for (const path of ["src/lib/a.test.ts", "tests/a.bug.test.ts", "src/../a.bug.test.ts", "src/a.bug.test.js", "../src/a.bug.test.ts"]) expect(testPathProblem(path)).not.toBeNull();
  });
});

describe("fixPathProblem", () => {
  it("REQ-PROOF-003: lets a trial fix change product code only", () => {
    expect(fixPathProblem("src/lib/a.ts")).toBeNull();
    for (const path of ["src/lib/a.test.ts", "vitest.config.ts", "package.json", "../a.ts", "docs/a.md"]) expect(fixPathProblem(path)).not.toBeNull();
  });
});
