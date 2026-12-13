import { hasPlace } from "./geometry";
import type { Camera3d, CanvasSize, Keypoint, Person, Vec3Like } from "./types";
import { DEFAULT_CAMERA, SET_NAMES } from "./types";

/**
 * The front camera's distance to the picture plane (z = 0), in canvas pixels,
 * which is also its focal length: from there a point at depth 0 sits exactly
 * where the 2D canvas draws it.
 */
export const FOCAL = DEFAULT_CAMERA.distance;

type V3 = [number, number, number];

/** Below this the camera counts as the front one (angles in radians, lengths in pixels). */
const FRONT_EPSILON = 1e-3;

const ORIGIN: Vec3Like = { x: 0, y: 0, z: 0 };
export const targetOf = (c: Camera3d): Vec3Like => c.target ?? ORIGIN;

export function isFrontView(c: Camera3d): boolean {
  const t = targetOf(c);
  return (
    Math.abs(c.yaw) < FRONT_EPSILON &&
    Math.abs(c.pitch) < FRONT_EPSILON &&
    Math.abs(c.distance - FOCAL) < FRONT_EPSILON &&
    Math.hypot(t.x, t.y, t.z) < FRONT_EPSILON
  );
}

/** Vertical field of view, in degrees, that makes the 3D view frame the canvas exactly. */
export const fieldOfView = (size: CanvasSize): number => (2 * Math.atan(size.height / 2 / FOCAL) * 180) / Math.PI;

/** Camera position relative to its target, in scene units (y up). */
export function cameraOffset(c: Pick<Camera3d, "yaw" | "pitch" | "distance">): V3 {
  return [
    c.distance * Math.sin(c.yaw) * Math.cos(c.pitch),
    c.distance * Math.sin(c.pitch),
    c.distance * Math.cos(c.yaw) * Math.cos(c.pitch),
  ];
}

/**
 * Axes of a camera orbiting its target, as three.js lookAt builds them: right,
 * up, and back (from the target towards the camera), in world units where y is up.
 */
export function viewBasis({ yaw, pitch }: Pick<Camera3d, "yaw" | "pitch">): [V3, V3, V3] {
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

/** Points closer to the front camera than this are kept just in front of it. */
const NEAREST = 1;
const shrink = (z: number) => Math.max(NEAREST, FOCAL - z) / FOCAL;

/**
 * A pose point in the 3D scene: centred on the canvas, y up, z towards the
 * viewer, and placed so the front camera sees it exactly where the canvas
 * draws it (a nearer point is drawn larger, so it is smaller in the scene).
 */
export const world = (k: Pick<Keypoint, "x" | "y" | "z">, size: CanvasSize): V3 => {
  const s = shrink(k.z);
  return [(k.x - size.width / 2) * s, -(k.y - size.height / 2) * s, k.z];
};

/** The inverse of `world`. */
export const fromWorld = (v: Vec3Like, size: CanvasSize): Pick<Keypoint, "x" | "y" | "z"> => {
  const s = shrink(v.z);
  return { x: size.width / 2 + v.x / s, y: size.height / 2 - v.y / s, z: v.z };
};

/**
 * The scene as a camera sees it, in perspective, framed like the 3D view.
 * The new pose is what the front camera sees, so the pose keeps its 3D shape
 * and can be turned again. Hidden points turn too, so hands and faces stay
 * attached; those with no place stay at (0, 0). A point behind the camera
 * cannot be seen and is hidden.
 */
export function viewPeople(people: readonly Person[], camera: Camera3d, size: CanvasSize): Person[] {
  if (isFrontView(camera)) return [...people];
  const t = targetOf(camera);
  const o = cameraOffset(camera);
  const eye: V3 = [t.x + o[0], t.y + o[1], t.z + o[2]];
  const [r, u, b] = viewBasis(camera);
  const dot = (a: V3, v: V3) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
  const see = (k: Keypoint): Keypoint => {
    if (k.c <= 0 && !hasPlace(k)) return k;
    const w = world(k, size);
    const d: V3 = [w[0] - eye[0], w[1] - eye[1], w[2] - eye[2]];
    const depth = -dot(d, b);
    if (depth < NEAREST) return { ...k, c: 0 };
    const scale = FOCAL / depth;
    return {
      ...k,
      x: size.width / 2 + dot(d, r) * scale,
      y: size.height / 2 - dot(d, u) * scale,
      z: FOCAL - depth,
    };
  };
  return people.map((p) => ({ ...p, ...Object.fromEntries(SET_NAMES.map((s) => [s, p[s].map(see)])) }));
}

/** Degrees, rounded for display. */
export const degrees = (radians: number) => Math.round((radians * 180) / Math.PI);
