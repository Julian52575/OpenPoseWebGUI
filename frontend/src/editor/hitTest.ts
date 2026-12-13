import { distance, distanceToSegment, hasPlace, isVisible, personBox, type Box, type Vec2 } from "../model/geometry";
import { BODY_LIMBS, HAND_EDGES } from "../model/skeleton";
import type { PartName, Person, SetName } from "../model/types";
import { PART_NAMES } from "../model/types";

export type Hit =
  | { kind: "point"; personId: string; set: SetName; index: number }
  | { kind: "bone"; personId: string }
  | { kind: "rotate"; personId: string }
  | { kind: "scale"; personId: string };

/** Sets the user can see and pick: the body, and each ticked hand or face. */
export function editableSets(p: Person): SetName[] {
  return ["body", ...PART_NAMES.filter((part: PartName) => p.editParts[part] && p[part].length > 0)];
}

export interface Handles {
  box: Box;
  rotate: Vec2;
  scale: Vec2;
}

/** Selection box and handle positions of a person, `pad` canvas pixels around it. */
export function personHandles(p: Person, pad: number): Handles | null {
  const b = personBox({ ...p, ...Object.fromEntries(PART_NAMES.map((n) => [n, p.editParts[n] ? p[n] : []])) });
  if (!b) return null;
  const box = { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad };
  return {
    box,
    rotate: { x: (box.minX + box.maxX) / 2, y: box.minY - pad * 2.5 },
    scale: { x: box.maxX, y: box.maxY },
  };
}

/**
 * What lies under `at` (canvas pixels). `tolerance` is in canvas pixels.
 * Later people are drawn on top, so they are tested first.
 */
export function hitTest(people: readonly Person[], at: Vec2, tolerance: number, selectedId: string | null): Hit | null {
  const selected = people.find((p) => p.id === selectedId);
  if (selected) {
    const h = personHandles(selected, tolerance);
    if (h && distance(at, h.rotate) <= tolerance) return { kind: "rotate", personId: selected.id };
    if (h && distance(at, h.scale) <= tolerance) return { kind: "scale", personId: selected.id };
  }
  const order = [...people].reverse();
  // Hidden points are drawn faded and stay pickable, but visible ones win.
  for (const hidden of [false, true]) {
    const hit = nearestPoint(order, at, tolerance, hidden);
    if (hit) return hit;
  }
  for (const p of order) {
    for (const set of editableSets(p)) {
      const edges = set === "body" ? BODY_LIMBS : set === "face" ? [] : HAND_EDGES;
      for (const [a, b] of edges) {
        const pa = p[set][a];
        const pb = p[set][b];
        if (isVisible(pa) && isVisible(pb) && distanceToSegment(at, pa, pb) <= tolerance) {
          return { kind: "bone", personId: p.id };
        }
      }
    }
  }
  return null;
}

function nearestPoint(order: readonly Person[], at: Vec2, tolerance: number, hidden: boolean): Hit | null {
  for (const p of order) {
    let best: Hit | null = null;
    let bestD = tolerance;
    for (const set of editableSets(p)) {
      for (const [index, k] of p[set].entries()) {
        if (hidden ? isVisible(k) || !hasPlace(k) : !isVisible(k)) continue;
        const d = distance(at, k);
        if (d <= bestD) {
          bestD = d;
          best = { kind: "point", personId: p.id, set, index };
        }
      }
    }
    if (best) return best;
  }
  return null;
}
