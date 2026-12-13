import { Ray, Vector3 } from "three";
import { world } from "../model/camera";
import { dragTarget, facingPlane, unitsPerPixel } from "./drag";

const size = { width: 512, height: 768 };

describe("3D dragging", () => {
  test("a drag on the camera-facing plane keeps depth from the front and sets it from the side", () => {
    const point = new Vector3(...world({ x: 256, y: 384, z: 0 }, size));
    const none = new Vector3();
    // Front camera, looking down -z.
    const front = facingPlane(point, new Vector3(0, 0, -1));
    const hit = dragTarget(new Ray(new Vector3(40, 0, 1000), new Vector3(0, 0, -1)), front, none, size)!;
    expect(hit).toMatchObject({ x: 296, y: 384, z: 0 });
    // Side camera on +x, looking down -x: horizontal pointer movement is depth.
    const side = facingPlane(point, new Vector3(-1, 0, 0));
    const deep = dragTarget(new Ray(new Vector3(1000, 0, 25), new Vector3(-1, 0, 0)), side, none, size)!;
    expect(deep.x).toBeCloseTo(256);
    expect(deep.z).toBeCloseTo(25);
    expect(dragTarget(new Ray(new Vector3(0, 0, 10), new Vector3(1, 0, 0)), front, none, size)).toBeNull();
  });

  test("pixel size grows with distance", () => {
    expect(unitsPerPixel(1000, 90, 1000)).toBeCloseTo(2);
    expect(unitsPerPixel(500, 90, 1000)).toBeCloseTo(1);
  });
});
