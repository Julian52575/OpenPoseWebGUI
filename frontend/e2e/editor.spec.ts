import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { exportedJson, fixture, importFile, openApp, readFixture } from "./helpers";

/** Screen position of a canvas point, from the canvas's own fit-to-view transform. */
async function screenPoint(page: Page, x: number, y: number, canvasW: number, canvasH: number) {
  const box = (await page.getByRole("application", { name: /Pose editor canvas/ }).boundingBox())!;
  const zoom = Math.min((box.width - 40) / canvasW, (box.height - 40) / canvasH);
  return {
    x: box.x + (box.width - canvasW * zoom) / 2 + x * zoom,
    y: box.y + (box.height - canvasH * zoom) / 2 + y * zoom,
  };
}

test("JSON round trip is lossless", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("two-people.json"));
  await expect(page.getByRole("button", { name: "Person 2" })).toBeVisible();
  const { name, data } = await exportedJson(page);
  // Named after the opened file.
  expect(name).toBe("two-people.json");
  expect(data).toEqual(JSON.parse(readFixture("two-people.json")));
});

test("normalized coordinates are converted, with a notice", async ({ page }) => {
  await openApp(page);
  const pose = JSON.parse(readFixture("body-standing.json"));
  const w = pose.canvas_width;
  const h = pose.canvas_height;
  pose.people[0].pose_keypoints_2d = pose.people[0].pose_keypoints_2d.map((v: number, i: number) =>
    i % 3 === 0 ? v / w : i % 3 === 1 ? v / h : v,
  );
  await page.getByLabel("Open a pose JSON, project file or reference image").setInputFiles({
    name: "norm.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(pose)),
  });
  await expect(page.getByRole("status").getByText(/normalized coordinates/)).toBeVisible();
  const { data } = await exportedJson(page);
  const original = JSON.parse(readFixture("body-standing.json")).people[0].pose_keypoints_2d;
  data.people[0].pose_keypoints_2d.forEach((v: number, i: number) => expect(v).toBeCloseTo(original[i], 6));
});

test("drag and drop a file onto the page", async ({ page }) => {
  await openApp(page);
  const text = readFixture("body-standing.json");
  const dataTransfer = await page.evaluateHandle((t) => {
    const dt = new DataTransfer();
    dt.items.add(new File([t], "pose.json", { type: "application/json" }));
    return dt;
  }, text);
  await page.dispatchEvent(".app", "dragover", { dataTransfer });
  await expect(page.getByText("Drop a pose JSON, project file or image")).toBeVisible();
  await page.dispatchEvent(".app", "drop", { dataTransfer });
  await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
});

test("drag a point with the mouse, then undo and redo", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
  const pose = JSON.parse(readFixture("body-standing.json"));
  const [nx, ny] = pose.people[0].pose_keypoints_2d;
  const from = await screenPoint(page, nx, ny, 768, 768);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 10, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("combobox", { name: "Point" })).toHaveValue("body:0");
  const moved = Number(await page.getByRole("spinbutton", { name: "x" }).inputValue());
  expect(moved).toBeGreaterThan(nx + 20);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByRole("spinbutton", { name: "x" })).toHaveValue(String(Math.round(nx * 100) / 100));
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(page.getByRole("spinbutton", { name: "x" })).toHaveValue(String(moved));
});

test("drag a bone to move the whole person, hands following", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("hands-shrug.json"));
  await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
  const before = (await exportedJson(page)).data.people[0];
  const k = before.pose_keypoints_2d;
  // Middle of the neck → right hip bone.
  const mid = await screenPoint(page, (k[3] + k[24]) / 2, (k[4] + k[25]) / 2, 512, 768);
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x - 40, mid.y, { steps: 5 });
  await page.mouse.up();
  const after = (await exportedJson(page)).data.people[0];
  expect(after.pose_keypoints_2d[0]).toBeLessThan(k[0] - 10);
  expect(after.hand_left_keypoints_2d[0] - before.hand_left_keypoints_2d[0]).toBeCloseTo(
    after.pose_keypoints_2d[0] - k[0],
    3,
  );
});

test("hand checkbox: a default hand appears and is exported", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  await page.getByRole("checkbox", { name: "Right hand" }).check();
  const { data } = await exportedJson(page);
  expect(data.people[0].hand_right_keypoints_2d).toHaveLength(63);
  await page.getByRole("checkbox", { name: "Right hand" }).uncheck();
  // Unticked parts are still exported.
  expect((await exportedJson(page)).data.people[0].hand_right_keypoints_2d).toHaveLength(63);
});

test("autosave survives a reload", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("two-people.json"));
  await page.getByRole("button", { name: "Person 2" }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Kept");
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByRole("button", { name: "Kept" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
});

test("project file keeps depth and reference image", async ({ page }) => {
  await openApp(page);
  await importFile(page, fixture("body-standing.json"));
  await page.getByRole("button", { name: "Person 1" }).click();
  await page.getByRole("combobox", { name: "Point" }).selectOption({ label: "Nose" });
  await page.getByRole("spinbutton", { name: "z" }).fill("77");
  await page.getByLabel("Reference image file").setInputFiles(fixture("body-standing.png"));
  await expect(page.getByRole("button", { name: "Fit canvas to image" })).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("body-standing.openpose-project.json");
  const project = JSON.parse(readFileSync(await file.path(), "utf8"));
  expect(project.people[0].body[0].z).toBe(77);
  expect(project.reference.dataUrl).toMatch(/^data:image\/png;base64,/);

  await page.getByRole("button", { name: "New scene" }).click();
  await page.getByRole("button", { name: "Clear and start again" }).click();
  await expect(page.getByText(/No one yet/)).toBeVisible();
  await page.getByLabel("Open a pose JSON, project file or reference image").setInputFiles({
    name: "pose.openpose-project.json",
    mimeType: "application/json",
    buffer: readFileSync(await file.path()),
  });
  await expect(page.getByRole("button", { name: "Person 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove image" })).toBeVisible();
});

test("the app makes no request outside its own origin", async ({ page }) => {
  const foreign: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4173/") && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) {
      foreign.push(r.url());
    }
  });
  await openApp(page);
  await page.getByRole("button", { name: "Add pose…" }).first().click();
  await page.getByRole("button", { name: /^waving\s*,/ }).click();
  await page.waitForTimeout(500);
  expect(foreign).toEqual([]);
});
