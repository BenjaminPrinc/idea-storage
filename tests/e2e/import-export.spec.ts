import {
  EXAMPLE_PATH,
  EXAMPLE_TITLE,
  card,
  closeDialog,
  downloadJson,
  dropFile,
  exampleFile,
  expect,
  importExample,
  importFile,
  jsonFile,
  onboard,
  openDialog,
  openIdea,
  startWithExample,
  test,
  versionLabel,
} from "./helpers";

const sarah = { id: "0b9f4a4e-6a53-4b7c-9d1f-2f0a6c1b7e11", name: "Sarah" };

/** A copy of `file` with one more history entry by someone else. */
function withForeignEntry(file: any, author = sarah, target = "pitch") {
  const next = structuredClone(file);
  next.idea.revision += 1;
  next.idea.updatedAt = new Date().toISOString();
  next.idea.history.push({
    id: crypto.randomUUID(),
    revision: next.idea.revision,
    at: next.idea.updatedAt,
    author,
    action: "updated",
    target,
  });
  return next;
}

test("export, then re-import detects identical, older and newer copies", async ({ page }) => {
  await startWithExample(page);
  const { download, json } = await downloadJson(page, () =>
    page.locator(".detail-header .btn-primary").click(),
  );
  expect(download.suggestedFilename()).toBe("regionale-gemuesekiste.idea.json");
  expect(json).toMatchObject({ format: "ideastorage", formatVersion: 1, kind: "idea" });
  expect(json.exportedBy.name).toBe("Ben");
  await page.getByRole("button", { name: "Alle Ideen" }).click();

  await importFile(page, jsonFile("same.idea.json", json));
  await expect(openDialog(page)).toContainText("Schon vorhanden und identisch");
  await closeDialog(page);

  // After a local edit the original file is older.
  await openIdea(page, EXAMPLE_TITLE);
  await page.locator(".status-select select").selectOption("pursued");
  await expect(versionLabel(page)).toContainText("Version 5");
  await page.getByRole("button", { name: "Alle Ideen" }).click();
  await importFile(page, EXAMPLE_PATH);
  await expect(openDialog(page)).toContainText("Deine Version ist neuer");
  await closeDialog(page);
});

test("a newer copy is stored as received, without an extra history entry", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  const newer = withForeignEntry(exampleFile());
  newer.idea.pitch = "Von Sarah geändert.";

  await importFile(page, jsonFile("newer.idea.json", newer));
  await expect(openDialog(page)).toContainText("Neuere Version, wird aktualisiert");
  await openDialog(page).getByRole("button", { name: "Importieren" }).click();
  await expect(openDialog(page)).toContainText("Aktualisiert");
  await closeDialog(page);

  await openIdea(page, EXAMPLE_TITLE);
  await expect(versionLabel(page)).toContainText("Version 5");
  await expect(page.locator(".history > li").first()).toContainText("Sarah hat den Pitch geändert");
});

test("diverged copies can be kept both", async ({ page }) => {
  await startWithExample(page);
  await page.locator(".status-select select").selectOption("pursued"); // local change
  await expect(versionLabel(page)).toContainText("Version 5");
  await page.getByRole("button", { name: "Alle Ideen" }).click();

  await importFile(
    page,
    jsonFile("theirs.idea.json", withForeignEntry(exampleFile(), sarah, "features")),
  );
  await expect(openDialog(page)).toContainText("Beide Seiten haben geändert");
  await expect(openDialog(page).getByLabel("Beide behalten (importierte als Kopie)")).toBeChecked();
  await openDialog(page).getByRole("button", { name: "Importieren" }).click();
  await expect(openDialog(page)).toContainText("Als Kopie hinzugefügt");
  await closeDialog(page);

  await expect(page.locator("article.idea-card")).toHaveCount(2);
  await expect(card(page, "(Kopie)")).toBeVisible();
});

test("an import planned before a local save is refused instead of overwriting", async ({
  page,
}) => {
  await startWithExample(page);
  const { json } = await downloadJson(page, () =>
    page.locator(".detail-header .btn-primary").click(),
  );
  const newer = withForeignEntry(json, { id: crypto.randomUUID(), name: "Mia" });

  // Edit is pending while the file is dropped; opening the dialog saves it.
  const pitch = page.getByLabel("Pitch", { exact: true });
  await pitch.click();
  await pitch.press("End");
  await page.keyboard.type(" Lokal.");
  await dropFile(page, "newer.idea.json", JSON.stringify(newer));
  await expect(openDialog(page)).toContainText("Neuere Version");
  await expect(page.locator(".save-state")).toHaveText("Gespeichert");
  await openDialog(page).getByRole("button", { name: "Importieren" }).click();
  await expect(openDialog(page).locator(".tone-error")).toContainText("nicht übernommen");
  await closeDialog(page);

  await page.reload();
  await expect(page.getByLabel("Pitch", { exact: true })).toHaveValue(/Lokal\.$/);
  await expect(page.locator(".detail-aside")).not.toContainText("Mia");
});

test("unreadable files get a German error message", async ({ page }) => {
  await onboard(page);
  const cases: [string, string, string][] = [
    ["bad.json", "this is not json", "kein gültiges JSON"],
    ["other.json", JSON.stringify({ hello: "world" }), "keine IdeaStorage-Datei"],
    [
      "legacy.idea.json",
      JSON.stringify({ ...exampleFile(), format: "ideenbank" }),
      "keine IdeaStorage-Datei",
    ],
    ["v2.idea.json", JSON.stringify({ ...exampleFile(), formatVersion: 2 }), "neueren Version"],
    [
      "unknown.idea.json",
      JSON.stringify({ ...exampleFile(), idea: { ...exampleFile().idea, evil: 1 } }),
      "beschädigt",
    ],
    ["huge.idea.json", "x".repeat(6 * 1024 * 1024), "größer als 5 MB"],
  ];
  for (const [name, text, message] of cases) {
    await importFile(page, { name, text });
    await expect(openDialog(page), name).toContainText(message);
    await closeDialog(page);
  }
  await expect(page.locator("article.idea-card")).toHaveCount(0);
});

test("export all as collection and import it again by drag & drop", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  const { download, json } = await downloadJson(page, () =>
    page.getByRole("button", { name: "Alle exportieren" }).click(),
  );
  expect(download.suggestedFilename()).toMatch(/^ideastorage-\d{4}-\d\d-\d\d\.idea\.json$/);
  expect(json).toMatchObject({ format: "ideastorage", kind: "collection" });
  expect(json.ideas).toHaveLength(1);

  await dropFile(page, "all.idea.json", JSON.stringify(json));
  await expect(openDialog(page)).toContainText("Schon vorhanden und identisch");
  await closeDialog(page);
});
