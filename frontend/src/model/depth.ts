import { isVisible } from "./geometry";
import { BODY } from "./skeleton";
import type { Keypoint, Person } from "./types";

/**
 * Typical adult body lengths, as fractions of the neck-to-mid-hip length
 * (anthropometric averages: torso ~52 cm, upper arm ~30 cm, thigh ~45 cm…).
 */
export const PROPORTIONS = {
  torso: 1,
  shoulderWidth: 0.74,
  hipWidth: 0.34,
  upperArm: 0.58,
  forearm: 0.5,
  thigh: 0.87,
  shin: 0.83,
  neckToNose: 0.38,
  /** How far behind the nose the eyes and ears are. */
  eyeDepth: 0.05,
  earDepth: 0.2,
} as const;

type Bone = [parent: number, child: number, length: number, forward: 1 | -1];

/**
 * Limbs and which way they are assumed to point when foreshortened: arms
 * reach forward, knees come forward, shins go back. A flat picture cannot
 * tell, and these suit most poses (sitting, reaching, walking, kneeling).
 */
const LIMBS: Bone[] = [
  [BODY.rShoulder, BODY.rElbow, PROPORTIONS.upperArm, 1],
  [BODY.rElbow, BODY.rWrist, PROPORTIONS.forearm, 1],
  [BODY.lShoulder, BODY.lElbow, PROPORTIONS.upperArm, 1],
  [BODY.lElbow, BODY.lWrist, PROPORTIONS.forearm, 1],
  [BODY.rHip, BODY.rKnee, PROPORTIONS.thigh, 1],
  [BODY.rKnee, BODY.rAnkle, PROPORTIONS.shin, -1],
  [BODY.lHip, BODY.lKnee, PROPORTIONS.thigh, 1],
  [BODY.lKnee, BODY.lAnkle, PROPORTIONS.shin, -1],
];

const dist = (a: Keypoint, b: Keypoint) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Keypoint, b: Keypoint): Keypoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: 0, c: 1 });
/** Depth a bone of true length `full` needs to look `seen` long. */
const hidden = (full: number, seen: number) => Math.sqrt(Math.max(0, full * full - seen * seen));
const round = (z: number) => Math.round(z * 100) / 100 || 0;

/**
 * Pixels per torso length. Projection only shortens bones, so the least
 * foreshortened bone gives the best estimate: the largest ratio wins.
 */
function bodyScale(b: Keypoint[]): number {
  const v = (i: number) => isVisible(b[i]);
  const ratios: number[] = [];
  if (v(BODY.neck) && v(BODY.rHip) && v(BODY.lHip)) ratios.push(dist(b[BODY.neck], mid(b[BODY.rHip], b[BODY.lHip])));
  if (v(BODY.rShoulder) && v(BODY.lShoulder)) ratios.push(dist(b[BODY.rShoulder], b[BODY.lShoulder]) / PROPORTIONS.shoulderWidth);
  for (const [p, c, len] of LIMBS) if (v(p) && v(c)) ratios.push(dist(b[p], b[c]) / len);
  return Math.max(0, ...ratios);
}

/**
 * Guesses every body point's depth from how foreshortened its bones look,
 * using typical proportions. The neck is at depth 0. Hands and face move in
 * depth with their wrist and nose. Null when the neck is hidden or nothing
 * gives a size.
 */
export function estimateDepth(person: Person): Person | null {
  const b = person.body;
  const v = (i: number) => isVisible(b[i]);
  const s = bodyScale(b);
  if (!v(BODY.neck) || s <= 0) return null;
  const neck = b[BODY.neck];
  // OpenPose tells the facing from the labels: a front view has the right shoulder on the image's left.
  const facing = v(BODY.rShoulder) && v(BODY.lShoulder) && b[BODY.rShoulder].x > b[BODY.lShoulder].x ? -1 : 1;
  const z = new Map<number, number>([[BODY.neck, 0]]);

  // Shoulders turn away on the side the nose turned to.
  if (v(BODY.rShoulder) && v(BODY.lShoulder)) {
    const twist = hidden(PROPORTIONS.shoulderWidth * s, dist(b[BODY.rShoulder], b[BODY.lShoulder])) / 2;
    const turn = v(BODY.nose) ? b[BODY.nose].x - neck.x : 0;
    const rightSide = Math.sign(b[BODY.rShoulder].x - neck.x);
    const rz = Math.abs(turn) < 0.05 * s ? 0 : Math.sign(turn) === rightSide ? -twist : twist;
    z.set(BODY.rShoulder, rz);
    z.set(BODY.lShoulder, -rz);
  } else {
    z.set(BODY.rShoulder, 0);
    z.set(BODY.lShoulder, 0);
  }

  // Hips follow the shoulders' twist; a short torso leans, top towards the camera.
  if (v(BODY.rHip) && v(BODY.lHip)) {
    const lean = hidden(PROPORTIONS.torso * s, dist(neck, mid(b[BODY.rHip], b[BODY.lHip])));
    const twist = (z.get(BODY.rShoulder)! * PROPORTIONS.hipWidth) / PROPORTIONS.shoulderWidth;
    z.set(BODY.rHip, -facing * lean + twist);
    z.set(BODY.lHip, -facing * lean - twist);
  } else {
    z.set(BODY.rHip, 0);
    z.set(BODY.lHip, 0);
  }

  for (const [p, c, len, forward] of LIMBS) {
    const base = z.get(p) ?? 0;
    z.set(c, v(p) && v(c) ? base + facing * forward * hidden(len * s, dist(b[p], b[c])) : base);
  }

  const nose = v(BODY.nose) ? facing * hidden(PROPORTIONS.neckToNose * s, dist(neck, b[BODY.nose])) : 0;
  z.set(BODY.nose, nose);
  for (const eye of [BODY.rEye, BODY.lEye]) z.set(eye, nose - facing * PROPORTIONS.eyeDepth * s);
  for (const ear of [BODY.rEar, BODY.lEar]) z.set(ear, nose - facing * PROPORTIONS.earDepth * s);

  const body = b.map((k, i) => (isVisible(k) ? { ...k, z: round(z.get(i) ?? 0) } : k));
  const shift = (points: Keypoint[], anchor: number) => {
    const dz = body[anchor].z - b[anchor].z;
    return points.map((k) => (isVisible(k) ? { ...k, z: round(k.z + dz) } : k));
  };
  return {
    ...person,
    body,
    rightHand: shift(person.rightHand, BODY.rWrist),
    leftHand: shift(person.leftHand, BODY.lWrist),
    face: shift(person.face, BODY.nose),
  };
}
