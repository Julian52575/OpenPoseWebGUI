import { flat, standingPerson, STANDING } from "../test/fixtures";
import { importText } from "./importText";
import { serializeProject } from "./project";

describe("importText", () => {
  test("detects an OpenPose JSON", () => {
    const r = importText(JSON.stringify({ people: [{ pose_keypoints_2d: flat(STANDING) }] }), { width: 9, height: 9 });
    expect(r.kind).toBe("openpose");
  });

  test("detects a project file", () => {
    const text = serializeProject({
      name: "pose", canvas: { width: 1, height: 1 },
      people: [standingPerson()],
      reference: null,
      camera3d: { yaw: 0, pitch: 0, distance: 1 },
    });
    const r = importText(text);
    expect(r.kind).toBe("project");
  });

  test("names invalid JSON", () => {
    expect(() => importText("{oops")).toThrow(/Invalid JSON/);
  });
});
