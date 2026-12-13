import { BODY, BODY_LIMBS, HAND_EDGES } from "./skeleton";
import type { Keypoint, PartName, Person, SetName } from "./types";

export type Axis = "x" | "y" | "z";

/** Points a body point carries along: its hand or face. */
const CARRIED: Partial<Record<number, PartName>> = {
  [BODY.rWrist]: "rightHand",
  [BODY.lWrist]: "leftHand",
  [BODY.nose]: "face",
};

// BODY_LIMBS and HAND_EDGES list each bone as [parent, child].
const childrenOf = (edges: readonly (readonly [number, number])[], index: number): number[] =>
  edges.filter(([a]) => a === index).map(([, b]) => b);

const parentOf = (edges: readonly (readonly [number, number])[], index: number): number | undefined =>
  edges.find(([, b]) => b === index)?.[0];

function subtree(edges: readonly (readonly [number, number])[], index: number): number[] {
  return [index, ...childrenOf(edges, index).flatMap((c) => subtree(edges, c))];
}

/** Whether a point is the end of a bone the rotate tool can turn. */
export const canRotateBone = (set: SetName): boolean => set !== "face";

/** Rotates `p` about `pivot` around a canvas axis (x right, y down, z towards the viewer). */
export function rotateAround(p: Keypoint, pivot: Keypoint, axis: Axis, radians: number): Keypoint {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const d = { x: p.x - pivot.x, y: p.y - pivot.y, z: p.z - pivot.z };
  const [u, v]: [Axis, Axis] = axis === "x" ? ["y", "z"] : axis === "y" ? ["z", "x"] : ["x", "y"];
  const r = {
    ...d,
    [u]: d[u] * cos - d[v] * sin,
    [v]: d[u] * sin + d[v] * cos,
  };
  return { ...p, x: pivot.x + r.x, y: pivot.y + r.y, z: pivot.z + r.z };
}

/**
 * Turns the bone ending at a point, with everything hanging off it, about its
 * parent joint. A point without a parent (the neck, a hand's wrist) turns what
 * hangs off it about itself. Hidden points turn too, so showing them stays consistent.
 */
export function rotateBone(person: Person, set: SetName, index: number, axis: Axis, radians: number): Person {
  if (!canRotateBone(set) || !person[set][index]) return person;
  const edges = set === "body" ? BODY_LIMBS : HAND_EDGES;
  const pivot = person[set][parentOf(edges, index) ?? index];
  const moved = new Set(subtree(edges, index));
  const turn = (k: Keypoint) => rotateAround(k, pivot, axis, radians);
  const out: Person = {
    ...person,
    [set]: person[set].map((k, i) => (moved.has(i) ? turn(k) : k)),
  };
  if (set === "body") {
    for (const i of moved) {
      const part = CARRIED[i];
      if (part) out[part] = person[part].map(turn);
    }
  }
  return out;
}
