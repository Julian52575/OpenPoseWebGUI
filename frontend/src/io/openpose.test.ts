import { flat, STANDING } from "../test/fixtures";
import { ImportError, parseOpenPose, serializeOpenPose, toOpenPose } from "./openpose";

const body = flat(STANDING);
const hand = Array.from({ length: 21 }, (_, i) => [100 + i, 200 + i, 0.5]).flat();

describe("parseOpenPose", () => {
  test("reads a ControlNet pose with hands and confidences", () => {
    const r = parseOpenPose({
      canvas_width: 512,
      canvas_height: 768,
      people: [{ pose_keypoints_2d: body, hand_left_keypoints_2d: hand, hand_right_keypoints_2d: [], face_keypoints_2d: [] }],
    });
    expect(r.canvas).toEqual({ width: 512, height: 768 });
    expect(r.people).toHaveLength(1);
    expect(r.people[0].name).toBe("Person 1");
    expect(r.people[0].body[4]).toEqual({ x: 190, y: 360, z: 0, c: 1 });
    expect(r.people[0].leftHand[3]).toEqual({ x: 103, y: 203, z: 0, c: 0.5 });
    expect(r.people[0].rightHand).toEqual([]);
    expect(r.people[0].editParts).toEqual({ leftHand: false, rightHand: false, face: false });
    expect(r.notices).toEqual([]);
  });

  test("round trip is lossless", () => {
    const input = {
      canvas_width: 640,
      canvas_height: 480,
      people: [
        {
          pose_keypoints_2d: body.map((v, i) => (i % 3 === 2 ? 0.873 : v + 0.123)),
          hand_left_keypoints_2d: hand,
          hand_right_keypoints_2d: [],
          face_keypoints_2d: Array.from({ length: 210 }, (_, i) => (i % 3 === 2 ? 0 : i)),
        },
      ],
    };
    const r = parseOpenPose(input);
    expect(toOpenPose(r.canvas!, r.people)).toEqual(input);
    expect(JSON.parse(serializeOpenPose(r.canvas!, r.people))).toEqual(input);
  });

  test("missing keys are absent parts; unknown fields are dropped", () => {
    const r = parseOpenPose({ people: [{ pose_keypoints_2d: body, extra: 1 }], version: 1.3 });
    const out = toOpenPose({ width: 512, height: 512 }, r.people);
    expect(Object.keys(out.people[0]).sort()).toEqual(
      ["face_keypoints_2d", "hand_left_keypoints_2d", "hand_right_keypoints_2d", "pose_keypoints_2d"].sort(),
    );
    expect(out).not.toHaveProperty("version");
  });

  test("a person without body points gets a hidden body", () => {
    const r = parseOpenPose({ people: [{ pose_keypoints_2d: [] }] });
    expect(r.people[0].body).toHaveLength(18);
    expect(r.people[0].body.every((k) => k.c === 0)).toBe(true);
  });

  test("no canvas size: none reported, normalized coordinates use the fallback", () => {
    expect(parseOpenPose({ people: [] }).canvas).toBeNull();
    const norm = flat(STANDING.map(([x, y]) => [x / 512, y / 768]));
    const r = parseOpenPose({ people: [{ pose_keypoints_2d: norm }] }, { width: 1000, height: 2000 });
    expect(r.people[0].body[0].x).toBeCloseTo(500);
    expect(r.people[0].body[0].y).toBeCloseTo((130 / 768) * 2000);
  });

  test("normalized coordinates are converted with a notice", () => {
    const norm = flat(STANDING.map(([x, y]) => [x / 512, y / 768]));
    norm[2] = 0; // a hidden point outside 0..1 must not matter
    norm[0] = 5;
    const r = parseOpenPose({ canvas_width: 512, canvas_height: 768, people: [{ pose_keypoints_2d: norm }] });
    expect(r.people[0].body[1].x).toBeCloseTo(256);
    expect(r.people[0].body[1].y).toBeCloseTo(190);
    expect(r.notices[0]).toMatch(/normalized/);
  });

  test("pixel coordinates are not mistaken for normalized ones", () => {
    const r = parseOpenPose({ people: [{ pose_keypoints_2d: body }] });
    expect(r.notices).toEqual([]);
    expect(r.people[0].body[0].x).toBe(256);
  });

  test("an array of poses (sd-webui-openpose-editor) imports every person", () => {
    const r = parseOpenPose([
      { canvas_width: 768, canvas_height: 768, people: [{ pose_keypoints_2d: body }] },
      { people: [{ pose_keypoints_2d: body }, { pose_keypoints_2d: body }] },
    ]);
    expect(r.canvas).toEqual({ width: 768, height: 768 });
    expect(r.people.map((p) => p.name)).toEqual(["Person 1", "Person 2", "Person 3"]);
  });

  test.each([
    [[], /empty array/],
    [42, /File is not a JSON object/],
    [{}, /no "people" array/],
    [{ people: [3] }, /person 1 is not a JSON object/],
    [{ people: [{ pose_keypoints_2d: "x" }] }, /not an array/],
    [{ people: [{ pose_keypoints_2d: [1, 2] }] }, /2 values, not a multiple of 3/],
    [{ people: [{ pose_keypoints_2d: [1, 2, 3] }] }, /3 values; expected 54/],
    [{ people: [{ pose_keypoints_2d: body, hand_left_keypoints_2d: body }] }, /hand_left_keypoints_2d" has 54 values; expected 63/],
    [{ people: [{ pose_keypoints_2d: body, face_keypoints_2d: hand }] }, /expected 210/],
    [{ people: [{ pose_keypoints_2d: [1, 2, "3"] }] }, /only hold numbers/],
    [[{ people: [] }, { nope: 1 }], /Pose 2 has no "people"/],
  ])("rejects %j", (data, message) => {
    expect(() => parseOpenPose(data)).toThrow(ImportError);
    expect(() => parseOpenPose(data)).toThrow(message);
  });
});
