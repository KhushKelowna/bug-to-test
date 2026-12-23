import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("REQ-SITE-001: opens every bug from the list, with its report", async ({ page }) => {
  await page.goto("/");
  const links = page.locator("[data-testid^=open-]");
  await expect(links).toHaveCount(13);
  for (const link of await links.all()) {
    const id = (await link.getAttribute("href"))?.slice(1) ?? "";
    await link.click();
    const chosen = page.getByTestId(`case-${id}`);
    await expect(chosen).toBeVisible();
    await expect(chosen.getByRole("region", { name: "Bug report" })).not.toBeEmpty();
    await expect(page.locator("#cases > article:visible")).toHaveCount(1);
    await expect(link).toHaveAttribute("aria-current", "true");
  }
});

test("REQ-SITE-001: a link to one bug opens it, and Back returns to the one before", async ({ page }) => {
  await page.goto("/#radar-project-order");
  await expect(page.getByTestId("case-radar-project-order")).toBeVisible();
  await page.getByTestId("open-kit-case-id-full-stop").click();
  await expect(page.getByTestId("case-radar-project-order")).toBeHidden();
  await page.goBack();
  await expect(page.getByTestId("case-radar-project-order")).toBeVisible();
});

test("REQ-SITE-003: a new report opens as a filled-in GitHub issue and sends nothing itself", async ({ page, context }) => {
  await context.route("https://github.com/**", (route) => route.fulfill({ body: "GitHub" }));
  await page.goto("/");
  await page.getByTestId("report-open").click();
  await expect(page.getByTestId("report-title-input")).toBeFocused();
  await page.getByTestId("report-project").selectOption("QA team kit");
  await page.getByTestId("report-title-input").fill("Broken & odd");
  await page.getByTestId("report-text").fill("I typed a#b\nand it stopped");
  const opened = context.waitForEvent("page");
  await page.getByTestId("report-open").click();
  const url = new URL((await opened).url());
  expect(url.pathname).toBe("/KhushKelowna/bug-to-test/issues/new");
  expect(Object.fromEntries(url.searchParams)).toEqual({ template: "bug.yml", title: "Broken & odd", project: "QA team kit", what: "I typed a#b\nand it stopped" });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`REQ-SITE-004: no axe violations or sideways scrolling (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    // Show every bug at once, so all of them are checked.
    await page.evaluate(() => document.querySelectorAll("article, details").forEach((el) => {
      el.removeAttribute("hidden");
      if (el.tagName === "DETAILS") el.setAttribute("open", "");
    }));
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("REQ-SITE-004: everything is readable without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto("http://127.0.0.1:4173/");
  await expect(page.locator("#cases > article:visible")).toHaveCount(13);
  await page.close();
});
