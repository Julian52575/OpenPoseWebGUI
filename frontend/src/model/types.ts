/** A keypoint in canvas pixels; `z` is the editor-only depth, `c` the confidence. */
export interface Keypoint {
  x: number;
  y: number;
  z: number;
  c: number;
}

export type PartName = "leftHand" | "rightHand" | "face";
export type SetName = "body" | PartName;

export const PART_NAMES: readonly PartName[] = ["leftHand", "rightHand", "face"];
export const SET_NAMES: readonly SetName[] = ["body", "leftHand", "rightHand", "face"];

export interface Person {
  id: string;
  name: string;
  /** Always 18 points (COCO-18). */
  body: Keypoint[];
  /** Empty when absent, else 21 points. */
  leftHand: Keypoint[];
  rightHand: Keypoint[];
  /** Empty when absent, else 70 points. */
  face: Keypoint[];
  editParts: Record<PartName, boolean>;
}

export interface CanvasSize {
  width: number;
  height: number;
}

export interface ReferenceImage {
  dataUrl: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  locked: boolean;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface Camera3d {
  yaw: number;
  pitch: number;
  distance: number;
  /** The point it orbits and looks at, in 3D scene units (the canvas centre is the origin); absent means the origin. */
  target?: Vec3Like;
}

/** Everything that undo/redo covers. */
export interface Scene {
  /** Names the exported files; not part of the OpenPose JSON itself. */
  name: string;
  canvas: CanvasSize;
  people: Person[];
  reference: ReferenceImage | null;
}

export interface Project extends Scene {
  camera3d: Camera3d;
}

export const DEFAULT_CAMERA: Camera3d = { yaw: 0, pitch: 0, distance: 1000 };
export const DEFAULT_NAME = "pose";
export const DEFAULT_CANVAS: CanvasSize = { width: 512, height: 512 };
