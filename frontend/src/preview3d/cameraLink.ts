import type { Camera3d } from "../model/types";

/**
 * Tells camera states made by orbiting the 3D view from those made
 * elsewhere (sliders, re-render, tab switch). Only the latter may move the
 * 3D camera: orbiting reports many states per frame and React renders them
 * late, so moving to a reported state snaps the camera back to where it
 * was, which reports again, and the view flickers.
 */
export function createCameraLink() {
  const fromOrbit = new WeakSet<Camera3d>();
  return {
    orbited(c: Camera3d): Camera3d {
      fromOrbit.add(c);
      return c;
    },
    mustMove: (c: Camera3d) => !fromOrbit.has(c),
  };
}

export type CameraLink = ReturnType<typeof createCameraLink>;
