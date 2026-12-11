import { isVisible, personCenter } from "./geometry";
import { BODY_LIMBS, HAND_EDGES } from "./skeleton";
import type { Keypoint, Person, SetName } from "./types";

let counter = 0;
export function newId(): string {
  counter += 1;
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());
  return `p-${counter}-${rand.slice(0, 8)}`;
}

export const hiddenPoint = (): Keypoint => ({ x: 0, y: 0, z: 0, c: 0 });

export function createPerson(fields: Partial<Person> & { name: string }): Person {
  return {
    id: newId(),
    body: Array.from({ length: 18 }, hiddenPoint),
    leftHand: [],
    rightHand: [],
    face: [],
    editParts: { leftHand: false, rightHand: false, face: false },
    ...fields,
  };
}

export function clonePerson(person: Person, name: string): Person {
  const copy = structuredClone(person);
  return { ...copy, id: newId(), name };
}

/** Next free "Person N" name. */
export function nextPersonName(people: readonly Person[]): string {
  const used = new Set(people.map((p) => p.name));
  for (let n = people.length + 1; ; n++) if (!used.has(`Person ${n}`)) return `Person ${n}`;
}

function neighbours(set: SetName, index: number): number[] {
  if (set === "face") return [index - 1, index + 1];
  const edges = set === "body" ? BODY_LIMBS : HAND_EDGES;
  return edges.flatMap(([a, b]) => (a === index ? [b] : b === index ? [a] : []));
}

/**
 * Where a hidden point reappears: its old place if it had one, else next to a
 * visible neighbour, else at the person's centre.
 */
export function placeForShownPoint(person: Person, set: SetName, index: number): { x: number; y: number } {
  const pts = person[set];
  const p = pts[index];
  if (p.x !== 0 || p.y !== 0) return { x: p.x, y: p.y };
  const near = neighbours(set, index)
    .map((i) => pts[i])
    .filter((q) => q && isVisible(q));
  const offset = set === "body" ? 25 : 8;
  if (near.length > 0) return { x: near[0].x + offset, y: near[0].y + offset };
  const c = personCenter(person);
  return { x: c.x, y: c.y };
}
