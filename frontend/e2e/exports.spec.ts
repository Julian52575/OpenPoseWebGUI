import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixture, importFile, openApp } from "./helpers";

/** Share of pixels whose colour differs by more than `threshold` on some channel. */
async function pixelMismatch(page: Page, a: string, b: string, threshold = 48) {
  return page.evaluate(
    async ({ a, b, threshold }) => {
      const load = (src: string) =>
        new Promise<ImageData>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement("canvas");
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const ctx = c.getContext("2d")!;
            ctx.drawImage(img, 0, 0);
            resolve(ctx.getImageData(0, 0, c.width, c.height));
          };
          img.onerror = reject;
          img.src = src;
        });
      const [x, y] = await Promise.all([load(a), load(b)]);
      if (x.width !== y.width || x.height !== y.height) return { sizeMatch: false, mismatch: 1, lit: 0 };
      let bad = 0;
      let lit = 0;
      for (let i = 0; i < x.data.length; i += 4) {
        const on = x.data[i] + x.data[i + 1] + x.data[i + 2] + y.data[i] + y.data[i + 1] + y.data[i + 2] > 0;
        if (on) lit++;
        if (
          Math.abs(x.data[i] - y.data[i]) > threshold ||
          Math.abs(x.data[i + 1] - y.data[i + 1]) > threshold ||
          Math.abs(x.data[i + 2] - y.data[i + 2]) > threshold
        ) {
          bad++;
        }
      }
      return { sizeMatch: true, mismatch: bad / lit, lit };
    },
    { a, b, threshold },
  );
}

const dataUrl = (path: string) => `data:image/png;base64,${readFileSync(path).toString("base64")}`;

for (const name of ["body-standing", "hands-shrug", "two-people"]) {
  test(`PNG export matches ControlNet's draw_pose: ${name}`, async ({ page }) => {
    await openApp(page);
    await importFile(page, fixture(`${name}.json`));
    await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
    // Unticked hands and face are still drawn in the PNG.
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "PNG", exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`${name}.png`);
    const result = await pixelMismatch(page, dataUrl(await file.path()), dataUrl(fixture(`${name}.png`)));
    expect(result.sizeMatch).toBe(true);
    // Measured at 0.2–1.2 %: rounding of the odd ellipse vertex differs from OpenCV's fixed point.
    expect(result.mismatch).toBeLessThan(0.02);
  });
}

test.describe("clipboard", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "only Chromium lets tests read the clipboard");

  test("copies the JSON and the PNG", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openApp(page);
    await importFile(page, fixture("body-standing.json"));
    await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();

    await page.getByRole("button", { name: "Copy JSON" }).click();
    await expect(page.getByText("JSON copied to the clipboard.")).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(JSON.parse(text)).toEqual(JSON.parse(readFileSync(fixture("body-standing.json"), "utf8")));

    await page.getByRole("button", { name: "Copy PNG" }).click();
    await expect(page.getByText("PNG copied to the clipboard.")).toBeVisible();
    const types = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((i) => i.types));
    expect(types).toContain("image/png");
  });

  test("pastes a pose JSON onto the canvas", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openApp(page);
    await page.evaluate((t) => navigator.clipboard.writeText(t), readFileSync(fixture("two-people.json"), "utf8"));
    await page.getByRole("application", { name: /Pose editor canvas/ }).focus();
    await page.keyboard.press("ControlOrMeta+v");
    await expect(page.getByRole("button", { name: "Person 2" })).toBeVisible();
  });
});
