import { distance, isVisible, rotatePoint, type Vec2 } from "./geometry";
import { BODY } from "./skeleton";
import type { Keypoint, PartName, Person } from "./types";

type Pt = readonly [number, number];

/**
 * Hands of the "shrug with open palms" pose (ComfyUI-OpenPose-Studio
 * `gestures`, MIT, © 2026 andreszs), with the elbow and wrist they hang from.
 */
const SHRUG = {
  rightHand: {
    elbow: [169, 422],
    wrist: [77, 385],
    points: [
      [71, 383], [66, 373], [57, 366], [50, 362], [44, 360], [44, 375], [32, 369], [24, 364], [19, 360], [43, 377],
      [33, 375], [21, 369], [15, 364], [42, 381], [33, 380], [20, 374], [13, 370], [43, 385], [38, 384], [29, 382],
      [24, 380],
    ],
  },
  leftHand: {
    elbow: [330, 424],
    wrist: [417, 387],
    points: [
      [424, 386], [427, 380], [434, 374], [441, 370], [447, 367], [454, 376], [464, 372], [474, 367], [479, 363],
      [453, 379], [464, 377], [474, 372], [481, 367], [455, 383], [465, 380], [479, 374], [483, 371], [460, 385],
      [470, 382], [477, 380], [481, 377],
    ],
  },
} satisfies Record<"leftHand" | "rightHand", { elbow: Pt; wrist: Pt; points: Pt[] }>;

/** Extra spread of each finger away from the middle finger. */
const FINGER_SPREAD = 0.25;

/**
 * Hand template in the forearm's frame: origin at the hand's wrist point,
 * +x along elbow→wrist, unit = forearm length.
 */
function handTemplate(side: "leftHand" | "rightHand"): Vec2[] {
  const { elbow, wrist, points } = SHRUG[side];
  const fx = wrist[0] - elbow[0];
  const fy = wrist[1] - elbow[1];
  const len = Math.hypot(fx, fy);
  const angle = Math.atan2(fy, fx);
  const origin = { x: points[0][0], y: points[0][1] };
  const local = points.map(([x, y]) => {
    const r = rotatePoint({ x: x - origin.x, y: y - origin.y }, { x: 0, y: 0 }, -angle);
    return { x: r.x / len, y: r.y / len };
  });
  // Middle finger base (9) sets the reference direction for the spread.
  const ref = Math.atan2(local[9].y, local[9].x);
  return local.map((p, i) => {
    if (i === 0) return p;
    const finger = Math.floor((i - 1) / 4);
    const base = local[1 + finger * 4];
    const delta = (Math.atan2(base.y, base.x) - ref) * FINGER_SPREAD;
    return rotatePoint(p, { x: 0, y: 0 }, delta);
  });
}

const HAND_TEMPLATES = { leftHand: handTemplate("leftHand"), rightHand: handTemplate("rightHand") };

/** Body-size estimate used when a needed point is hidden. */
function personScale(person: Person): number {
  const b = person.body;
  const pairs: [number, number, number][] = [
    [BODY.rShoulder, BODY.lShoulder, 1],
    [BODY.neck, BODY.nose, 1.2],
    [BODY.rHip, BODY.rKnee, 0.75],
  ];
  for (const [a, c, k] of pairs) {
    if (isVisible(b[a]) && isVisible(b[c])) return distance(b[a], b[c]) * k;
  }
  return 80;
}

const point = (x: number, y: number, z = 0): Keypoint => ({ x, y, z, c: 1 });

export function createDefaultHand(person: Person, side: "leftHand" | "rightHand"): Keypoint[] {
  const [ei, wi] = side === "rightHand" ? [BODY.rElbow, BODY.rWrist] : [BODY.lElbow, BODY.lWrist];
  const elbow = person.body[ei];
  const wrist = person.body[wi];
  let angle = Math.PI / 2;
  let len = personScale(person) * 0.6;
  if (isVisible(elbow) && isVisible(wrist) && distance(elbow, wrist) > 1) {
    angle = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x);
    len = distance(elbow, wrist);
  }
  const origin = isVisible(wrist) ? wrist : { x: 0, y: 0, z: 0, c: 0 };
  return HAND_TEMPLATES[side].map((p) => {
    const r = rotatePoint({ x: p.x * len, y: p.y * len }, { x: 0, y: 0 }, angle);
    return point(origin.x + r.x, origin.y + r.y, origin.z);
  });
}

