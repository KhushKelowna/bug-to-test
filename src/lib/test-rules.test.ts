import { describe, expect, it } from "vitest";
import { testProblems } from "./test-rules.ts";

const good = 'it("works", () => { expect(add(1, 2)).toBe(3); });';

describe("testProblems", () => {
  it("REQ-RULE-002: accepts a plain test, and it.each", () => {
    expect(testProblems(good)).toEqual([]);
    expect(testProblems('it.each([["a"], ["b"]])("accepts %s", (x) => { expect(f(x)).toBe(true); });')).toEqual([]);
  });

  it.each(["it.skip('a', f); expect(1)", "it.only('a', f); expect(1)", "describe.skip('a', f); it('b', () => expect(1))", "it.fails('a', f); expect(1)", "it.concurrent.only('a', f)"])("REQ-RULE-002: refuses %s", (source) => {
    expect(testProblems(source).join()).toContain("Do not skip");
  });

  it("REQ-RULE-002: refuses snapshots, reading source files and forced failures", () => {
    expect(testProblems(`${good} it("x", () => expect(a).toMatchInlineSnapshot());`)[0]).toContain("snapshots");
    expect(testProblems(`${good} readFileSync("src/a.ts")`)[0]).toContain("files as text");
    expect(testProblems(`${good} expect.unreachable()`)[0]).toContain("force");
  });

  it("REQ-RULE-002: ignores banned words in comments but not after a string that holds slashes", () => {
    expect(testProblems(`// never use it.only here\n/* readFileSync */\n${good}`)).toEqual([]);
    expect(testProblems(`const u = "https://x"; it.only("a", () => expect(u));`)[0]).toContain("Do not skip");
  });

  it("REQ-RULE-002: wants one to three tests that assert something", () => {
    expect(testProblems("expect(1)")[0]).toContain("no test");
    expect(testProblems(good.repeat(4))[0]).toContain("4 tests");
    expect(testProblems('it("a", () => {});')[0]).toContain("asserts nothing");
  });
});
