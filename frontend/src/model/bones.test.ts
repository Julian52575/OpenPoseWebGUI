import { kp, standingPerson } from "../test/fixtures";
import { createDefaultHand } from "./defaultParts";
import { canRotateBone, rotateAround, rotateBone } from "./bones";
import { BODY } from "./skeleton";

const quarter = Math.PI / 2;

describe("rotateAround", () => {
  test("turns about each canvas axis", () => {
    const pivot = kp(0, 0);
    const p = kp(10, 0);
    // z: in the picture plane; with y down, +90° takes +x to +y.
    expect(rotateAround(p, pivot, "z", quarter)).toMatchObject({ x: expect.closeTo(0), y: expect.closeTo(10) });
    // y: +x swings into depth.
    expect(rotateAround(p, pivot, "y", -quarter)).toMatchObject({ x: expect.closeTo(0), z: expect.closeTo(10) });
    expect(rotateAround(kp(0, 10), pivot, "x", quarter)).toMatchObject({ y: expect.closeTo(0), z: expect.closeTo(10) });
    expect(rotateAround(p, pivot, "x", quarter)).toEqual(p);
  });
});

describe("rotateBone", () => {
  test("turns the forearm about the elbow, carrying the hand, leaving the rest", () => {
    const p = standingPerson();
    p.rightHand = createDefaultHand(p, "rightHand");
    const out = rotateBone(p, "body", BODY.rWrist, "y", quarter);
    const elbow = p.body[BODY.rElbow];
    const wrist = out.body[BODY.rWrist];
    expect(out.body[BODY.rElbow]).toEqual(elbow);
    expect(out.body[BODY.rShoulder]).toEqual(p.body[BODY.rShoulder]);
    // Forearm length is kept, and now it points into depth.
    const len = (a: typeof wrist, b: typeof wrist) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    expect(len(wrist, elbow)).toBeCloseTo(len(p.body[BODY.rWrist], elbow));
    expect(wrist.z).not.toBeCloseTo(0);
    expect(len(out.rightHand[0], wrist)).toBeCloseTo(len(p.rightHand[0], p.body[BODY.rWrist]));
    expect(out.leftHand).toBe(p.leftHand);
  });

  test("turning the upper arm moves the whole arm about the shoulder", () => {
    const p = standingPerson();
    const out = rotateBone(p, "body", BODY.rElbow, "z", quarter);
    expect(out.body[BODY.rShoulder]).toEqual(p.body[BODY.rShoulder]);
    expect(out.body[BODY.rElbow]).not.toEqual(p.body[BODY.rElbow]);
    expect(out.body[BODY.rWrist]).not.toEqual(p.body[BODY.rWrist]);
    expect(out.body[BODY.lWrist]).toEqual(p.body[BODY.lWrist]);
  });

  test("the neck, having no parent, turns the whole body about itself", () => {
    const p = standingPerson();
    const out = rotateBone(p, "body", BODY.neck, "z", Math.PI);
    expect(out.body[BODY.neck]).toEqual(p.body[BODY.neck]);
    expect(out.body[BODY.nose].y).toBeCloseTo(2 * p.body[BODY.neck].y - p.body[BODY.nose].y);
  });

  test("a hand turns about its own joints; face points are not bones", () => {
    const p = standingPerson();
    p.leftHand = createDefaultHand(p, "leftHand");
    const out = rotateBone(p, "leftHand", 3, "z", quarter);
    expect(out.leftHand[2]).toEqual(p.leftHand[2]);
    expect(out.leftHand[4]).not.toEqual(p.leftHand[4]);
    expect(out.leftHand[8]).toEqual(p.leftHand[8]);
    expect(canRotateBone("face")).toBe(false);
    expect(rotateBone(p, "face", 0, "z", quarter)).toBe(p);
  });
});
