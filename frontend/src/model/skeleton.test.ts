import { BODY, BODY_MIRROR, FACE_MIRROR, facePointName, HAND_POINT_NAMES, handEdgeColor, pointName, rgb } from "./skeleton";

describe("skeleton", () => {
  test("mirror maps are involutions", () => {
    BODY_MIRROR.forEach((m, i) => expect(BODY_MIRROR[m]).toBe(i));
    FACE_MIRROR.forEach((m, i) => expect(FACE_MIRROR[m]).toBe(i));
    expect(BODY_MIRROR[BODY.rWrist]).toBe(BODY.lWrist);
  });

  test("hand edge colours follow the hue wheel", () => {
    expect(handEdgeColor(0)).toEqual([255, 0, 0]);
    expect(handEdgeColor(5)).toEqual([128, 255, 0]);
    expect(handEdgeColor(10)).toEqual([0, 255, 255]);
    expect(handEdgeColor(15)).toEqual([128, 0, 255]);
  });

  test("names every point", () => {
    expect(pointName("body", 4)).toBe("R wrist");
    expect(pointName("leftHand", 0)).toBe("Left hand: Wrist");
    expect(pointName("rightHand", 8)).toBe("Right hand: Index tip");
    expect(HAND_POINT_NAMES).toHaveLength(21);
    expect(pointName("face", 68)).toBe("Face: R pupil");
    expect(new Set(Array.from({ length: 70 }, (_, i) => facePointName(i))).size).toBe(70);
    expect(pointName("body", 99)).toBe("Point 99");
  });

  test("rgb truncates scaled channels", () => {
    expect(rgb([255, 85, 0], 0.6)).toBe("rgb(153, 51, 0)");
  });
});