/**
 * Neutral face, authored for this project. Units: eye-to-eye distance = 0.8,
 * origin at the nose tip (point 30), y down; image left is the person's right.
 */
const FACE_TEMPLATE: readonly Pt[] = (() => {
  const pts: Pt[] = [];
  // 0-16 jaw, from the right ear down round the chin to the left ear
  for (let i = 0; i <= 16; i++) {
    const t = (Math.PI * i) / 16;
    pts.push([-Math.cos(t) * 0.95, -0.3 + Math.sin(t) * 1.15]);
  }
  // 17-21 right brow, 22-26 left brow
  for (let i = 0; i < 5; i++) pts.push([-0.75 + i * 0.13, -0.68 - Math.sin((Math.PI * i) / 4) * 0.07]);
  for (let i = 0; i < 5; i++) pts.push([0.23 + i * 0.13, -0.68 - Math.sin((Math.PI * (4 - i)) / 4) * 0.07]);
  // 27-30 nose bridge, 31-35 nostrils
  for (let i = 0; i < 4; i++) pts.push([0, -0.45 + i * 0.15]);
  for (let i = 0; i < 5; i++) pts.push([-0.18 + i * 0.09, 0.12 + (i === 2 ? 0.03 : 0)]);
  // 36-41 right eye, 42-47 left eye
  const eye = (cx: number, outer: number): Pt[] => [
    [cx + outer * 0.15, -0.45],
    [cx + outer * 0.05, -0.5],
    [cx - outer * 0.05, -0.5],
    [cx - outer * 0.15, -0.45],
    [cx - outer * 0.05, -0.41],
    [cx + outer * 0.05, -0.41],
  ];
  pts.push(...eye(-0.4, -1));
  const left = eye(0.4, 1);
  // left eye starts at its inner corner
  pts.push(left[3], left[2], left[1], left[0], left[5], left[4]);
  // 48-59 outer lips, 60-67 inner lips: closed, neutral
  pts.push(
    [-0.33, 0.42], [-0.2, 0.37], [-0.08, 0.35], [0, 0.36], [0.08, 0.35], [0.2, 0.37],
    [0.33, 0.42], [0.2, 0.48], [0.08, 0.5], [0, 0.5], [-0.08, 0.5], [-0.2, 0.48],
    [-0.28, 0.42], [-0.1, 0.41], [0, 0.41], [0.1, 0.41],
    [0.28, 0.42], [0.1, 0.43], [0, 0.43], [-0.1, 0.43],
  );
  // 68-69 pupils
  pts.push([-0.4, -0.455], [0.4, -0.455]);
  return pts;
})();

export function createDefaultFace(person: Person): Keypoint[] {
  const b = person.body;
  const nose = isVisible(b[BODY.nose]) ? b[BODY.nose] : null;
  let unit = personScale(person) * 0.35;
  let angle = 0;
  if (isVisible(b[BODY.rEye]) && isVisible(b[BODY.lEye])) {
    unit = distance(b[BODY.rEye], b[BODY.lEye]) / 0.8;
    angle = Math.atan2(b[BODY.lEye].y - b[BODY.rEye].y, b[BODY.lEye].x - b[BODY.rEye].x);
  } else if (isVisible(b[BODY.rEar]) && isVisible(b[BODY.lEar])) {
    unit = distance(b[BODY.rEar], b[BODY.lEar]) / 1.9;
  }
  const origin = nose ?? b[BODY.neck];
  return FACE_TEMPLATE.map(([x, y]) => {
    const r = rotatePoint({ x: x * unit, y: y * unit }, { x: 0, y: 0 }, angle);
    return point(origin.x + r.x, origin.y + r.y, origin.z);
  });
}

export function createDefaultPart(person: Person, part: PartName): Keypoint[] {
  return part === "face" ? createDefaultFace(person) : createDefaultHand(person, part);
}

export const FACE_TEMPLATE_LENGTH = FACE_TEMPLATE.length;
