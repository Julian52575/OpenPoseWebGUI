import { createDefaultFace, createDefaultHand } from "../model/defaultParts";
import { hiddenPoint } from "../model/person";
import { BODY } from "../model/skeleton";
import { kp, standingPerson } from "../test/fixtures";
import { cvRound, ellipse2Poly, Raster, rasterizePose } from "./rasterize";

const lit = (r: Raster) => {
  let n = 0;
  for (let i = 0; i < r.data.length; i += 4) if (r.data[i] + r.data[i + 1] + r.data[i + 2] > 0) n++;
  return n;
};

describe("rasterize", () => {
  test("cvRound rounds half to even", () => {
    expect([0.5, 1.5, 2.5, -0.5, -1.5, 2.4, 2.6].map(cvRound)).toEqual([0, 2, 2, -0, -2, 2, 3]);
  });

  test("ellipse2Poly: integer outline without repeats", () => {
    const pts = ellipse2Poly(50, 50, 20, 4, 0);
    expect(pts[0]).toEqual([70, 50]);
    expect(pts).toContainEqual([50, 54]);
    expect(pts).toContainEqual([30, 50]);
    pts.forEach((p, i) => i > 0 && expect(p).not.toEqual(pts[i - 1]));
    expect(ellipse2Poly(5, 5, 0, 0, -90)).toEqual([[5, 5], [5, 5]]);
    expect(ellipse2Poly(50, 50, 20, 4, 450)[0]).toEqual([50, 70]);
  });

  test("filled circle of radius 4 is OpenCV's 49-pixel disc", () => {
    const r = new Raster(20, 20);
    r.fillCircle(10, 10, 4, [255, 0, 0]);
    expect(lit(r)).toBe(49);
    expect(r.pixel(10, 6)).toEqual([255, 0, 0]);
    expect(r.pixel(14, 10)).toEqual([255, 0, 0]);
    expect(r.pixel(14, 14)).toEqual([0, 0, 0]);
  });

  test("shapes are clipped at the image edges", () => {
    const r = new Raster(4, 4);
    r.fillCircle(0, 0, 4, [1, 2, 3]);
    r.line(-3, 1, 10, 1, [9, 9, 9]);
    r.fillConvexPoly([], [1, 1, 1]);
    expect(r.pixel(2, 2)).toEqual([1, 2, 3]);
    expect(r.pixel(3, 3)).toEqual([0, 0, 0]);
    expect(r.pixel(0, 1)).toEqual([9, 9, 9]);
  });

  test("thick lines have round caps; a zero-length line is a dot", () => {
    const r = new Raster(30, 30);
    r.thickLine(5, 15, 25, 15, 2, [0, 255, 0]);
    expect(r.pixel(15, 14)).toEqual([0, 255, 0]);
    expect(r.pixel(15, 16)).toEqual([0, 255, 0]);
    expect(r.pixel(15, 18)).toEqual([0, 0, 0]);
    expect(r.pixel(4, 15)).toEqual([0, 255, 0]);
    const d = new Raster(10, 10);
    d.thickLine(5, 5, 5, 5, 2, [1, 1, 1]);
    expect(lit(d)).toBe(5);
  });

  test("draws bodies at 60 % for limbs and full colour for points, on black", () => {
    const r = rasterizePose(512, 768, [standingPerson()]);
    expect(r.pixel(0, 0)).toEqual([0, 0, 0]);
    expect(r.data[3]).toBe(255);
    expect(r.pixel(256, 130)).toEqual([255, 0, 0]);
    // Middle of the neck → right hip limb (colour 6: green, dimmed).
    expect(r.pixel(242, 281)).toEqual([0, 153, 0]);
  });

  test("hidden points, and hand or face points at the edge, are not drawn", () => {
    const p = standingPerson();
    p.body = p.body.map((k, i) => (i === BODY.nose ? k : hiddenPoint()));
    p.face = Array.from({ length: 70 }, () => kp(0.5, 0.5));
    p.leftHand = Array.from({ length: 21 }, () => kp(0, 9));
    expect(lit(rasterizePose(512, 768, [p]))).toBe(49);
  });

  test("hands get coloured edges and blue points; faces white points", () => {
    const p = standingPerson();
    p.rightHand = createDefaultHand(p, "rightHand");
    p.face = createDefaultFace(p);
    const r = rasterizePose(512, 768, [p]);
    const tip = p.rightHand[20];
    expect(r.pixel(Math.trunc(tip.x), Math.trunc(tip.y))).toEqual([0, 0, 255]);
    const pupil = p.face[68];
    expect(r.pixel(Math.trunc(pupil.x), Math.trunc(pupil.y))).toEqual([255, 255, 255]);
  });
});
