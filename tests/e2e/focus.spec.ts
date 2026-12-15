import {
  EXAMPLE_TITLE,
  expect,
  expectSaved,
  importExample,
  leaveSections,
  onboard,
  openIdea,
  section,
  startWithExample,
  test,
  versionLabel,
} from "./helpers";

// hono/jsx/dom does not manage focus the way React does (see src/app/dom.ts).

test("new entries get the cursor at once", async ({ page }) => {
  await startWithExample(page);
  for (const [title, button, field] of [
    ["Hauptfunktionen", "Funktion hinzufügen", ".list-item textarea"],
    ["Use-Cases", "Use-Case hinzufügen", ".use-case input"],
    ["Wettbewerb", "Alternative hinzufügen", "tbody tr:last-child td:first-child textarea"],
    ["Hauptfunktionen", "Annahme hinzufügen", ".assumption textarea"],
  ] as const) {
    const s = section(page, title);
    await s.getByRole("button", { name: button }).click();
    await expect(s.locator(field).last()).toBeFocused();
    await page.keyboard.type("Neu");
    await expect(s.locator(field).last()).toHaveValue("Neu");
  }
});

test("moving a row keeps the focus and is saved once when leaving", async ({ page }) => {
  await startWithExample(page);
  const features = section(page, "Hauptfunktionen");
  const rows = features.locator(".list-item textarea");
  await features.getByRole("button", { name: "Funktion hinzufügen" }).click();
  await page.keyboard.type("Wandert");
  await expect(rows).toHaveCount(4);

  const up = features.locator(".list-item").last().getByRole("button", { name: "Nach oben" });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(rows.nth(2)).toHaveValue("Wandert");
  const moved = features.locator(".list-item").nth(2).getByRole("button", { name: "Nach oben" });
  await expect(moved).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows.nth(1)).toHaveValue("Wandert");
  await expect(versionLabel(page)).toContainText("Version 4");

  await leaveSections(page);
  await expectSaved(page);
  await expect(versionLabel(page)).toContainText("Version 5");
});

test("typing goes on after a duplicate tag was rejected", async ({ page }) => {
  await startWithExample(page);
  const target = section(page, "Zielgruppe");
  const input = target.locator(".tag-input");
  await input.click();
  await page.keyboard.type("Studierende");
  await page.keyboard.press("Enter");
  await expect(target.locator(".tag")).toHaveCount(4);
  await page.keyboard.type("Studierende"); // the cursor stays after adding, too
  await page.keyboard.press("Enter");
  await expect(target).toContainText("Gibt es schon.");
  await page.keyboard.type(" im Master");
  await expect(input).toHaveValue("Studierende im Master");
  await expect(target).not.toContainText("Gibt es schon.");
});

test("states are exposed as true and false", async ({ page }) => {
  await onboard(page);
  const all = page.getByRole("button", { name: /^Alle \(/ });
  const review = page.getByRole("button", { name: /^In Prüfung \(/ });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(review).toHaveAttribute("aria-pressed", "false");
  await review.click();
  await expect(all).toHaveAttribute("aria-pressed", "false");
  await expect(review).toHaveAttribute("aria-pressed", "true");
  await all.click();

  await importExample(page);
  await openIdea(page, EXAMPLE_TITLE);
  const trigger = page.locator(".color-trigger");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator('.color-option[aria-checked="true"]')).toHaveCount(1);
  await expect(page.locator('.color-option[aria-checked="true"]')).toBeFocused();
  await expect(page.locator('.color-option[aria-checked="false"]')).toHaveCount(8);
});
