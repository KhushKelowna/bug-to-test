import { expect, it } from "vitest";
import { listProjects } from "@/server/dashboard";
import type { Db } from "@/server/db";

it("sorts projects by name ignoring case when the database sorts capitals first", async () => {
  const rows = ["Payments", "Zebra", "apollo"].map((name) => ({ id: name, slug: name.toLowerCase(), name }));
  const db = { project: { findMany: async () => rows } } as unknown as Db;
  expect((await listProjects(db)).map((p) => p.name)).toEqual(["apollo", "Payments", "Zebra"]);
});
