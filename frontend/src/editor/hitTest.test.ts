import { BODY } from "../model/skeleton";
import { createDefaultHand } from "../model/defaultParts";
import { standingPerson } from "../test/fixtures";
import { editableSets, hitTest, personHandles } from "./hitTest";

describe("hitTest", () => {
  test("finds the nearest point, then bones, then nothing", () => {
    const p = standingPerson();
    expect(hitTest([p], { x: 257, y: 131 }, 8, null)).toEqual({ kind: "point", personId: p.id, set: "body", index: 0 });
    expect(hitTest([p], { x: 256, y: 160 }, 8, null)).toEqual({ kind: "bone", personId: p.id });
    expect(hitTest([p], { x: 10, y: 10 }, 8, null)).toBeNull();
  });

  test("later people are on top", () => {
    const a = standingPerson();
    const b = standingPerson();
    expect(hitTest([a, b], { x: 256, y: 130 }, 8, null)).toMatchObject({ personId: b.id });
  });

  test("unticked parts cannot be picked", () => {
    const p = standingPerson();
    p.rightHand = createDefaultHand(p, "rightHand");
    const tip = p.rightHand[12];
    expect(editableSets(p)).toEqual(["body"]);
    expect(hitTest([p], tip, 2, null)).toBeNull();
    p.editParts.rightHand = true;
    expect(editableSets(p)).toEqual(["body", "rightHand"]);
    expect(hitTest([p], tip, 2, null)).toMatchObject({ kind: "point", set: "rightHand", index: 12 });
  });

  test("handles of the selected person come first", () => {
    const p = standingPerson();
    const h = personHandles(p, 10)!;
    expect(h.box).toEqual({ minX: 180, minY: 110, maxX: 332, maxY: 642 });
    expect(hitTest([p], h.rotate, 8, p.id)).toEqual({ kind: "rotate", personId: p.id });
    expect(hitTest([p], h.scale, 8, p.id)).toEqual({ kind: "scale", personId: p.id });
    expect(hitTest([p], h.rotate, 8, null)).toBeNull();
    const empty = { ...p, body: p.body.map((k) => ({ ...k, c: 0 })) };
    expect(personHandles(empty, 10)).toBeNull();
  });
});

describe("hidden points", () => {
  test("can be picked where they were left, after visible ones; never at (0, 0)", () => {
    const p = standingPerson();
    p.body[BODY.rElbow] = { ...p.body[BODY.rElbow], c: 0 };
    p.body[BODY.lElbow] = { x: 0, y: 0, z: 0, c: 0 };
    expect(hitTest([p], { x: 196, y: 280 }, 8, null)).toMatchObject({ kind: "point", index: BODY.rElbow });
    expect(hitTest([p], { x: 1, y: 1 }, 8, null)).toBeNull();
    const q = standingPerson();
    q.body[BODY.nose] = { ...q.body[BODY.nose], x: 256, y: 186, c: 0 };
    expect(hitTest([q], { x: 256, y: 187 }, 8, null)).toMatchObject({ index: BODY.neck });
  });
});
