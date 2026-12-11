import { cameraPosition } from "./Preview3D";

describe("3D camera", () => {
  test("yaw and pitch orbit at the saved distance", () => {
    expect(cameraPosition({ yaw: 0, pitch: 0, distance: 1000 })).toEqual([0, 0, 1000]);
    const [x, y, z] = cameraPosition({ yaw: Math.PI / 2, pitch: 0, distance: 10 });
    expect(x).toBeCloseTo(10);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(0);
    const up = cameraPosition({ yaw: 0, pitch: Math.PI / 6, distance: 10 });
    expect(up[1]).toBeCloseTo(5);
    expect(Math.hypot(...up)).toBeCloseTo(10);
  });
});
