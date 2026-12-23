import { describe, expect, it } from "vitest";
import { lineOf, lineRan } from "./coverage.ts";
import { applyEdit } from "./edits.ts";
import { pool } from "./pool.ts";
import { claudeArgs, systemPrompt } from "./prompt.ts";
import { hasQuote } from "./quotes.ts";
import { holdsSecret } from "./secrets.ts";
import { readStream } from "./stream.ts";

describe("hasQuote", () => {
  it("REQ-ESC-002: matches word for word, across line breaks", () => {
    expect(hasQuote("a test needs\n  at least 5 results", "needs at least 5")).toBe(true);
    expect(hasQuote("a test needs at least 5 results", "needs at least five")).toBe(false);
    expect(hasQuote("anything", "   ")).toBe(false);
  });
});

describe("applyEdit", () => {
  const edit = { path: "a.ts", old_text: "x", new_text: "$&y" };
  it("REQ-PROOF-003: replaces one exact match and keeps $ signs as they are", () => {
    expect(applyEdit("axb", edit)).toEqual({ ok: true, content: "a$&yb" });
  });
  it("REQ-PROOF-003: refuses text that is missing or there twice", () => {
    expect(applyEdit("ab", edit).ok).toBe(false);
    expect(applyEdit("xx", edit).ok).toBe(false);
  });
});

describe("holdsSecret", () => {
  it("REQ-BOX-006: finds a token by shape or by value", () => {
    expect(holdsSecret(`key ${["sk", "ant", "oat01-abcdefghijk"].join("-")}`, undefined)).toBe(true);
    expect(holdsSecret("has mysecretvalue inside", "mysecretvalue")).toBe(true);
    expect(holdsSecret("nothing here", "")).toBe(false);
  });
});

describe("coverage", () => {
  const place = (start: number, end: number) => ({ start: { line: start, column: 0 }, end: { line: end, column: 1 } });
  const coverage = { "/work/src/a.ts": { statementMap: { 0: place(1, 9), 1: place(3, 3) }, s: { 0: 5, 1: 0 } } };
  it("REQ-ESC-004: uses the smallest statement around the line", () => {
    expect(lineRan(coverage, "src/a.ts", 3)).toBe(false);
    expect(lineRan(coverage, "src/a.ts", 4)).toBe(true);
    expect(lineRan(coverage, "src/b.ts", 4)).toBe(false);
  });
  it("REQ-ESC-004: finds the faulty line once or not at all", () => {
    expect(lineOf("a\n  b\nc", "b")).toBe(2);
    expect(() => lineOf("b\nb", "b")).toThrow("2 times");
  });
});

describe("prompt", () => {
  const target = { name: "Shop", repo: "a/b", what: "A shop", requirements: "specs/" };
  it("REQ-BOX-001: gives Claude no built-in tools", () => {
    const args = claudeArgs({ model: "m", systemPrompt: "s", mcpConfigPath: "c" });
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(args).toContain("--strict-mcp-config");
    expect((args[args.indexOf("--allowedTools") + 1] ?? "").split(",").every((t) => t.startsWith("mcp__bug__"))).toBe(true);
  });
  it("REQ-PROOF-002: does not tell Claude about the check against the real fix", () => {
    expect(systemPrompt(target)).not.toMatch(/fixed version|real fix|answer key|benchmark/i);
  });
});

describe("readStream", () => {
  const init = { type: "system", subtype: "init", model: "claude-x", mcp_servers: [{ name: "bug", status: "connected" }] };
  const result = { type: "result", subtype: "success", is_error: false, num_turns: 4, result: "ok" };
  const lines = (...events: unknown[]) => events.map((e) => JSON.stringify(e)).join("\n");
  it("REQ-LLM-002: reads the model and turns", () => {
    expect(readStream(lines(init, result))).toEqual({ ok: true, model: "claude-x", turns: 4 });
  });
  it("REQ-LLM-002: never records a run that did not really happen", () => {
    expect(readStream("").ok).toBe(false);
    expect(readStream(lines(init)).ok).toBe(false);
    expect(readStream(lines({ ...init, mcp_servers: [{ name: "bug", status: "failed" }] }, result)).ok).toBe(false);
    expect(readStream(lines(init, { ...result, is_error: true, result: "usage limit reached" })).ok).toBe(false);
  });
  it("REQ-LLM-002: running out of turns is a real answer", () => {
    expect(readStream(lines(init, { ...result, subtype: "error_max_turns", is_error: true })).ok).toBe(true);
  });
});

describe("pool", () => {
  it("keeps the order and the limit", async () => {
    let busy = 0;
    let most = 0;
    const out = await pool([3, 1, 2], 2, async (n) => {
      most = Math.max(most, ++busy);
      await new Promise((r) => setTimeout(r, n));
      busy--;
      return n * 2;
    });
    expect(out).toEqual([6, 2, 4]);
    expect(most).toBe(2);
  });
});
