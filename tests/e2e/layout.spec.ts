import type { Page } from "@playwright/test";
import {
  EXAMPLE_TITLE,
  expect,
  importExample,
  onboard,
  openDialog,
  openIdea,
  test,
} from "./helpers";

// Runs in the desktop and the mobile project (see playwright.config.ts).

/** Every button of the open dialog lies completely inside the dialog box. */
async function expectButtonsInsideDialog(page: Page) {
  const dialog = await openDialog(page).boundingBox();
  if (!dialog) throw new Error("no dialog");
  for (const button of await openDialog(page).getByRole("button").all()) {
    const box = await button.boundingBox();
    if (!box) continue;
    const name = await button.innerText();
    expect(box.x, `${name} sticks out left`).toBeGreaterThanOrEqual(dialog.x);
    expect(box.x + box.width, `${name} sticks out right`).toBeLessThanOrEqual(
      dialog.x + dialog.width,
    );
  }
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "page scrolls horizontally").toBeLessThanOrEqual(0);
}

test("overview and detail fit the viewport", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  await expectNoHorizontalScroll(page);
  await openIdea(page, EXAMPLE_TITLE);
  await expectNoHorizontalScroll(page);
});

test("dialog buttons fit inside the dialog", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  await openIdea(page, EXAMPLE_TITLE);
  await page.getByRole("button", { name: "Idee löschen" }).click();
  await expect(openDialog(page)).toBeVisible();
  await expectButtonsInsideDialog(page);
});

test("large screens are used and the detail view is centered", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "desktop layout only");
  await page.setViewportSize({ width: 2560, height: 1346 });
  await onboard(page);
  await importExample(page);

  const box = async (selector: string) => {
    const rect = await page.locator(selector).boundingBox();
    if (!rect) throw new Error(`${selector} is not visible`);
    return { left: rect.x, right: rect.x + rect.width, width: rect.width };
  };
  const viewport = await page.evaluate(() => document.documentElement.clientWidth);

  // The overview fills the space next to the sidebar, up to its padding.
  expect(viewport - (await box(".card-grid")).right).toBeCloseTo(48, 0);

  await openIdea(page, EXAMPLE_TITLE);
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  const detail = await box(".detail");
  expect(detail.width).toBe(1800);
  expect(detail.left).toBeCloseTo(width - detail.right, 0);

  // The header bar spans the window, its content lines up with the columns below.
  expect((await box(".detail-header")).width).toBe(width);
  expect((await box(".back-link")).left).toBeCloseTo((await box(".section-nav")).left, 0);
  expect((await box(".detail-header .btn-primary")).right).toBeCloseTo(
    (await box(".detail-aside")).right,
    0,
  );
  await expectNoHorizontalScroll(page);
});
