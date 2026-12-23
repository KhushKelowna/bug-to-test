import { expect, it } from "vitest";
import { parseCaseId } from "./lib/automate.ts";

it("ignores one full stop or comma after a case ID", () => {
  expect(parseCaseId("TC-BASKET-005.")).toBe("TC-BASKET-005");
  expect(parseCaseId("TC-BASKET-005,")).toBe("TC-BASKET-005");
});
