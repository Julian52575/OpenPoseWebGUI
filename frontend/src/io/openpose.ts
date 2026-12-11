import { createPerson } from "../model/person";
import { SET_LENGTHS } from "../model/skeleton";
import type { CanvasSize, Keypoint, Person, SetName } from "../model/types";
import { DEFAULT_CANVAS, SET_NAMES } from "../model/types";

/** A file the user can fix: the message names the problem. */
export class ImportError extends Error {
  override name = "ImportError";
}

export const JSON_KEYS: Record<SetName, string> = {
  body: "pose_keypoints_2d",
  leftHand: "hand_left_keypoints_2d",
  rightHand: "hand_right_keypoints_2d",
  face: "face_keypoints_2d",
};

export interface ImportedPoses {
  /** Null when no pose in the file gives a size. */
  canvas: CanvasSize | null;
  people: Person[];
  notices: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function readKeypoints(value: unknown, set: SetName, where: string): Keypoint[] {
  if (value === undefined || value === null) return [];
  const key = JSON_KEYS[set];
  if (!Array.isArray(value)) throw new ImportError(`${where}: "${key}" is not an array.`);
  if (value.length === 0) return [];
  if (value.some((n) => typeof n !== "number" || !Number.isFinite(n))) {
    throw new ImportError(`${where}: "${key}" must only hold numbers.`);
  }
  if (value.length % 3 !== 0) {
    throw new ImportError(`${where}: "${key}" has ${value.length} values, not a multiple of 3.`);
  }
  const expected = SET_LENGTHS[set] * 3;
  if (value.length !== expected) {
    throw new ImportError(`${where}: "${key}" has ${value.length} values; expected ${expected}.`);
  }
  const pts: Keypoint[] = [];
  for (let i = 0; i < value.length; i += 3) pts.push({ x: value[i], y: value[i + 1], z: 0, c: value[i + 2] });
  return pts;
}

function readCanvas(pose: Record<string, unknown>): CanvasSize | null {
  const w = pose.canvas_width;
  const h = pose.canvas_height;
  if (typeof w === "number" && typeof h === "number" && w > 0 && h > 0) return { width: w, height: h };
  return null;
}

/**
 * Parses ControlNet OpenPose JSON: one pose object, or an array of them.
 * `fallbackCanvas` sizes files that give no canvas size (the reference image, if any).
 */
export function parseOpenPose(data: unknown, fallbackCanvas: CanvasSize | null = null): ImportedPoses {
  const poses = Array.isArray(data) ? data : [data];
  if (poses.length === 0) throw new ImportError("The file holds an empty array: no pose to import.");
  const people: Person[] = [];
  const notices: string[] = [];
  let canvas: CanvasSize | null = null;
  poses.forEach((pose, pi) => {
    const where = poses.length > 1 ? `Pose ${pi + 1}` : "File";
    if (!isObject(pose)) throw new ImportError(`${where} is not a JSON object.`);
    if (!Array.isArray(pose.people)) throw new ImportError(`${where} has no "people" array.`);
    const size = readCanvas(pose) ?? fallbackCanvas ?? DEFAULT_CANVAS;
    canvas ??= readCanvas(pose);
    const posePeople = pose.people.map((raw, i) => {
      const who = `${where}, person ${i + 1}`;
      if (!isObject(raw)) throw new ImportError(`${who} is not a JSON object.`);
      const sets = Object.fromEntries(SET_NAMES.map((s) => [s, readKeypoints(raw[JSON_KEYS[s]], s, who)])) as Record<
        SetName,
        Keypoint[]
      >;
      if (sets.body.length === 0) sets.body = createPerson({ name: "" }).body;
      return createPerson({ name: "", ...sets });
    });
    if (isNormalized(posePeople)) {
      posePeople.forEach((p) => scaleInPlace(p, size));
      notices.push(
        `${where} uses normalized coordinates (0 to 1): they were converted to pixels for a ${size.width} × ${size.height} canvas.`,
      );
    }
    people.push(...posePeople);
  });
  people.forEach((p, i) => (p.name = `Person ${i + 1}`));
  return { canvas, people, notices };
}

function isNormalized(people: Person[]): boolean {
  const visible = people.flatMap((p) => SET_NAMES.flatMap((s) => p[s])).filter((k) => k.c > 0);
  return visible.length > 0 && visible.every((k) => k.x >= 0 && k.x <= 1 && k.y >= 0 && k.y <= 1);
}

function scaleInPlace(person: Person, size: CanvasSize) {
  for (const s of SET_NAMES) person[s] = person[s].map((k) => ({ ...k, x: k.x * size.width, y: k.y * size.height }));
}

export interface OpenPoseJson {
  canvas_width: number;
  canvas_height: number;
  people: Record<string, number[]>[];
}

export function toOpenPose(canvas: CanvasSize, people: readonly Person[]): OpenPoseJson {
  return {
    canvas_width: canvas.width,
    canvas_height: canvas.height,
    people: people.map((p) =>
      Object.fromEntries(SET_NAMES.map((s) => [JSON_KEYS[s], p[s].flatMap((k) => [k.x, k.y, k.c])])),
    ),
  };
}

export function serializeOpenPose(canvas: CanvasSize, people: readonly Person[]): string {
  return JSON.stringify(toOpenPose(canvas, people), null, 2);
}
