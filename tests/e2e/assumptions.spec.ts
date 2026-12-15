import type { Page } from "@playwright/test";
import {
  downloadJson,
  expect,
  expectSaved,
  leaveSections,
  openDialog,
  section,
  startWithExample,
  test,
  versionLabel,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await startWithExample(page);
  await expect(versionLabel(page)).toContainText("Version 4");
});

const addAssumption = async (page: Page, scope: ReturnType<typeof section>, text: string) => {
  await scope.getByRole("button", { name: "Annahme hinzufügen" }).click();
  await page.keyboard.type(text);
};

test("the example's assumption is editable in its section", async ({ page }) => {
  const target = section(page, "Zielgruppe");
  await expect(target.getByLabel("Annahme", { exact: true })).toHaveValue(
    "Die Zielgruppe zahlt für Regionalität einen Aufpreis.",
  );
  await expect(target.getByLabel("Status der Annahme")).toHaveValue("untested");
});

test("an assumption is added to a section and saved when leaving it", async ({ page }) => {
  const features = section(page, "Hauptfunktionen");
  await addAssumption(page, features, "Kundinnen wollen die Kiste pausieren können.");
  await leaveSections(page);
  await expect(versionLabel(page)).toContainText("Version 5");
  await expect(page.locator(".history")).toContainText("hat die Annahmen geändert");

  await page.reload();
  await expect(section(page, "Hauptfunktionen").getByLabel("Annahme", { exact: true })).toHaveValue(
    "Kundinnen wollen die Kiste pausieren können.",
  );
});

test("changing the status saves at once with a note in the history", async ({ page }) => {
  const target = section(page, "Zielgruppe");
  await target.getByLabel("Status der Annahme").selectOption("confirmed");
  await expectSaved(page);
  await expect(target.locator(".assumption")).toHaveClass(/confirmed/);
  await expect(page.locator(".history")).toContainText(
    "hat die Annahmen geändert · Bestätigt: Die Zielgruppe zahlt für Regionalität einen Aufpreis.",
  );

  const { json } = await downloadJson(page, () =>
    page.locator(".detail-header .btn-primary").click(),
  );
  const assumption = json.idea.assumptions[0];
  expect(assumption.status).toBe("confirmed");
  expect(assumption.sectionId).toBe(
    json.idea.sections.find((s: { key: string }) => s.key === "target-group").id,
  );
});

test("a blank assumption disappears without a history entry", async ({ page }) => {
  const features = section(page, "Hauptfunktionen");
  await features.getByRole("button", { name: "Annahme hinzufügen" }).click();
  await expect(features.locator(".assumption")).toHaveCount(1);
  await features.locator(".section-hint").click();
  await expect(features.locator(".assumption")).toHaveCount(0);
  await expectSaved(page);
  await expect(versionLabel(page)).toContainText("Version 4");
});

test("assumptions can be removed and added without a section", async ({ page }) => {
  const target = section(page, "Zielgruppe");
  await target.getByRole("button", { name: "Annahme entfernen" }).click();
  await expect(target.locator(".assumption")).toHaveCount(0);
  await expect(versionLabel(page)).toContainText("Version 5");

  const general = page.locator("#sec-assumptions");
  await addAssumption(page, general, "Höfe liefern zuverlässig jede Woche.");
  await leaveSections(page);
  await expect(versionLabel(page)).toContainText("Version 6");
  await page.reload();
  await expect(page.locator("#sec-assumptions").getByLabel("Annahme", { exact: true })).toHaveValue(
    "Höfe liefern zuverlässig jede Woche.",
  );
});

test("an assumption in a freshly added section keeps its link", async ({ page }) => {
  await page.locator(".section-nav").getByRole("button", { name: "Abschnitt hinzufügen" }).click();
  await openDialog(page)
    .locator(".catalog-item", { has: page.getByText("Problem", { exact: true }) })
    .click();
  const problem = section(page, "Problem");
  await addAssumption(page, problem, "Haushalte finden kaum regionales Gemüse.");
  // Status change saves the assumptions at once, while the section is still pending.
  await problem.getByLabel("Status der Annahme").selectOption("refuted");
  await expectSaved(page);

  await page.reload();
  await expect(section(page, "Problem").getByLabel("Annahme", { exact: true })).toHaveValue(
    "Haushalte finden kaum regionales Gemüse.",
  );
  await expect(page.locator("#sec-assumptions .assumption")).toHaveCount(0);
});

test("editing and then removing a section is logged as removed", async ({ page }) => {
  const questions = section(page, "Offene Fragen");
  await questions.getByRole("button", { name: "Frage hinzufügen" }).click();
  await page.keyboard.type("Wer liefert im Winter?");
  await questions.getByRole("button", { name: "Offene Fragen entfernen" }).click();
  await questions.locator(".confirm-bar").getByRole("button", { name: "Entfernen" }).click();
  await expectSaved(page);
  await expect(page.locator(".history > li").first()).toContainText("hat Offene Fragen entfernt");
  await expect(page.locator(".history")).not.toContainText("hat Offene Fragen geändert");
});

test("new assumptions get an example that fits the section", async ({ page }) => {
  const competition = section(page, "Wettbewerb");
  await competition.getByRole("button", { name: "Annahme hinzufügen" }).click();
  await expect(competition.getByLabel("Annahme", { exact: true })).toHaveAttribute(
    "placeholder",
    "z. B. Die heutigen Alternativen lösen das Problem nur halb.",
  );
  const general = page.locator("#sec-assumptions");
  await general.getByRole("button", { name: "Annahme hinzufügen" }).click();
  await expect(general.getByLabel("Annahme", { exact: true })).toHaveAttribute(
    "placeholder",
    "Was muss stimmen, damit die Idee funktioniert?",
  );
});
