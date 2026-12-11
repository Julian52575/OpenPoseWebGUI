import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const fixture = (name: string) =>
  fileURLToPath(new URL(`../src/render/__fixtures__/${name}`, import.meta.url));

export const readFixture = (name: string) => readFileSync(fixture(name), "utf8");

/** WCAG 2.2 A/AA plus axe best practices, colour contrast included. */
export async function expectAccessible(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
    "wcag22aa",
    "best-practice",
  ]);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  expect(violations.map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual(
    [],
  );
}

export async function openApp(page: Page) {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
}

export async function importFile(page: Page, path: string) {
  await page.getByLabel("Open a pose JSON, project file or reference image").setInputFiles(path);
}

/** Scene state, read through the autosave-independent UI: the JSON export. */
export async function exportedJson(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON", exact: true }).click();
  const file = await download;
  const path = await file.path();
  return { name: file.suggestedFilename(), data: JSON.parse(readFileSync(path, "utf8")) };
}
