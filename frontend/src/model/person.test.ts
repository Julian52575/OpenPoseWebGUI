import { kp, standingPerson } from "../test/fixtures";
import { personCenter } from "./geometry";
import { clonePerson, createPerson, hiddenPoint, nextPersonName, placeForShownPoint } from "./person";
import { BODY } from "./skeleton";

describe("person", () => {
  test("creates hidden bodies and unique ids", () => {
    const a = createPerson({ name: "A" });
    expect(a.body).toHaveLength(18);
    expect(a.body.every((k) => k.c === 0)).toBe(true);
    expect(createPerson({ name: "B" }).id).not.toBe(a.id);
    const c = clonePerson(a, "C");
    expect(c.id).not.toBe(a.id);
    expect(c.name).toBe("C");
  });

  test("next name skips taken ones", () => {
    expect(nextPersonName([])).toBe("Person 1");
    expect(nextPersonName([createPerson({ name: "Person 2" })])).toBe("Person 3");
  });

  test("a shown point goes back to its place, else next to a neighbour, else the centre", () => {
    const p = standingPerson();
    expect(placeForShownPoint(p, "body", 0)).toEqual({ x: 256, y: 130 });
    p.body[BODY.rElbow] = hiddenPoint();
    expect(placeForShownPoint(p, "body", BODY.rElbow)).toEqual({ x: 206 + 25, y: 194 + 25 });
    p.face = Array.from({ length: 70 }, hiddenPoint);
    p.face[4] = kp(100, 100);
    expect(placeForShownPoint(p, "face", 5)).toEqual({ x: 108, y: 108 });
    expect(placeForShownPoint(p, "face", 40)).toEqual(personCenter(p));
  });
});
