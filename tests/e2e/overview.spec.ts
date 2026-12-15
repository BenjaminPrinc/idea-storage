import { EXAMPLE_TITLE, card, expect, importExample, onboard, openDialog, test } from "./helpers";

test("first start asks for the name", async ({ page }) => {
  await page.goto("./");
  await expect(openDialog(page)).toContainText("Willkommen bei IdeaStorage");
  await page.getByLabel("Wie heißt du?").fill("Ben");
  await page.getByRole("button", { name: "Los geht's" }).click();
  await expect(page.getByText("Du bist")).toContainText("Ben");
});

test("imported idea shows status, progress and ICE score", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  const c = card(page, EXAMPLE_TITLE);
  await expect(c).toContainText("In Prüfung");
  await expect(c).toContainText("6 von 7 Abschnitten");
  await expect(c).toContainText("ICE 6,7");
  await expect(page.locator(".chips")).toContainText("In Prüfung (1)");
});

test("search and status filter", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  const cards = page.locator("article.idea-card");
  const search = page.getByRole("searchbox", { name: "Ideen durchsuchen" });

  await search.fill("gemüse");
  await expect(cards).toHaveCount(1);
  await search.fill("lebensmittel"); // tag
  await expect(cards).toHaveCount(1);
  await search.fill("xyz");
  await expect(cards).toHaveCount(0);
  await expect(page.getByText("Keine Idee passt zu Suche und Filter.")).toBeVisible();

  await search.fill("");
  await page
    .locator(".chips")
    .getByRole("button", { name: /^Verfolgt/ })
    .click();
  await expect(cards).toHaveCount(0);
  await page.locator(".chips").getByRole("button", { name: /^Alle/ }).click();
  await expect(cards).toHaveCount(1);
});

test("new idea is created from the standard template", async ({ page }) => {
  await onboard(page);
  await page.getByRole("button", { name: "Neue Idee" }).first().click();
  await openDialog(page).getByLabel("Titel").fill("Werkzeugverleih im Wohnhaus");
  await openDialog(page).getByRole("button", { name: "Anlegen" }).click();

  await expect(page.locator(".title-input")).toHaveValue("Werkzeugverleih im Wohnhaus");
  await expect(page.locator(".detail-main .section-toggle")).toHaveText([
    "Pitch",
    "Hauptfunktionen",
    "Use-Cases",
    "Zielgruppe",
    "Wettbewerb",
    "Offene Fragen",
  ]);
  await expect(page.locator(".history")).toContainText("Ben hat die Idee angelegt");

  await page.getByRole("button", { name: "Alle Ideen" }).click();
  await expect(card(page, "Werkzeugverleih")).toContainText("0 von 7 Abschnitten");
  await expect(card(page, "Werkzeugverleih")).toContainText("Nicht bewertet");
});
