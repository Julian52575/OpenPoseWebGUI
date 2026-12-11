import { kp, standingPerson } from "../test/fixtures";
import { boundingBox, distance, distanceToSegment, facingDirection, mapPoints, mirrorPerson, personCenter, personCentroid, rotatePerson, scalePerson, translatePerson, turnAround, facingSide } from "./geometry";
import { createPerson, hiddenPoint } from "./person";
import { BODY } from "./skeleton";

describe("geometry", () => {
  test("bounding box ignores hidden points", () => {
    expect(boundingBox([kp(1, 2), kp(5, 9), kp(100, 100, 0)])).toEqual({ minX: 1, minY: 2, maxX: 5, maxY: 9 });
    expect(boundingBox([kp(1, 1, 0)])).toBeNull();
  });

  test("translate, rotate and scale move every set", () => {
    const p = standingPerson({ leftHand: [kp(10, 10)] });
    const t = translatePerson(p, 5, -5);
    expect(t.body[0]).toMatchObject({ x: 261, y: 125 });
    expect(t.leftHand[0]).toMatchObject({ x: 15, y: 5 });

    const r = rotatePerson(p, Math.PI, { x: 0, y: 0 });
    expect(r.body[0].x).toBeCloseTo(-256);
    expect(r.body[0].y).toBeCloseTo(-130);

    const s = scalePerson({ ...p, body: p.body.map((k) => ({ ...k, z: 10 })) }, 2, { x: 0, y: 0 });
    expect(s.body[0]).toMatchObject({ x: 512, y: 260, z: 20 });
    expect(personCenter(createPerson({ name: "x" }))).toEqual({ x: 0, y: 0 });
    expect(personCentroid(createPerson({ name: "x" }))).toEqual({ x: 0, y: 0 });
    const there = rotatePerson(p, 0.3);
    const back = rotatePerson(there, -0.3);
    expect(back.body[0].x).toBeCloseTo(p.body[0].x);
    expect(personCentroid(scalePerson(p, 3)).y).toBeCloseTo(personCentroid(p).y);
  });

  test("mirror swaps sides, hands and edit flags", () => {
    const p = standingPerson({
      leftHand: [kp(300, 300)],
      rightHand: [],
      editParts: { leftHand: true, rightHand: false, face: false },
    });
    const m = mirrorPerson(p, 256);
    expect(m.body[BODY.rShoulder]).toMatchObject({ x: 512 - 306, y: 194 });
    expect(m.body[BODY.lShoulder]).toMatchObject({ x: 512 - 206, y: 194 });
    expect(m.rightHand).toEqual([kp(212, 300)]);
    expect(m.leftHand).toEqual([]);
    expect(m.editParts).toEqual({ leftHand: false, rightHand: true, face: false });
    expect(mirrorPerson(mirrorPerson(p, 256), 256).body).toEqual(p.body);
  });

  test("facing direction points at the viewer for a frontal pose", () => {
    const f = facingDirection(standingPerson())!;
    expect(f.direction.z).toBeCloseTo(1);
    expect(f.origin.y).toBeLessThan(-194);
    // Mirroring swaps the labels too, so the person still faces the viewer.
    expect(facingDirection(mirrorPerson(standingPerson()))!.direction.z).toBeCloseTo(1);
    // Flipping positions alone puts the right side on the image's right: seen from behind.
    const back = mapPoints(standingPerson(), (k) => ({ ...k, x: 512 - k.x }));
    expect(facingDirection(back)!.direction.z).toBeCloseTo(-1);
  });

  test("facing direction follows depth", () => {
    const p = standingPerson();
    // Right side pushed back: the person turns to their right (image left).
    p.body = p.body.map((k, i) => ({ ...k, z: [BODY.rShoulder, BODY.rHip].includes(i as 2 | 8) ? -100 : 0 }));
    const f = facingDirection(p)!;
    expect(f.direction.x).toBeLessThan(0);
    expect(f.direction.z).toBeGreaterThan(0);
  });

  test("facing direction needs shoulders and hips", () => {
    const p = standingPerson();
    p.body[BODY.lHip] = hiddenPoint();
    expect(facingDirection(p)).toBeNull();
    const flatLine = standingPerson();
    flatLine.body = flatLine.body.map((k) => ({ ...k, y: 0 }));
    expect(facingDirection(flatLine)).toBeNull();
  });

  test("distances", () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(distanceToSegment({ x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
  });

  test("turning around swaps labels, not positions, and flips front ↔ back", () => {
    const p = standingPerson({
      rightHand: [kp(1, 2)],
      face: Array.from({ length: 70 }, (_, i) => kp(i, i)),
      editParts: { leftHand: false, rightHand: true, face: true },
    });
    expect(facingSide(p)).toBe("front");
    const t = turnAround(p);
    expect(facingSide(t)).toBe("back");
    expect(t.body[BODY.rShoulder]).toEqual(p.body[BODY.lShoulder]);
    expect(t.body[BODY.nose]).toEqual(p.body[BODY.nose]);
    expect(t.leftHand).toEqual([kp(1, 2)]);
    expect(t.rightHand).toEqual([]);
    expect(t.face[0]).toEqual(p.face[16]);
    expect(t.editParts).toEqual({ leftHand: true, rightHand: false, face: true });
    const positions = (q: typeof p) => q.body.map((k) => `${k.x},${k.y}`).sort();
    expect(positions(t)).toEqual(positions(p));
    expect(turnAround(t).body).toEqual(p.body);
  });

  test("facing side: side view and unknown", () => {
    const side = standingPerson();
    side.body[BODY.rShoulder] = { ...side.body[BODY.rShoulder], x: 256, z: 50 };
    side.body[BODY.lShoulder] = { ...side.body[BODY.lShoulder], x: 256, z: -50 };
    side.body[BODY.rHip] = { ...side.body[BODY.rHip], x: 256, z: 30 };
    side.body[BODY.lHip] = { ...side.body[BODY.lHip], x: 256, z: -30 };
    expect(facingSide(side)).toBe("side");
    const p = standingPerson();
    p.body[BODY.rHip] = hiddenPoint();
    expect(facingSide(p)).toBe("unknown");
  });
});
