import { createPerson } from "../model/person";
import { SET_LENGTHS } from "../model/skeleton";
import type { Camera3d, Keypoint, Person, Project, ReferenceImage, SetName } from "../model/types";
import { DEFAULT_CAMERA, DEFAULT_NAME, PART_NAMES, SET_NAMES } from "../model/types";
import { ImportError } from "./openpose";

export const PROJECT_FORMAT = "openpose-web-project";
export const PROJECT_VERSION = 1;
export const PROJECT_EXTENSION = ".openpose-project.json";

export interface ProjectFile {
  format: typeof PROJECT_FORMAT;
  version: number;
  /** Optional in version 1 files written before it existed. */
  name?: string;
  canvas: { width: number; height: number };
  people: Person[];
  reference: ReferenceImage | null;
  camera3d: Camera3d;
}

export function toProjectFile(project: Project): ProjectFile {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    name: project.name,
    canvas: { ...project.canvas },
    people: project.people.map((p) => structuredClone(p)),
    reference: project.reference ? { ...project.reference } : null,
    camera3d: { ...project.camera3d },
  };
}

export const serializeProject = (project: Project): string => JSON.stringify(toProjectFile(project));

export const isProjectData = (data: unknown): boolean =>
  typeof data === "object" && data !== null && (data as { format?: unknown }).format === PROJECT_FORMAT;

const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

function readPoints(v: unknown, set: SetName, who: string): Keypoint[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ImportError(`${who}: "${set}" is not an array.`);
  if (v.length !== 0 && v.length !== SET_LENGTHS[set]) {
    throw new ImportError(`${who}: "${set}" has ${v.length} points; expected ${SET_LENGTHS[set]}.`);
  }
  return v.map((p, i) => {
    if (typeof p !== "object" || p === null) throw new ImportError(`${who}: "${set}" point ${i} is not an object.`);
    const o = p as Record<string, unknown>;
    if (typeof o.x !== "number" || typeof o.y !== "number") {
      throw new ImportError(`${who}: "${set}" point ${i} has no numeric x and y.`);
    }
    return { x: o.x, y: o.y, z: num(o.z, 0), c: num(o.c, 1) };
  });
}

/** Reads a project file, migrating older versions; throws ImportError when it can't. */
export function parseProject(data: unknown): Project {
  if (!isProjectData(data)) throw new ImportError("Not an OpenPose project file.");
  const d = data as Record<string, unknown>;
  const version = d.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new ImportError("The project file has no valid version.");
  }
  if (version > PROJECT_VERSION) {
    throw new ImportError(
      `This project file is version ${version}, but this app only knows up to version ${PROJECT_VERSION}. Update the app to open it.`,
    );
  }
  const canvas = d.canvas as Record<string, unknown> | undefined;
  const width = num(canvas?.width, 0);
  const height = num(canvas?.height, 0);
  if (width <= 0 || height <= 0) throw new ImportError("The project file has no valid canvas size.");
  if (!Array.isArray(d.people)) throw new ImportError('The project file has no "people" array.');
  const people = d.people.map((raw, i) => {
    const who = `Person ${i + 1}`;
    if (typeof raw !== "object" || raw === null) throw new ImportError(`${who} is not an object.`);
    const r = raw as Record<string, unknown>;
    const sets = Object.fromEntries(SET_NAMES.map((s) => [s, readPoints(r[s], s, who)])) as Record<
      SetName,
      Keypoint[]
    >;
    if (sets.body.length === 0) throw new ImportError(`${who} has no body points.`);
    const ep = (r.editParts ?? {}) as Record<string, unknown>;
    const person = createPerson({
      name: typeof r.name === "string" && r.name ? r.name : who,
      ...sets,
      editParts: Object.fromEntries(PART_NAMES.map((p) => [p, ep[p] === true])) as Person["editParts"],
    });
    if (typeof r.id === "string" && r.id) person.id = r.id;
    return person;
  });
  // Duplicate ids would make selection ambiguous.
  const seen = new Set<string>();
  for (const p of people) {
    if (seen.has(p.id)) p.id = createPerson({ name: "" }).id;
    seen.add(p.id);
  }
  return {
    name: typeof d.name === "string" && d.name.trim() ? d.name : DEFAULT_NAME,
    canvas: { width, height },
    people,
    reference: readReference(d.reference),
    camera3d: readCamera(d.camera3d),
  };
}

function readReference(v: unknown): ReferenceImage | null {
  if (typeof v !== "object" || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.dataUrl !== "string" || !r.dataUrl.startsWith("data:image/")) return null;
  return {
    dataUrl: r.dataUrl,
    x: num(r.x, 0),
    y: num(r.y, 0),
    scale: num(r.scale, 1),
    opacity: Math.min(1, Math.max(0, num(r.opacity, 0.5))),
    locked: r.locked === true,
  };
}

function readCamera(v: unknown): Camera3d {
  if (typeof v !== "object" || v === null) return { ...DEFAULT_CAMERA };
  const c = v as Record<string, unknown>;
  return {
    yaw: num(c.yaw, DEFAULT_CAMERA.yaw),
    pitch: num(c.pitch, DEFAULT_CAMERA.pitch),
    distance: num(c.distance, DEFAULT_CAMERA.distance),
    ...(typeof c.target === "object" && c.target !== null ? { target: readVec(c.target) } : {}),
  };
}

function readVec(v: object): { x: number; y: number; z: number } {
  const t = v as Record<string, unknown>;
  return { x: num(t.x, 0), y: num(t.y, 0), z: num(t.z, 0) };
}
