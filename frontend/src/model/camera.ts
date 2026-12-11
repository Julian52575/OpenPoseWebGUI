import { isVisible } from "./geometry";
import type { Keypoint, Person } from "./types";
import { SET_NAMES } from "./types";

export interface View {
  /** Radians around the vertical axis; 0 is the front camera, positive turns towards the pose's left. */
  yaw: number;
  /** Radians above the horizon. */
  pitch: number;
}

type V3 = [number, number, number];

/** Below this the view counts as the front camera (about 0.06°). */
const FRONT_EPSILON = 1e-3;

export const isFrontView = (v: View) => Math.abs(v.yaw) < FRONT_EPSILON && Math.abs(v.pitch) < FRONT_EPSILON;

/**
 * Axes of a camera orbiting the pose, as three.js lookAt builds them: right,
 * up, and back (from the pose towards the camera), in world units where y is up.
 */
export function viewBasis({ yaw, pitch }: View): [V3, V3, V3] {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  return [
    [cy, 0, -sy],
    [-sp * sy, cp, -sp * cy],
    [sy * cp, sp, cy * cp],
  ];
}

/**
 * The scene as a camera at `view` sees it, orthographically. Points turn
 * around the centre of every visible point, which therefore stays in place;
 * depth (z) turns with them, so a new pose can be turned again. The current
 * pose is the one the front camera sees. Hidden points are left alone.
 */
export function viewPeople(people: readonly Person[], view: View): Person[] {
  if (isFrontView(view)) return [...people];
  const visible = people.flatMap((p) => SET_NAMES.flatMap((s) => p[s].filter(isVisible)));
  if (visible.length === 0) return [...people];
  const n = visible.length;
  const c = visible.reduce((a, k) => [a[0] + k.x / n, a[1] + k.y / n, a[2] + k.z / n] as V3, [0, 0, 0] as V3);
  const [r, u, b] = viewBasis(view);
  const dot = (a: V3, v: V3) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
  const turn = (k: Keypoint): Keypoint => {
    if (!isVisible(k)) return k;
    // Pixel y points down, world y up.
    const p: V3 = [k.x - c[0], c[1] - k.y, k.z - c[2]];
    return { ...k, x: c[0] + dot(p, r), y: c[1] - dot(p, u), z: c[2] + dot(p, b) };
  };
  return people.map((p) => ({ ...p, ...Object.fromEntries(SET_NAMES.map((s) => [s, p[s].map(turn)])) }));
}

/** Degrees, rounded for display. */
export const degrees = (radians: number) => Math.round((radians * 180) / Math.PI);

