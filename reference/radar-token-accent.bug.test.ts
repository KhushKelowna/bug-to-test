import { expect, it } from "vitest";
import { checkChosenToken } from "@/server/tokens";

it("refuses a chosen token with accented letters", () => {
  expect(checkChosenToken("un-café-très-long-et-une-leçon-de-plus")).not.toBeNull();
});
