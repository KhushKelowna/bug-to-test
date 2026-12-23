import { expect, it } from "vitest";
import { checkSource } from "./lib/guardrails";

it("allows a line that only builds a list", () => {
  expect(checkSource('const statuses = Array(49).fill("passed");', "tests/web/list.spec.ts")).toEqual([]);
});
