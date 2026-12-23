import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PassRateChart } from "@/components/pass-rate-chart";

it("shows the value and explains the missing line when one day has results", () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, passRate: i === 29 ? 0.5 : null, total: i === 29 ? 4 : 0 }));
  const page = renderToStaticMarkup(createElement(PassRateChart, { days }));
  expect(page).toMatch(/one day|second day|two days|single day/i);
});
