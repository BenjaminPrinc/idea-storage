import { test as base, expect, type Download, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

export { expect };

export const EXAMPLE_PATH = "examples/regionale-gemuesekiste.idea.json";
export const EXAMPLE_TITLE = "Regionale Gemüsekiste";

/**
 * Every test fails on uncaught page errors, console errors or any native
 * dialog (alert/confirm), which would also reveal injected script.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(`console: ${m.text()}`);
    });
    page.on("dialog", (d) => {
      problems.push(`dialog: ${d.message()}`);
      void d.dismiss();
    });
    await use(page);
    expect(problems, "page errors, console errors or native dialogs").toEqual([]);
  },
});

/** A fresh copy of the example file as JSON (untyped, so tests can break it). */
export function exampleFile(): any {
  return JSON.parse(readFileSync(EXAMPLE_PATH, "utf8"));
}

export const openDialog = (page: Page) => page.locator("dialog[open]");

export async function onboard(page: Page, name = "Ben") {
  await page.goto("./");
  await page.getByLabel("Wie heißt du?").fill(name);
  await page.getByRole("button", { name: "Los geht's" }).click();
  await expect(page.getByRole("heading", { name: "Alle Ideen" })).toBeVisible();
}

type FileInput = string | { name: string; text: string };

/** Picks a file in the hidden file input and waits for the import dialog. */
export async function importFile(page: Page, file: FileInput) {
  await page.setInputFiles(
    'input[type="file"]',
    typeof file === "string"
      ? file
      : { name: file.name, mimeType: "application/json", buffer: Buffer.from(file.text) },
  );
  await expect(openDialog(page)).toBeVisible();
}

export function jsonFile(name: string, data: unknown): FileInput {
  return { name, text: JSON.stringify(data) };
}

/** Drops a file onto the window like a real drag & drop. */
export async function dropFile(page: Page, name: string, text: string) {
  await page.evaluate(
    ({ name, text }) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], name, { type: "application/json" }));
      for (const type of ["dragenter", "dragover", "drop"]) {
        window.dispatchEvent(
          new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }),
        );
      }
    },
    { name, text },
  );
  await expect(openDialog(page)).toBeVisible();
}

export async function closeDialog(page: Page) {
  await openDialog(page)
    .getByRole("button", { name: /Schließen|Abbrechen/ })
    .first()
    .click();
  await expect(openDialog(page)).toHaveCount(0);
}

/** Imports the example and confirms, leaving the overview with one idea. */
export async function importExample(page: Page) {
  await importFile(page, EXAMPLE_PATH);
  await openDialog(page).getByRole("button", { name: "Importieren" }).click();
  await expect(openDialog(page)).toContainText("Hinzugefügt");
  await closeDialog(page);
}

export const card = (page: Page, text: string) =>
  page.locator("article.idea-card").filter({ hasText: text });

export async function openIdea(page: Page, text: string) {
  await card(page, text).getByRole("link").click();
  await expect(page.locator(".detail")).toBeVisible();
}

export async function startWithExample(page: Page) {
  await onboard(page);
  await importExample(page);
  await openIdea(page, EXAMPLE_TITLE);
}

/** Section card by its exact title. */
export const section = (page: Page, title: string): Locator =>
  page.locator(".section-card").filter({
    has: page.locator(".section-toggle", { hasText: new RegExp(`^${title}$`) }),
  });

export const versionLabel = (page: Page) =>
  page.locator(".detail-aside .aside-head").filter({ hasText: "Verlauf" });

/** Moves focus out of the sections, which saves what is pending there. */
export async function leaveSections(page: Page) {
  await page.locator(".title-input").focus();
}

export async function expectSaved(page: Page) {
  await expect(page.locator(".save-state")).toHaveText("Gespeichert");
}

export async function downloadJson(page: Page, trigger: () => Promise<void>) {
  const [download] = await Promise.all([page.waitForEvent("download"), trigger()]);
  return { download, json: JSON.parse(readFileSync(await pathOf(download), "utf8")) };
}

async function pathOf(download: Download): Promise<string> {
  const path = await download.path();
  if (!path) throw new Error("download has no path");
  return path;
}
