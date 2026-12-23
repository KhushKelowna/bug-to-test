import { expect, it } from "vitest";
import { summaryProblem } from "./lib/summary/summary.ts";

it("stops a summary whose date has the wrong year", () => {
  const facts = "Change failure rate: final on 2026-12-27. OKRs for 2027-Q1.";
  expect(summaryProblem("The change failure rate is final only after 2027-12-27.", facts)).not.toBeNull();
});
