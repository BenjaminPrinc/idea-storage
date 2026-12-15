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
