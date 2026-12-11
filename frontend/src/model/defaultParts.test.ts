import { standingPerson } from "../test/fixtures";
import { createDefaultFace, createDefaultHand, createDefaultPart, FACE_TEMPLATE_LENGTH } from "./defaultParts";
import { hiddenPoint } from "./person";
import { BODY } from "./skeleton";

describe("default parts", () => {
  test("hands start at the wrist, along the forearm", () => {
    const p = standingPerson();
    const right = createDefaultHand(p, "rightHand");
    expect(right).toHaveLength(21);
    expect(right[0]).toMatchObject({ x: 190, y: 360, c: 1 });
    // The forearm points down, so do the fingers.
    expect(right[12].y).toBeGreaterThan(right[0].y + 20);
    const left = createDefaultPart(p, "leftHand");
    expect(left[0]).toMatchObject({ x: 322, y: 360 });
  });

  test("hands fall back to a body-scaled default when the elbow is hidden", () => {
    const p = standingPerson();
    p.body[BODY.rElbow] = hiddenPoint();
    const h = createDefaultHand(p, "rightHand");
    expect(h[0]).toMatchObject({ x: 190, y: 360 });
    expect(h[12].y).toBeGreaterThan(360);
  });

  test("the face sits on the nose, scaled to the eyes", () => {
    const p = standingPerson();
    const f = createDefaultFace(p);
    expect(f).toHaveLength(70);
    expect(FACE_TEMPLATE_LENGTH).toBe(70);
    expect(f[30].x).toBeCloseTo(256);
    expect(f[30].y).toBeCloseTo(130);
    expect(f[68].x).toBeCloseTo(256 - 10);
    expect(f[69].x).toBeCloseTo(256 + 10);
    // jaw is below the eyes
    expect(f[8].y).toBeGreaterThan(f[68].y);
  });

  test("the face falls back to the ears, then to the body size", () => {
    const p = standingPerson();
    p.body[BODY.rEye] = hiddenPoint();
    expect(createDefaultFace(p)[69].x - createDefaultFace(p)[68].x).toBeCloseTo((0.8 * 44) / 1.9);
    p.body[BODY.rEar] = hiddenPoint();
    p.body[BODY.nose] = hiddenPoint();
    expect(createDefaultFace(p)[30]).toMatchObject({ x: 256, y: 190 });
  });
});
