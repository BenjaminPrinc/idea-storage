import { test } from "@playwright/test"; // not ours: a console error is expected
import { expect, importExample, onboard } from "./helpers";

test("an error while drawing a stored idea shows a message", async ({ page }) => {
  await onboard(page);
  await importExample(page);
  // Never written by the app itself, saveIdea() validates everything.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("ideastorage");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("ideas", "readwrite");
          const store = tx.objectStore("ideas");
          const all = store.getAll();
          all.onsuccess = () => store.put({ ...all.result[0], history: null });
          tx.oncomplete = () => resolve();
        };
      }),
  );
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Da ist etwas schiefgelaufen");
  expect(errors.length).toBeGreaterThan(0);
});
