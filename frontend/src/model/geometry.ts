import { BODY, BODY_MIRROR, FACE_MIRROR } from "./skeleton";
import type { Keypoint, Person } from "./types";
import { SET_NAMES } from "./types";

export interface Vec2 {
  x: number;
  y: number;
}
export interface Vec3 extends Vec2 {
  z: number;
}

export const isVisible = (p: Keypoint): boolean => p.c > 0;

/**
 * A point hidden by the user keeps its place; one imported hidden sits at
 * (0, 0) and has no place worth showing.
 */
export const hasPlace = (k: Keypoint): boolean => k.x !== 0 || k.y !== 0;

export function allPoints(person: Person): Keypoint[] {
  return SET_NAMES.flatMap((s) => person[s]);
}

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Bounding box of the visible points, or null if none is visible. */
export function boundingBox(points: readonly Keypoint[]): Box | null {
  const v = points.filter(isVisible);
  if (v.length === 0) return null;
  return {
    minX: Math.min(...v.map((p) => p.x)),
    minY: Math.min(...v.map((p) => p.y)),
    maxX: Math.max(...v.map((p) => p.x)),
    maxY: Math.max(...v.map((p) => p.y)),
  };
}

export function personBox(person: Person): Box | null {
  return boundingBox(allPoints(person));
}

export function boxCenter(b: Box): Vec2 {
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}

export function personCenter(person: Person): Vec2 {
  const b = personBox(person);
  return b ? boxCenter(b) : { x: 0, y: 0 };
}

/**
 * Mean of the visible points: unlike the box centre, rotating, scaling or
 * mirroring about it leaves it in place, so +15° then −15° is a no-op.
 */
export function personCentroid(person: Person): Vec2 {
  const v = allPoints(person).filter(isVisible);
  if (v.length === 0) return { x: 0, y: 0 };
  return { x: v.reduce((a, p) => a + p.x, 0) / v.length, y: v.reduce((a, p) => a + p.y, 0) / v.length };
}

/** Applies `f` to every point of every set; hidden points move too, so showing them again stays consistent. */
export function mapPoints(person: Person, f: (p: Keypoint) => Keypoint): Person {
  const out = { ...person };
  for (const s of SET_NAMES) out[s] = person[s].map(f);
  return out;
}

export const translatePoints = (pts: Keypoint[], dx: number, dy: number, dz = 0): Keypoint[] =>
  pts.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy, z: p.z + dz }));

export function translatePerson(person: Person, dx: number, dy: number): Person {
  return mapPoints(person, (p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
}

export function rotatePoint<P extends Vec2>(p: P, center: Vec2, radians: number): P {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { ...p, x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

export function rotatePerson(person: Person, radians: number, center = personCentroid(person)): Person {
  return mapPoints(person, (p) => rotatePoint(p, center, radians));
}

/** Scales x, y and depth together so the 3D shape keeps its proportions. */
export function scalePerson(person: Person, factor: number, center = personCentroid(person)): Person {
  return mapPoints(person, (p) => ({
    ...p,
    x: center.x + (p.x - center.x) * factor,
    y: center.y + (p.y - center.y) * factor,
    z: p.z * factor,
  }));
}

/** Mirrors left↔right about the person's vertical axis, swapping left and right points and hands. */
export function mirrorPerson(person: Person, axisX = personCentroid(person).x): Person {
  const flip = (p: Keypoint): Keypoint => ({ ...p, x: 2 * axisX - p.x });
  const remap = (pts: Keypoint[], map: readonly number[]) => (pts.length ? map.map((i) => flip(pts[i])) : []);
  return {
    ...person,
    body: remap(person.body, BODY_MIRROR),
    face: remap(person.face, FACE_MIRROR),
    leftHand: person.rightHand.map(flip),
    rightHand: person.leftHand.map(flip),
    editParts: {
      face: person.editParts.face,
      leftHand: person.editParts.rightHand,
      rightHand: person.editParts.leftHand,
    },
  };
}

/**
 * Turns the person around without moving a point: left and right labels swap
 * (hands, eyes, ears, face included). OpenPose tells front from back only by
 * which side the right shoulder is on, so this flips front ↔ back.
 */
export function turnAround(person: Person): Person {
  const remap = (pts: Keypoint[], map: readonly number[]) => (pts.length ? map.map((i) => ({ ...pts[i] })) : []);
  return {
    ...person,
    body: remap(person.body, BODY_MIRROR),
    face: remap(person.face, FACE_MIRROR),
    leftHand: person.rightHand.map((k) => ({ ...k })),
    rightHand: person.leftHand.map((k) => ({ ...k })),
    editParts: { face: person.editParts.face, leftHand: person.editParts.rightHand, rightHand: person.editParts.leftHand },
  };
}

export type FacingSide = "front" | "back" | "side" | "unknown";

/** Whether the person faces the camera, from the torso normal (depth included). */
export function facingSide(person: Person): FacingSide {
  const f = facingDirection(person);
  if (!f) return "unknown";
  // Below ~73° from the view axis counts as front or back.
  if (Math.abs(f.direction.z) < 0.3) return "side";
  return f.direction.z > 0 ? "front" : "back";
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const mid = (a: Vec3, b: Vec3): Vec3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

/** Canvas pixels (y down) to the 3D preview's frame: x right, y up, z towards the viewer. */
export const toWorld = (p: Keypoint): Vec3 => ({ x: p.x, y: -p.y, z: p.z });

export interface Facing {
  origin: Vec3;
  direction: Vec3;
}

/**
 * Chest position and unit normal of the plane through both shoulders and hips,
 * in world coordinates. Null when one of the four points is hidden.
 */
export function facingDirection(person: Person): Facing | null {
  const ids = [BODY.rShoulder, BODY.lShoulder, BODY.rHip, BODY.lHip];
  if (ids.some((i) => !isVisible(person.body[i]))) return null;
  const [rs, ls, rh, lh] = ids.map((i) => toWorld(person.body[i]));
  const shoulders = mid(rs, ls);
  const hips = mid(rh, lh);
  // Averaging the two diagonals' cross product tolerates a twisted torso.
  const n = cross(sub(lh, rs), sub(ls, rh));
  const alt = cross(sub(hips, shoulders), sub(ls, rs));
  const sum = { x: n.x + alt.x, y: n.y + alt.y, z: n.z + alt.z };
  const len = Math.hypot(sum.x, sum.y, sum.z);
  if (len < 1e-9) return null;
  return {
    origin: mid(shoulders, mid(shoulders, hips)),
    direction: { x: sum.x / len, y: sum.y / len, z: sum.z / len },
  };
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Distance from `p` to the segment a-b. */
export function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
