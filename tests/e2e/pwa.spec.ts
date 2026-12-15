import { EXAMPLE_TITLE, card, expect, importExample, onboard, test } from "./helpers";

test("manifest is linked and the app works offline", async ({ page, context }) => {
  await onboard(page);
  await importExample(page);

  const manifest = await page.locator("link[rel=manifest]").getAttribute("href");
  expect(manifest).toBeTruthy();
  const response = await page.request.get(new URL(manifest!, page.url()).href);
  expect(await response.json()).toMatchObject({ name: "IdeaStorage", display: "standalone" });

  const active = await page.evaluate(async () => !!(await navigator.serviceWorker.ready).active);
  expect(active).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(card(page, EXAMPLE_TITLE)).toBeVisible();
  await context.setOffline(false);
});
