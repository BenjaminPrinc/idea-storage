import type { Page } from "@playwright/test";
import { EXAMPLE_TITLE, expect, importExample, onboard, openIdea, test } from "./helpers";

// Runs in the desktop and the mobile project (see playwright.config.ts).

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
