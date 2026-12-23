import { type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import DashboardPage from "@/app/dashboard/page";

const row = (name: string, score: number | null) => ({ testId: name, suite: "s", name, score, label: score === null ? null : "Flaky", lastFailureAt: null, results: 6, flips: 1 });

vi.mock("@/server/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/scores", () => ({ getProjectScores: async () => [row("really flaky", 40), row("too few results", null)] }));
vi.mock("@/server/dashboard", () => ({
  listProjects: async () => [{ id: "1", slug: "shop", name: "Shop" }],
  listBranches: async () => ["main"],
  getPassRateSeries: async () => [],
}));

it("leaves tests without a score out of the top list", async () => {
  const boundary = DashboardPage({ searchParams: Promise.resolve({}) }) as ReactElement<{ children: ReactElement<object, (props: object) => Promise<ReactNode>> }>;
  const { type, props } = boundary.props.children;
  const page = renderToStaticMarkup(await type(props));
  expect(page).toContain("really flaky");
  expect(page).not.toContain("too few results");
});
