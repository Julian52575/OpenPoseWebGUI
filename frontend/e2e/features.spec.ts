import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expectAccessible, exportedJson, fixture, importFile, openApp, readFixture } from "./helpers";

/** Screen position of a canvas point, from the canvas's fit-to-view transform. */
async function screenPoint(page: Page, x: number, y: number, canvasW: number, canvasH: number) {
  const box = (await page.getByRole("application", { name: /Pose editor canvas/ }).boundingBox())!;
  const zoom = Math.min((box.width - 40) / canvasW, (box.height - 40) / canvasH);
  return {
    x: box.x + (box.width - canvasW * zoom) / 2 + x * zoom,
    y: box.y + (box.height - canvasH * zoom) / 2 + y * zoom,
  };
}

test("Shift+click selects several points; dragging one moves them all", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
  const k = JSON.parse(readFixture("body-standing.json")).people[0].pose_keypoints_2d;
  const at = (i: number) => screenPoint(page, k[i * 3], k[i * 3 + 1], 768, 768);
  const knee = await at(9);
  const ankle = await at(10);
  await page.mouse.click(knee.x, knee.y);
  await page.keyboard.down("Shift");
  await page.mouse.click(ankle.x, ankle.y);
  await page.keyboard.up("Shift");
  await expect(page.getByText("2 points selected")).toBeVisible();

  await page.mouse.move(ankle.x, ankle.y);
  await page.mouse.down();
  await page.mouse.move(ankle.x + 40, ankle.y, { steps: 6 });
  await page.mouse.up();
  const moved = (await exportedJson(page)).data.people[0].pose_keypoints_2d;
  const dx = moved[27] - k[27];
  expect(dx).toBeGreaterThan(20);
  expect(moved[30] - k[30]).toBeCloseTo(dx, 3);
  expect(moved[24]).toBeCloseTo(k[24], 3);

  // One undo step for the whole group drag.
  await page.keyboard.press("ControlOrMeta+z");
  const back = (await exportedJson(page)).data.people[0].pose_keypoints_2d;
  expect(back[27]).toBeCloseTo(k[27], 3);
  expect(back[30]).toBeCloseTo(k[30], 3);
});

test("turn around: front ↔ back without moving a point", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  await expect(page.getByText("Facing the camera: the AI draws the front.")).toBeVisible();
  const before = (await exportedJson(page)).data.people[0].pose_keypoints_2d;
  await page.getByRole("button", { name: "Turn around (front ↔ back)" }).click();
  await expect(page.getByText("Facing away: the AI draws the back.")).toBeVisible();
  const after = (await exportedJson(page)).data.people[0].pose_keypoints_2d;
  // R shoulder (2) now sits where L shoulder (5) was.
  expect(after.slice(6, 8)).toEqual(before.slice(15, 17));
  expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
});

test("the pose name names the downloads", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  const name = page.getByRole("textbox", { name: "Pose name" });
  await expect(name).toHaveValue("body-standing");
  await name.fill("hero");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PNG", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("hero.png");
  expect((await exportedJson(page)).name).toBe("hero.json");
});

