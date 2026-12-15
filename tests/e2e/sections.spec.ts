import {
  EXAMPLE_TITLE,
  card,
  closeDialog,
  downloadJson,
  expect,
  expectSaved,
  importFile,
  jsonFile,
  leaveSections,
  openDialog,
  section,
  startWithExample,
  test,
  versionLabel,
} from "./helpers";
import type { Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await startWithExample(page);
});

async function addFromCatalog(page: Page, title: string) {
  await page.locator(".section-nav").getByRole("button", { name: "Abschnitt hinzufügen" }).click();
  await openDialog(page)
    .locator(".catalog-item", { has: page.getByText(title, { exact: true }) })
    .click();
  await expect(openDialog(page)).toHaveCount(0);
}

const sectionTitles = (page: Page) => page.locator(".detail-main .section-toggle");

test("accent color applies to the detail view, the card and the export", async ({ page }) => {
  await page.getByRole("button", { name: /^Farbe:/ }).click();
  await page.getByRole("radio", { name: "Petrol" }).click();
  await expectSaved(page);
  await expect(page.locator(".detail-header .btn-primary")).toHaveCSS(
    "background-color",
    "rgb(15, 118, 110)",
  );
  await expect(page.locator(".history")).toContainText("hat die Farbe geändert");

  const { json } = await downloadJson(page, () =>
    page.locator(".detail-header .btn-primary").click(),
  );
  expect(json.idea.color).toBe("teal");

  await page.getByRole("button", { name: "Alle Ideen" }).click();
  const c = card(page, EXAMPLE_TITLE);
  await expect(c).toHaveClass(/has-accent/);
  await expect(c).toHaveCSS("border-top-color", "rgb(15, 118, 110)");

  await importFile(page, jsonFile("teal.idea.json", json));
  await expect(openDialog(page)).toContainText("identisch");
  await closeDialog(page);
});

test("sections are added in catalog order and removed again", async ({ page }) => {
  await addFromCatalog(page, "Risiken");
  await addFromCatalog(page, "Problem");
  await expect(sectionTitles(page)).toHaveText([
    "Pitch",
    "Hauptfunktionen",
    "Use-Cases",
    "Zielgruppe",
    "Wettbewerb",
    "Offene Fragen",
    "Problem",
    "Risiken",
  ]);

  // Empty section: removed without confirmation and without history.
  await section(page, "Problem").getByRole("button", { name: "Problem entfernen" }).click();
  await expect(section(page, "Problem")).toHaveCount(0);

  // Existing keys cannot be added twice.
  await page.locator(".section-nav").getByRole("button", { name: "Abschnitt hinzufügen" }).click();
  await expect(openDialog(page).locator(".catalog-item", { hasText: "Risiken" })).toBeDisabled();
  await closeDialog(page);

  const risks = section(page, "Risiken");
  await risks.getByRole("button", { name: "Risiko hinzufügen" }).click();
  await page.keyboard.type("Höfe springen ab");
  await leaveSections(page);
  await expect(versionLabel(page)).toContainText("Version 5");
  await expect(page.locator(".history")).toContainText("hat Risiken hinzugefügt");
  await expect(page.locator(".history")).not.toContainText("Problem");

  // Filled section: inline confirmation.
  await risks.getByRole("button", { name: "Risiken entfernen" }).click();
  await risks.getByRole("button", { name: "Abbrechen" }).click();
  await expect(risks).toHaveCount(1);
  await risks.getByRole("button", { name: "Risiken entfernen" }).click();
  await risks.locator(".confirm-bar").getByRole("button", { name: "Entfernen" }).click();
  await expect(section(page, "Risiken")).toHaveCount(0);
  await expect(page.locator(".history")).toContainText("hat Risiken entfernt");
});

test("removing a section keeps its assumption", async ({ page }) => {
  const target = section(page, "Zielgruppe");
  await target.getByRole("button", { name: "Zielgruppe entfernen" }).click();
  await target.locator(".confirm-bar").getByRole("button", { name: "Entfernen" }).click();
  await expectSaved(page);
  await page.reload();
  await expect(section(page, "Zielgruppe")).toHaveCount(0);
  await expect(page.locator(".section-card", { hasText: "Annahmen" })).toContainText("Aufpreis");
});

test("next steps can be ticked off", async ({ page }) => {
  await addFromCatalog(page, "Nächste Schritte");
  const steps = section(page, "Nächste Schritte");
  await steps.getByRole("button", { name: "Schritt hinzufügen" }).click();
  await page.keyboard.type("Fünf Interviews führen");
  await steps.getByRole("checkbox").check();
  await leaveSections(page);
  await expectSaved(page);
  await page.reload();
  await expect(section(page, "Nächste Schritte").getByRole("checkbox")).toBeChecked();
});

test("sections collapse to a summary and the nav groups them", async ({ page }) => {
  await addFromCatalog(page, "Nächste Schritte");
  await expect(page.locator(".nav-subheading")).toHaveText(["Grundlagen", "Umsetzung"]);

  const features = section(page, "Hauptfunktionen");
  await features.locator(".section-toggle").click();
  await expect(features.locator(".section-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(features.locator(".section-summary")).toHaveText("3 Einträge");
  await expect(features.locator(".list-item")).toHaveCount(0);

  await page.reload();
  await expect(section(page, "Hauptfunktionen").locator(".section-summary")).toHaveText(
    "3 Einträge",
  );

  await page
    .locator(".section-nav")
    .getByRole("button", { name: /^Hauptfunktionen/ })
    .click();
  await expect(section(page, "Hauptfunktionen").locator(".list-item")).toHaveCount(3);

  await page.getByRole("button", { name: "Alle einklappen" }).click();
  const collapsible = page.locator(".detail-main .section-card:has(.section-toggle)");
  await expect(page.locator(".section-card.is-collapsed")).toHaveCount(await collapsible.count());
  await page.getByRole("button", { name: "Alle ausklappen" }).click();
  await expect(page.locator(".section-card.is-collapsed")).toHaveCount(0);
});
