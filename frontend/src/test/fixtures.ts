import { createPerson } from "../model/person";
import type { Keypoint, Person } from "../model/types";

/** A frontal standing pose on a 512 × 768 canvas, every body point visible. */
export const STANDING: [number, number][] = [
  [256, 130], [256, 190], [206, 194], [196, 280], [190, 360], [306, 194], [316, 280], [322, 360],
  [228, 372], [226, 502], [224, 632], [284, 372], [288, 502], [290, 632], [246, 120], [266, 120],
  [234, 128], [278, 128],
];

export const kp = (x: number, y: number, c = 1, z = 0): Keypoint => ({ x, y, z, c });

export function standingPerson(fields: Partial<Person> = {}): Person {
  return createPerson({ name: "Person 1", body: STANDING.map(([x, y]) => kp(x, y)), ...fields });
}

export const flat = (pts: [number, number][], c = 1) => pts.flatMap(([x, y]) => [x, y, c]);
