import { boundingBox, boxCenter, mapPoints } from "../model/geometry";
import { createPerson } from "../model/person";
import type { CanvasSize, Keypoint, Person } from "../model/types";
import { SET_NAMES } from "../model/types";
import type { CollectionId } from "./credits";

export interface PoseTemplate {
  id: string;
  name: string;
  category: string;
  /** A bundled collection, or `user:<folder id>` for a folder the user added. */
  collection: CollectionId | `user:${string}`;
  canvas: CanvasSize;
  people: Pick<Person, "body" | "leftHand" | "rightHand" | "face">[];
}

/** The built-in categories first, in the specification's order. */
export const CATEGORY_ORDER = [
  "standing",
  "T-pose",
  "sitting",
  "walking",
  "running",
  "kneeling",
  "crouching",
  "arms raised",
  "waving",
  "jumping",
  "dance",
  "leaning",
  "laying",
  "action",
  "gestures",
  "two people",
];

let cache: Promise<PoseTemplate[]> | null = null;

/** Loaded on demand: the poses are a separate chunk, bundled, never fetched from elsewhere. */
export function loadTemplates(): Promise<PoseTemplate[]> {
  cache ??= import("./poses.json").then((m) => m.default as PoseTemplate[]);
  return cache;
}

/** Built-in categories in the specification's order, then any others alphabetically. */
export function orderCategories(categories: Iterable<string>): string[] {
  const present = new Set(categories);
  const known = CATEGORY_ORDER.filter((c) => present.has(c));
  const others = [...present].filter((c) => !CATEGORY_ORDER.includes(c)).sort((a, b) => a.localeCompare(b));
  return [...known, ...others];
}

export function filterTemplates(all: readonly PoseTemplate[], query: string, category: string | null): PoseTemplate[] {
  const q = query.trim().toLowerCase();
  return all.filter(
    (t) => (category === null || t.category === category) && (!q || `${t.name} ${t.category}`.toLowerCase().includes(q)),
  );
}

/** Share of the canvas a template fills. */
const FILL = 0.85;

/**
 * Turns a template into new people fitted and centred in `canvas`,
 * keeping its proportions (and the relative place of its people).
 */
export function instantiateTemplate(t: PoseTemplate, canvas: CanvasSize): Person[] {
  const people = t.people.map((p) =>
    createPerson({ name: "", ...(structuredClone(p) as Record<(typeof SET_NAMES)[number], Keypoint[]>) }),
  );
  const box = boundingBox(people.flatMap((p) => SET_NAMES.flatMap((s) => p[s])));
  if (!box) return people;
  const w = Math.max(box.maxX - box.minX, 1);
  const h = Math.max(box.maxY - box.minY, 1);
  const k = Math.min((canvas.width * FILL) / w, (canvas.height * FILL) / h);
  const c = boxCenter(box);
  return people.map((p) =>
    mapPoints(p, (q) =>
      // Hidden points stay at the origin, so showing them again picks a place near a neighbour.
      q.c > 0
        ? { ...q, x: canvas.width / 2 + (q.x - c.x) * k, y: canvas.height / 2 + (q.y - c.y) * k, z: q.z * k }
        : { ...q, x: 0, y: 0, z: 0 },
    ),
  );
}
