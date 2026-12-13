import { expect, test } from "@playwright/test";
import { expectAccessible, fixture, importFile, openApp } from "./helpers";

test.describe("accessibility (axe, WCAG 2.2 AA)", () => {
  test("empty editor", async ({ page }) => {
    await openApp(page);
    await expectAccessible(page);
  });

  test("editor with a selected person and point", async ({ page }) => {
    await openApp(page);
    await importFile(page, fixture("hands-shrug.json"));
    await page.getByRole("checkbox", { name: "Left hand" }).check();
    await page.getByRole("combobox", { name: "Point" }).selectOption({ label: "R wrist" });
    await page.getByRole("button", { name: /Dismiss: Imported/ }).click();
    await expectAccessible(page);
  });

  test("3D view in the middle, with the bone rotation tool", async ({ page }) => {
    await openApp(page);
    await importFile(page, fixture("body-standing.json"));
    await page.getByRole("combobox", { name: "Point" }).selectOption({ label: "R wrist" });
    await page.getByRole("button", { name: /Dismiss: Imported/ }).click();
    const swap = page.getByRole("button", { name: "3D in the middle" });
    // Firefox in CI has no WebGL: then there is no 3D view to swap in.
    if (await page.getByText(/needs WebGL/).isVisible()) {
      await expect(swap).toBeDisabled();
    } else {
      await swap.click();
      await expect(page.getByRole("region", { name: "3D view" })).toBeVisible();
    }
    await expect(page.getByRole("group", { name: "Rotate bone" })).toBeVisible();
    await expectAccessible(page);
  });

  test("template library", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Add pose…" }).first().click();
    await expect(page.getByRole("dialog", { name: "Pose templates" }).getByRole("list")).toBeVisible();
    await expectAccessible(page, "[role=dialog]");
  });

  test("credits, import and close-tab dialogs", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "About" }).click();
    await expectAccessible(page, "[role=dialog]");
    await page.keyboard.press("Escape");

    await importFile(page, fixture("body-standing.json"));
    await importFile(page, fixture("body-standing.json"));
    await expect(page.getByRole("dialog", { name: "Import" })).toBeVisible();
    await expectAccessible(page, "[role=dialog]");
    await page.getByRole("button", { name: "Cancel" }).click();

    await page.getByRole("button", { name: "Close body-standing" }).click();
    await expect(page.getByRole("dialog", { name: "Close tab" })).toBeVisible();
    await expectAccessible(page, "[role=dialog]");
  });

  test("error notice", async ({ page }) => {
    await openApp(page);
    await page.getByLabel("Open a pose JSON, project file or reference image").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{nope"),
    });
    await expect(page.getByRole("alert")).toContainText("Invalid JSON");
    await expectAccessible(page);
  });

  test("every action is reachable by keyboard: add a template without a mouse", async ({ page }) => {
    await openApp(page);
    const addPose = page.getByRole("button", { name: "Add pose…" }).first();
    await addPose.focus();
    await page.keyboard.press("Enter");
    const search = page.getByRole("searchbox", { name: "Search" });
    await expect(search).toBeFocused();
    await search.fill("waving");
    await page.keyboard.press("Tab"); // source
    await page.keyboard.press("Tab"); // category
    await page.keyboard.press("Tab"); // add folder
    await page.keyboard.press("Tab"); // first template
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
    // Focus returns to where it was before the dialog.
    await expect(addPose).toBeFocused();
  });
});
