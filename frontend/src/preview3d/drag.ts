import { Plane, Vector3, type Ray } from "three";
import { fromWorld } from "../model/camera";
import type { CanvasSize, Keypoint } from "../model/types";

export type Xyz = Pick<Keypoint, "x" | "y" | "z">;

/** The plane through the point that faces the camera: a drag along it moves the point across the screen. */
export function facingPlane(point: Vector3, cameraDirection: Vector3): Plane {
  return new Plane().setFromNormalAndCoplanarPoint(cameraDirection.clone().normalize(), point);
}

/** Where the pointer ray meets the drag plane, as canvas coordinates; null when parallel. */
export function dragTarget(ray: Ray, plane: Plane, offset: Vector3, size: CanvasSize): Xyz | null {
  const hit = ray.intersectPlane(plane, new Vector3());
  return hit ? fromWorld(hit.add(offset), size) : null;
}

/** Scene units one screen pixel covers at `distance` from a perspective camera. */
export const unitsPerPixel = (distance: number, fovDeg: number, viewportHeight: number): number =>
  (2 * distance * Math.tan((fovDeg * Math.PI) / 360)) / Math.max(1, viewportHeight);
