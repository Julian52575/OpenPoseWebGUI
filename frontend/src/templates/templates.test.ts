import { boundingBox } from "../model/geometry";
import { SET_LENGTHS } from "../model/skeleton";
import { SET_NAMES } from "../model/types";
import { COLLECTIONS } from "./credits";
import { CATEGORY_ORDER, filterTemplates, instantiateTemplate, loadTemplates } from "./templates";

describe("templates", () => {
  test("every bundled template is valid and credited", async () => {
    const all = await loadTemplates();
    expect(all.length).toBeGreaterThan(150);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    for (const t of all) {
      expect(COLLECTIONS[t.collection as keyof typeof COLLECTIONS]).toBeDefined();
      expect(CATEGORY_ORDER).toContain(t.category);
      for (const p of t.people) {
        for (const s of SET_NAMES) expect([0, SET_LENGTHS[s]]).toContain(p[s].length);
      }
    }
  });

  test("covers every built-in pose", async () => {
    const categories = new Set((await loadTemplates()).map((t) => t.category));
    for (const c of ["standing", "T-pose", "sitting", "walking", "running", "kneeling", "crouching", "arms raised", "waving"]) {
      expect(categories).toContain(c);
    }
  });

  test("leaves out offensive gestures", async () => {
    expect((await loadTemplates()).some((t) => t.name.includes("middle finger"))).toBe(false);
  });

  test("filters by name and category", async () => {
    const all = await loadTemplates();
    expect(filterTemplates(all, "", null)).toHaveLength(all.length);
    expect(filterTemplates(all, "WAV", null).map((t) => t.id)).toContain("authored-waving");
    expect(filterTemplates(all, "", "T-pose").every((t) => t.category === "T-pose")).toBe(true);
    expect(filterTemplates(all, "zzz", null)).toEqual([]);
  });

  test("instantiating fits and centres the pose, keeping hidden points hidden at the origin", async () => {
    const t = (await loadTemplates()).find((x) => x.id === "authored-waving")!;
    const people = instantiateTemplate(
      { ...t, people: [{ ...t.people[0], body: t.people[0].body.map((k, i) => (i === 17 ? { ...k, c: 0 } : k)) }] },
      { width: 1000, height: 1000 },
    );
    const box = boundingBox(people[0].body)!;
    expect(box.maxY - box.minY).toBeCloseTo(850);
    expect((box.minX + box.maxX) / 2).toBeCloseTo(500);
    expect(people[0].body[17]).toEqual({ x: 0, y: 0, z: 0, c: 0 });
    expect(people[0].id).toBeTruthy();
  });

  test("a template with nothing visible is returned as is", () => {
    const people = instantiateTemplate(
      {
        id: "x",
        name: "x",
        category: "standing",
        collection: "authored",
        canvas: { width: 1, height: 1 },
        people: [{ body: [{ x: 1, y: 1, z: 0, c: 0 }], leftHand: [], rightHand: [], face: [] }],
      },
      { width: 10, height: 10 },
    );
    expect(people[0].body[0].x).toBe(1);
  });
});
