import {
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

test("editing a section creates one history entry, not one per keystroke", async ({ page }) => {
  const questions = section(page, "Offene Fragen");
  await questions.getByRole("button", { name: "Frage hinzufügen" }).click();
  await page.keyboard.type("Wie hoch ist die Zahlungsbereitschaft?", { delay: 10 });
  await page.keyboard.press("Enter");
  await page.keyboard.type("Wie viele Höfe machen mit?");
  await leaveSections(page);

  await expect(versionLabel(page)).toContainText("Version 5");
  await expect(page.locator(".history")).toContainText("Ben hat Offene Fragen geändert");

  const pitch = page.getByLabel("Pitch", { exact: true });
  await pitch.click();
  await pitch.press("End");
  await page.keyboard.type(" Mit Rezepten.", { delay: 20 });
  await leaveSections(page);
  await expect(versionLabel(page)).toContainText("Version 6");

  await page.reload();
  await expect(section(page, "Offene Fragen").locator("textarea").nth(1)).toHaveValue(
    "Wie viele Höfe machen mit?",
  );
  await expect(page.getByLabel("Pitch", { exact: true })).toHaveValue(/Mit Rezepten\.$/);
});

test("empty entries disappear when focus leaves them, without history", async ({ page }) => {
  const features = section(page, "Hauptfunktionen");
  const items = features.locator(".list-item");
  await features.getByRole("button", { name: "Funktion hinzufügen" }).click();
  await page.keyboard.press("Enter"); // Enter on an empty entry adds nothing
  await expect(items).toHaveCount(4);
  await features.locator(".section-hint").click();
  await expect(items).toHaveCount(3);

  const useCases = section(page, "Use-Cases");
  await useCases.getByRole("button", { name: "Use-Case hinzufügen" }).click();
  await page.keyboard.press("Tab"); // label -> text inside the same card keeps it
  await expect(useCases.locator(".use-case")).toHaveCount(3);
  await useCases.locator(".section-hint").click();
  await expect(useCases.locator(".use-case")).toHaveCount(2);

  const competition = section(page, "Wettbewerb");
  await competition.getByRole("button", { name: "Alternative hinzufügen" }).click();
  await competition.locator(".section-hint").click();
  await expect(competition.locator("tbody tr")).toHaveCount(3);

  await expectSaved(page);
  await expect(versionLabel(page)).toContainText("Version 4");
});

test("empty table cells show their column as placeholder", async ({ page }) => {
  const competition = section(page, "Wettbewerb");
  await competition.getByRole("button", { name: "Alternative hinzufügen" }).click();
  const newRow = competition.locator("tbody tr").last();
  await expect(newRow.locator("textarea")).toHaveCount(3);
  for (const [i, label] of ["Alternative", "Stärke", "Schwäche"].entries()) {
    await expect(newRow.locator("textarea").nth(i)).toHaveAttribute("placeholder", label);
  }
});

test("an empty title reverts and does not block other edits", async ({ page }) => {
  const title = page.locator(".title-input");
  await title.fill("");
  const pitch = page.getByLabel("Pitch", { exact: true });
  await pitch.click();
  await pitch.press("End");
  await page.keyboard.type(" Frisch.");
  await leaveSections(page);
  await expectSaved(page);
  await expect(title).toHaveValue("Regionale Gemüsekiste");
  await page.reload();
  await expect(page.getByLabel("Pitch", { exact: true })).toHaveValue(/Frisch\.$/);
});

test("tags reject duplicates", async ({ page }) => {
  const target = section(page, "Zielgruppe");
  const input = target.locator(".tag-input");
  await input.fill("Studierende");
  await input.press("Enter");
  await input.fill("studierende");
  await input.press("Enter");
  await expect(target).toContainText("Gibt es schon.");
  await expect(target.locator(".tag")).toHaveCount(4);
});

test("several slider moves become one rating entry, shown grouped", async ({ page }) => {
  const sliders = page.locator("#sec-rating input[type=range]");
  await sliders.first().focus();
  await page.keyboard.press("ArrowRight");
  await leaveSections(page);
  await expect(page.locator(".score")).toHaveText("7,0");
  await expect(versionLabel(page)).toContainText("Version 5");

  for (const [i, x] of [
    [1, 0.8],
    [2, 0.3],
  ] as const) {
    const box = await sliders.nth(i).boundingBox();
    if (!box) throw new Error("slider not visible");
    await page.mouse.click(box.x + box.width * x, box.y + box.height / 2);
  }
  await page.waitForTimeout(500);
  await expect(versionLabel(page)).toContainText("Version 5"); // releasing does not save
  await leaveSections(page);
  await expect(versionLabel(page)).toContainText("Version 6");
  await expect(page.locator(".history")).toContainText("Bewertung geändert (2×)");
  await expect(page.locator(".history")).toContainText(/heute, \d\d:\d\d/);
});

test("status change is saved at once and logged", async ({ page }) => {
  await page.locator(".status-select select").selectOption("pursued");
  await expectSaved(page);
  await expect(page.locator(".history")).toContainText("hat den Status geändert");
});

test("the full history opens as a dialog with expandable groups", async ({ page }) => {
  // Example (4 rows) + 4 status changes (1 grouped row) + pitch edit (1 row) = 6 rows,
  // one more than the card shows.
  for (const status of ["pursued", "review", "pursued", "new"] as const) {
    await page.locator(".status-select select").selectOption(status);
    await expectSaved(page);
  }
  const pitch = page.getByLabel("Pitch", { exact: true });
  await pitch.click();
  await pitch.press("End");
  await page.keyboard.type(" Neu.");
  await leaveSections(page);
  await expectSaved(page);
  await expect(page.locator(".history > li")).toHaveCount(5);

  await page.locator(".detail-aside").getByRole("button", { name: "Alle 6 anzeigen" }).click();
  const dialog = openDialog(page);
  await expect(dialog.locator(".history-full > li")).toHaveCount(6);
  await dialog.getByRole("button", { name: /4× einzeln zeigen/ }).click();
  await expect(dialog.locator(".history-entries li")).toHaveCount(4);
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(openDialog(page)).toHaveCount(0);
});
