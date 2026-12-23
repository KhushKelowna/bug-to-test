import { describe, expect, it } from "vitest";
import { cleanMessage, failedTests, readOutcome } from "./outcome.ts";

const report = (assertionResults: { fullName: string; status: string; failureMessages?: string[] }[], file = {}) => ({
  testResults: [{ name: "/work/src/a.bug.test.ts", status: "failed", message: "", assertionResults, ...file }],
});
const assertion = { fullName: "t", status: "failed", failureMessages: ["AssertionError: expected 1 to be 2\n    at /work/src/a.ts:1:2"] };

describe("readOutcome", () => {
  it("REQ-PROOF-001: a failed assertion is a failure, without stack lines", () => {
    expect(readOutcome(report([assertion]))).toEqual({ kind: "failed", tests: [{ title: "t", passed: false, message: "AssertionError: expected 1 to be 2" }], detail: "" });
  });

  it("REQ-PROOF-001: any other error is broken", () => {
    expect(readOutcome(report([{ ...assertion, failureMessages: ["TypeError: x is not a function"] }])).kind).toBe("broken");
    expect(readOutcome(report([assertion, { ...assertion, failureMessages: ["TypeError: x"] }])).kind).toBe("broken");
  });

  it("REQ-PROOF-001: a file that cannot load is broken", () => {
    const outcome = readOutcome(report([], { message: "Error: Cannot find module './gone'" }));
    expect(outcome).toMatchObject({ kind: "broken", detail: "Error: Cannot find module './gone'" });
    expect(readOutcome(null).kind).toBe("broken");
  });

  it("REQ-PROOF-001: a file where only some tests fail is mixed", () => {
    expect(readOutcome(report([assertion, { fullName: "u", status: "passed" }])).kind).toBe("mixed");
  });

  it("REQ-PROOF-002: passes only when the file has no error outside its tests", () => {
    const passed = [{ fullName: "t", status: "passed" }];
    expect(readOutcome(report(passed, { status: "passed" })).kind).toBe("passed");
    expect(readOutcome(report(passed)).kind).toBe("broken");
  });

  it("REQ-PROOF-002: a skipped test is not a pass", () => {
    expect(readOutcome(report([{ fullName: "t", status: "skipped" }])).kind).not.toBe("passed");
  });
});

describe("failedTests", () => {
  it("REQ-PROOF-003: names failed tests and files that cannot run", () => {
    expect(failedTests(report([assertion]))).toEqual(["src/a.bug.test.ts: t"]);
    expect(failedTests(report([]))).toEqual(["src/a.bug.test.ts: could not run"]);
    expect(failedTests({})).toBeNull();
  });
});

describe("cleanMessage", () => {
  it("drops colours and container paths", () => {
    expect(cleanMessage("\u001b[31mbad\u001b[39m /work/src/a.ts")).toBe("bad src/a.ts");
  });
});
