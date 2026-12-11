import { createCameraLink } from "./cameraLink";

describe("camera link", () => {
  test("states reported by orbiting never move the camera, even when they arrive late", () => {
    const link = createCameraLink();
    const a = link.orbited({ yaw: 0.1, pitch: 0, distance: 1000 });
    const b = link.orbited({ yaw: 0.2, pitch: 0, distance: 1000 });
    // React renders `a` after the controls already reported `b`: snapping back to `a` was the flicker.
    expect(link.mustMove(a)).toBe(false);
    expect(link.mustMove(b)).toBe(false);
  });

  test("states from anywhere else move it", () => {
    const link = createCameraLink();
    link.orbited({ yaw: 0.1, pitch: 0, distance: 1000 });
    expect(link.mustMove({ yaw: 0.1, pitch: 0, distance: 1000 })).toBe(true);
  });
});