test("a folder from the computer appears in the library and stays after a reload", async ({ page }, testInfo) => {
  const dir = testInfo.outputPath("My poses");
  mkdirSync(join(dir, "standing"), { recursive: true });
  writeFileSync(join(dir, "standing", "hero.json"), readFixture("body-standing.json"));
  writeFileSync(join(dir, "duo.json"), readFixture("two-people.json"));
  writeFileSync(join(dir, "notes.json"), "not json");
  writeFileSync(join(dir, "preview.png"), "");

  await openApp(page);
  await page.getByRole("button", { name: "Add pose…" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Pose templates" });
  await dialog.getByLabel("Folder of pose JSON files").setInputFiles(dir);
  await expect(dialog.getByText("2 poses")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("1 file was not a pose and skipped: notes.json");
  await expect(dialog.getByRole("combobox", { name: "Source" })).toHaveText(/Folder: My poses/);
  await expectAccessible(page, "[role=dialog]");

  await page.reload();
  await page.getByRole("button", { name: "Add pose…" }).first().click();
  await page.getByRole("combobox", { name: "Source" }).selectOption({ label: "Folder: My poses" });
  await page.getByRole("button", { name: /^duo\s*,/ }).click();
  await expect(page.getByRole("button", { name: "Person 2" })).toBeVisible();
});

test("side panels resize by dragging their border, down to the border alone", async ({ page }) => {
  await openApp(page);
  // By id: once collapsed it is hidden and has no accessible name.
  const scene = page.locator("#scene-panel");
  const border = page.getByRole("separator", { name: "Resize the scene panel" });
  const full = (await scene.boundingBox())!.width;
  const b = (await border.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x - 80, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
  expect((await scene.boundingBox())!.width).toBeCloseTo(full - 80 - b.width / 2, -1);

  // Wider than the default is refused; the minimum leaves only the border.
  const b2 = (await border.boundingBox())!;
  await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 400, b.y + b.height / 2, { steps: 5 });
  expect((await scene.boundingBox())!.width).toBeCloseTo(full, 0);
  await page.mouse.move(-500, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
  expect((await scene.boundingBox())?.width ?? 0).toBeLessThan(1);
  await expect(border).toBeVisible();
  await expect(page.getByRole("button", { name: "Load image…" })).not.toBeVisible();

  const right = page.getByRole("separator", { name: "Resize the properties panel" });
  await right.focus();
  await page.keyboard.press("Enter");
  await expectAccessible(page);
  await page.reload();
  await expect(page.getByRole("separator", { name: "Resize the properties panel" })).toHaveAttribute("aria-valuenow", "0");
  await page.getByRole("separator", { name: "Resize the properties panel" }).press("Enter");
  await expect(page.getByRole("heading", { name: "3D preview" })).toBeVisible();
});

test("tabs: several poses side by side, each kept after a reload", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  await page.getByRole("button", { name: "New scene" }).click();
  await importFile(page, fixture("two-people.json"));
  const tabs = page.getByRole("navigation", { name: "Open poses" });
  await expect(tabs.getByRole("button", { name: "two-people", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("button", { name: "Person 2" })).toBeVisible();
  // Opening a file over a pose offers a new tab.
  await importFile(page, fixture("hands-shrug.json"));
  await page.getByRole("button", { name: "Open in new tab" }).click();
  await expect(tabs.getByRole("button", { name: "hands-shrug", exact: true })).toHaveAttribute("aria-current", "true");
  await expectAccessible(page);

  await tabs.getByRole("button", { name: "body-standing", exact: true }).click();
  await expect(page.getByRole("button", { name: "Person 2" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Pose name" })).toHaveValue("body-standing");
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(tabs.getByRole("button", { name: /^(body-standing|two-people|hands-shrug)$/ })).toHaveCount(3);
  await expect(tabs.getByRole("button", { name: "body-standing", exact: true })).toHaveAttribute("aria-current", "true");
  await tabs.getByRole("button", { name: "two-people", exact: true }).click();
  await expect(page.getByRole("button", { name: "Person 2" })).toBeVisible();
});

test("camera: turn it, preview on the canvas, and re-render the pose from there", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  const before = (await exportedJson(page)).data.people[0].pose_keypoints_2d;
  const canvas = page.getByRole("application", { name: /Pose editor canvas/ });
  const front = await canvas.screenshot();
  const yaw = page.getByRole("slider", { name: "Turn around" });
  await yaw.focus();
  // Keyboard only: 180 steps of one degree, from the front to behind.
  await yaw.press("End");
  await expect(page.getByText("180°")).toBeVisible();
  expect((await canvas.screenshot()).equals(front)).toBe(false);
  // The preview changes nothing until re-rendered.
  expect((await exportedJson(page)).data.people[0].pose_keypoints_2d).toEqual(before);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Re-render from this camera" }).click();
  await expect(yaw).toHaveValue("0");
  const after = (await exportedJson(page)).data.people[0].pose_keypoints_2d;
  // Seen from behind: mirrored around the pose's centre, same heights.
  expect(after[1]).toBeCloseTo(before[1], 1);
  expect(after[0]).not.toBeCloseTo(before[0], 0);
  await page.getByRole("button", { name: "Person 1" }).click();
  await expect(page.getByText("Facing away: the AI draws the back.")).toBeVisible();

  await page.getByRole("button", { name: "Guess depth" }).click();
  await expect(page.getByText(/^Depth guessed for 1 person\./)).toBeVisible();
  await expectAccessible(page);
});
