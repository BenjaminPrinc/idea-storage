import {
  card,
  closeDialog,
  exampleFile,
  expect,
  importFile,
  jsonFile,
  onboard,
  openDialog,
  openIdea,
  test,
} from "./helpers";

// The test fixture fails on any alert(), so injected script would be caught too.

test("hostile file content is rendered as plain text", async ({ page }) => {
  await onboard(page);
  const evil = exampleFile();
  evil.idea.title = "<script>alert(1)</script><img src=x onerror=alert(2)>";
  evil.idea.pitch = "<b>fett</b> <a href=javascript:alert(3)>klick</a>";
  evil.idea.sections[0].content.items[0].text = "<img src=x onerror=alert(4)>";
  evil.idea.sections[1].content.items[0].label = "<svg onload=alert(5)>";

  await importFile(page, jsonFile("evil.idea.json", evil));
  await expect(openDialog(page)).toContainText("<script>alert(1)</script>");
  await openDialog(page).getByRole("button", { name: "Importieren" }).click();
  await closeDialog(page);

  const c = card(page, "<script>");
  await expect(c).toContainText("<img src=x onerror=alert(2)>");
  await expect(c).toContainText("<b>fett</b>");
  await expect(c.locator("img, b, svg:not([aria-hidden])")).toHaveCount(0);

  await openIdea(page, "<script>");
  await expect(page.locator(".list textarea").first()).toHaveValue("<img src=x onerror=alert(4)>");
  await expect(page.locator(".detail-main").locator("img, b, a")).toHaveCount(0);
});

test("colors outside the palette are rejected on import", async ({ page }) => {
  await onboard(page);
  const bad = exampleFile();
  bad.idea.color = "red; background:url(https://example.com/x)";
  await importFile(page, jsonFile("color.idea.json", bad));
  await expect(openDialog(page)).toContainText("beschädigt");
  await closeDialog(page);
  await expect(page.locator("article.idea-card")).toHaveCount(0);
});
