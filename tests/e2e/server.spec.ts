import { expect, test } from "./helpers";

test("only hashed files are cached for good, so updates arrive", async ({ request }) => {
  const page = await request.get("./");
  expect(page.headers()["content-type"]).toContain("text/html");
  const asset = /assets\/[^"]+\.js/.exec(await page.text())?.[0];
  expect(asset).toBeTruthy();
  const script = (await request.get(asset!)).headers();
  expect(script["cache-control"]).toContain("immutable");
  expect(script["content-encoding"]).toBeTruthy();

  for (const path of ["./", "index.html", "sw.js", "manifest.webmanifest"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["cache-control"], path).toBe("no-cache");
  }
  const { etag } = page.headers();
  const again = await request.get("./", { headers: { "If-None-Match": etag } });
  expect(again.status()).toBe(304);
});

test("unknown and outside paths are not found", async ({ request }) => {
  for (const path of ["idea/123", "deno.json", "..%2fdeno.json", "assets/", ".git/config"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
