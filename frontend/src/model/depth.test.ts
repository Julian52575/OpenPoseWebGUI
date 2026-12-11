import { estimateDepth, PROPORTIONS as P } from "./depth";
import { turnAround } from "./geometry";
import { hiddenPoint } from "./person";
import { BODY } from "./skeleton";
import { kp, standingPerson } from "../test/fixtures";
import type { Keypoint } from "./types";

const S = 100;
const k3 = (x: number, y: number, z: number): Keypoint => ({ x, y, z, c: 1 });
const reach = (len: number, dy: number) => Math.sqrt((len * S) ** 2 - dy ** 2);

/** A front-facing figure with exact proportions: right arm reaching forward, right knee raised. */
function truth(): Keypoint[] {
  const b: Keypoint[] = Array.from({ length: 18 }, () => k3(0, 0, 0));
  const half = (P.shoulderWidth * S) / 2;
  const hip = (P.hipWidth * S) / 2;
  b[BODY.neck] = k3(256, 150, 0);
  b[BODY.rShoulder] = k3(256 - half, 150, 0);
  b[BODY.lShoulder] = k3(256 + half, 150, 0);
  b[BODY.rHip] = k3(256 - hip, 250, 0);
  b[BODY.lHip] = k3(256 + hip, 250, 0);
  const re = reach(P.upperArm, 30);
  b[BODY.rElbow] = k3(256 - half, 180, re);
  b[BODY.rWrist] = k3(256 - half, 220, re + reach(P.forearm, 40));
  b[BODY.lElbow] = k3(256 + half, 150 + P.upperArm * S, 0);
  b[BODY.lWrist] = k3(256 + half, 150 + (P.upperArm + P.forearm) * S, 0);
  const rk = reach(P.thigh, 40);
  b[BODY.rKnee] = k3(256 - hip, 290, rk);
  b[BODY.rAnkle] = k3(256 - hip, 370, rk - reach(P.shin, 80));
  b[BODY.lKnee] = k3(256 + hip, 250 + P.thigh * S, 0);
  b[BODY.lAnkle] = k3(256 + hip, 250 + (P.thigh + P.shin) * S, 0);
  const nz = reach(P.neckToNose, 30);
  b[BODY.nose] = k3(256, 120, nz);
  b[BODY.rEye] = k3(250, 115, nz - P.eyeDepth * S);
  b[BODY.lEye] = k3(262, 115, nz - P.eyeDepth * S);
  b[BODY.rEar] = k3(244, 118, nz - P.earDepth * S);
  b[BODY.lEar] = k3(268, 118, nz - P.earDepth * S);
  return b;
}
const flatten = (b: Keypoint[]) => b.map((k) => ({ ...k, z: 0 }));

describe("estimateDepth", () => {
  test("recovers the depth of a pose drawn with typical proportions", () => {
    const real = truth();
    const guess = estimateDepth(standingPerson({ body: flatten(real) }))!;
    guess.body.forEach((k, i) => expect(k.z).toBeCloseTo(real[i].z, 1));
    expect(guess.body[BODY.rWrist].z).toBeGreaterThan(50);
  });

  test("a person facing away reaches forward away from the camera", () => {
    const away = turnAround(standingPerson({ body: flatten(truth()) }));
    const guess = estimateDepth(away)!;
    // Labels swapped: the reaching arm is now the left one, and forward is −z.
    expect(guess.body[BODY.lWrist].z).toBeCloseTo(-truth()[BODY.rWrist].z, 1);
    expect(guess.body[BODY.nose].z).toBeLessThan(0);
  });

  test("narrow shoulders turn away on the side the nose turned to", () => {
    const b = flatten(truth());
    // Narrower shoulders, arms moved in with them so their lengths stay true.
    for (const i of [BODY.rShoulder, BODY.rElbow, BODY.rWrist]) b[i] = { ...b[i], x: b[i].x + 7 };
    for (const i of [BODY.lShoulder, BODY.lElbow, BODY.lWrist]) b[i] = { ...b[i], x: b[i].x - 7 };
    b[BODY.nose] = { ...b[BODY.nose], x: 240 };
    const twist = Math.sqrt((P.shoulderWidth * S) ** 2 - 60 ** 2) / 2;
    const guess = estimateDepth(standingPerson({ body: b }))!;
    expect(guess.body[BODY.rShoulder].z).toBeCloseTo(-twist, 1);
    expect(guess.body[BODY.lShoulder].z).toBeCloseTo(twist, 1);
    expect(guess.body[BODY.rHip].z).toBeLessThan(0);
    b[BODY.nose] = { ...b[BODY.nose], x: 272 };
    expect(estimateDepth(standingPerson({ body: b }))!.body[BODY.rShoulder].z).toBeCloseTo(twist, 1);
    // No clear turn of the head: no twist.
    b[BODY.nose] = hiddenPoint();
    expect(estimateDepth(standingPerson({ body: b }))!.body[BODY.rShoulder].z).toBe(0);
  });

  test("hands and face move with their wrist and nose; hidden points stay", () => {
    const b = flatten(truth());
    b[BODY.lAnkle] = hiddenPoint();
    const p = standingPerson({ body: b, rightHand: [k3(219, 230, 5), hiddenPoint()], face: [kp(256, 120)] });
    const guess = estimateDepth(p)!;
    expect(guess.rightHand[0].z).toBeCloseTo(5 + guess.body[BODY.rWrist].z, 1);
    expect(guess.rightHand[1]).toEqual(hiddenPoint());
    expect(guess.face[0].z).toBeCloseTo(guess.body[BODY.nose].z, 1);
    expect(guess.body[BODY.lAnkle]).toBe(b[BODY.lAnkle]);
  });

  test("needs a neck and something to measure", () => {
    const b = flatten(truth());
    b[BODY.neck] = hiddenPoint();
    expect(estimateDepth(standingPerson({ body: b }))).toBeNull();
    const lone = standingPerson({ body: Array.from({ length: 18 }, (_, i) => (i === BODY.neck ? kp(1, 1) : hiddenPoint())) });
    expect(estimateDepth(lone)).toBeNull();
    // Missing hips and one shoulder: still a guess, from the limbs alone.
    const partial = flatten(truth());
    for (const i of [BODY.rHip, BODY.lHip, BODY.lShoulder]) partial[i] = hiddenPoint();
    expect(estimateDepth(standingPerson({ body: partial }))!.body[BODY.rShoulder].z).toBe(0);
  });
});
