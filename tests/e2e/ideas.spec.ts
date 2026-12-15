import type { Page } from "@playwright/test";
import {
  EXAMPLE_TITLE,
  card,
  expect,
  importExample,
  onboard,
  openDialog,
  openIdea,
  test,
} from "./helpers";

async function createIdea(page: Page, title: string) {
  await page.getByRole("button", { name: "Neue Idee" }).first().click();
  await openDialog(page).getByLabel("Titel").fill(title);
  await openDialog(page).getByRole("button", { name: "Anlegen" }).click();
  await expect(page.locator(".title-input")).toHaveValue(title);
  await page.getByRole("button", { name: "Alle Ideen" }).click();
}

test("a title can only be used once, ignoring case and spaces", async ({ page }) => {
  await onboard(page);
  await createIdea(page, "Werkzeugverleih");

  await page.getByRole("button", { name: "Neue Idee" }).first().click();
  await openDialog(page).getByLabel("Titel").fill("  werkzeugVERLEIH ");
  await expect(openDialog(page).getByRole("alert")).toHaveText(
    "Es gibt schon eine Idee mit diesem Titel.",
  );
  await expect(openDialog(page).getByRole("button", { name: "Anlegen" })).toBeDisabled();
  await openDialog(page).getByLabel("Titel").fill("Werkzeugverleih Wien");
  await expect(openDialog(page).getByRole("button", { name: "Anlegen" })).toBeEnabled();
});

test("renaming to an existing title is blocked and reverts", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  await createIdea(page, "Zweite Idee");
  await openIdea(page, "Zweite Idee");

  const title = page.locator(".title-input");
  await title.fill("regionale gemüsekiste");
  await expect(page.locator(".title-error")).toHaveText(
    "Es gibt schon eine Idee mit diesem Titel.",
  );
  await expect(title).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Pitch", { exact: true }).click();
  await expect(title).toHaveValue("Zweite Idee");
  await expect(page.locator(".title-error")).toHaveCount(0);

  await page.reload();
  await expect(page.locator(".title-input")).toHaveValue("Zweite Idee");
  await page.getByRole("button", { name: "Alle Ideen" }).click();
  await expect(card(page, EXAMPLE_TITLE)).toHaveCount(1);
});

test("an idea can be deleted after confirmation", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  await openIdea(page, EXAMPLE_TITLE);

  // A pending edit must not bring the idea back after deleting.
  const pitch = page.getByLabel("Pitch", { exact: true });
  await pitch.click();
  await page.keyboard.type(" Ungespeichert.");

  await page.getByRole("button", { name: "Idee löschen" }).click();
  await expect(openDialog(page)).toContainText("lässt sich nicht rückgängig machen");
  await openDialog(page).getByRole("button", { name: "Abbrechen" }).click();
  await expect(page.locator(".detail")).toBeVisible();

  await page.getByRole("button", { name: "Idee löschen" }).click();
  await openDialog(page).getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page.getByRole("heading", { name: "Alle Ideen" })).toBeVisible();
  await expect(page.locator("article.idea-card")).toHaveCount(0);

  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Alle Ideen" })).toBeVisible();
  await expect(page.locator("article.idea-card")).toHaveCount(0);
});
