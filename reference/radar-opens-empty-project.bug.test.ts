import { type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import DashboardPage from "@/app/dashboard/page";

vi.mock("@/server/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/scores", () => ({ getProjectScores: async () => [] }));
vi.mock("@/server/dashboard", () => ({
  listProjects: async () => [
    { id: "1", slug: "cloud-test-grid", name: "Cloud test grid" },
    { id: "2", slug: "demo-shop", name: "Demo shop" },
  ],
  listBranches: async () => ["main"],
  getPassRateSeries: async () => [],
}));

it("opens on the demo project when the address names none", async () => {
  const boundary = DashboardPage({ searchParams: Promise.resolve({}) }) as ReactElement<{ children: ReactElement<object, (props: object) => Promise<ReactNode>> }>;
  const { type, props } = boundary.props.children;
  const page = renderToStaticMarkup(await type(props));
  expect(page).toMatch(/<h1[^>]*>Demo shop<\/h1>/);
});
