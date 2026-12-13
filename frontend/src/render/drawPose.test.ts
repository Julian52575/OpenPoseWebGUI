import { createDefaultFace, createDefaultHand } from "../model/defaultParts";
import { hiddenPoint } from "../model/person";
import { kp, standingPerson } from "../test/fixtures";
import { drawHidden, drawPose, drawSkeletonImage, HIDDEN_ALPHA, type Ctx } from "./drawPose";

type Call = [string, ...unknown[]];

/** Records drawing calls with the fill/stroke style in effect. */
function recorder() {
  const calls: Call[] = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    globalAlpha: 1,
  } as unknown as Ctx;
  for (const m of ["beginPath", "moveTo", "lineTo", "save", "restore"] as const) {
    (ctx as unknown as Record<string, unknown>)[m] = (...a: unknown[]) => calls.push([m, ...a]);
  }
  (ctx as unknown as Record<string, unknown>).ellipse = (...a: unknown[]) => calls.push(["ellipse", ...a]);
  (ctx as unknown as Record<string, unknown>).arc = (...a: unknown[]) => calls.push(["arc", ...a]);
  (ctx as unknown as Record<string, unknown>).fill = () => calls.push(["fill", ctx.fillStyle]);
  (ctx as unknown as Record<string, unknown>).stroke = () => calls.push(["stroke", ctx.strokeStyle, ctx.lineWidth]);
  (ctx as unknown as Record<string, unknown>).fillRect = (...a: unknown[]) => calls.push(["fillRect", ctx.fillStyle, ...a]);
  return { ctx, calls };
}

const of = (calls: Call[], name: string) => calls.filter((c) => c[0] === name);

describe("drawPose", () => {
  test("draws 17 limbs then 18 points, like ControlNet", () => {
    const { ctx, calls } = recorder();
    drawPose(ctx, [standingPerson()]);
    const ellipses = of(calls, "ellipse");
    const arcs = of(calls, "arc");
    expect(ellipses).toHaveLength(17);
    expect(arcs).toHaveLength(18);
    // Limbs at 60 % of the colour, points at full colour.
    const fills = of(calls, "fill").map((c) => c[1]);
    expect(fills[0]).toBe("rgb(153, 0, 0)");
    expect(fills[17]).toBe("rgb(255, 0, 0)");
    // Point radius 4 and stick width 4, on pixel centres.
    expect(arcs[0].slice(1, 4)).toEqual([256.5, 130.5, 4.5]);
    expect(ellipses[0][4]).toBe(4.5);
  });

  test("limb geometry: centre, half length and angle are truncated as in cv2", () => {
    const p = standingPerson();
    const { ctx, calls } = recorder();
    drawPose(ctx, [p]);
    // Limb 0: neck (256,190) → R shoulder (206,194)
    const [, cx, cy, rx, , angle] = of(calls, "ellipse")[0] as number[];
    expect([cx, cy]).toEqual([231.5, 192.5]);
    expect(rx).toBe(Math.trunc(Math.hypot(50, 4) / 2) + 0.5);
    expect(angle).toBeCloseTo((Math.trunc((Math.atan2(-4, 50) * 180) / Math.PI) * Math.PI) / 180);
  });

  test("hidden points and their limbs are skipped", () => {
    const p = standingPerson();
    p.body[0] = hiddenPoint();
    const { ctx, calls } = recorder();
    drawPose(ctx, [p]);
    expect(of(calls, "arc")).toHaveLength(17);
    expect(of(calls, "ellipse")).toHaveLength(17 - 3);
  });

  test("hands and face are drawn after every body, and can be filtered", () => {
    const p = standingPerson();
    p.rightHand = createDefaultHand(p, "rightHand");
    p.face = createDefaultFace(p);
    const q = standingPerson();
    const { ctx, calls } = recorder();
    drawPose(ctx, [p, q]);
    const strokes = of(calls, "stroke");
    expect(strokes).toHaveLength(20);
    expect(strokes[0]).toEqual(["stroke", "rgb(255, 0, 0)", 2]);
    expect(of(calls, "arc")).toHaveLength(36 + 21 + 70);
    const firstStroke = calls.findIndex((c) => c[0] === "stroke");
    const lastBodyArc = calls.map((c) => c[0]).lastIndexOf("ellipse");
    expect(firstStroke).toBeGreaterThan(lastBodyArc);
    const fills = of(calls, "fill").map((c) => c[1]);
    expect(fills.at(-1)).toBe("rgb(255, 255, 255)");
    expect(fills).toContain("rgb(0, 0, 255)");

    const filtered = recorder();
    drawPose(filtered.ctx, [p], { showPart: () => false });
    expect(of(filtered.calls, "stroke")).toHaveLength(0);
    expect(of(filtered.calls, "arc")).toHaveLength(18);
  });

  test("hand and face points on the top or left edge are not drawn", () => {
    const p = standingPerson();
    p.face = Array.from({ length: 70 }, (_, i) => (i === 0 ? kp(0.5, 50) : kp(10, 10)));
    const { ctx, calls } = recorder();
    drawPose(ctx, [p]);
    expect(of(calls, "arc")).toHaveLength(18 + 69);
  });

  test("scale draws smaller thumbnails", () => {
    const { ctx, calls } = recorder();
    drawPose(ctx, [standingPerson()], { scale: 0.5 });
    expect(of(calls, "arc")[0].slice(1, 4)).toEqual([128.5, 65.5, 2.5]);
  });

  test("the skeleton image starts with a black background", () => {
    const { ctx, calls } = recorder();
    drawSkeletonImage(ctx, 512, 768, []);
    expect(calls[0]).toEqual(["fillRect", "rgb(0, 0, 0)", 0, 0, 512, 768]);
  });
});

describe("drawHidden", () => {
  test("fades hidden points with a place and the bones reaching them, and nothing else", () => {
    const p = standingPerson();
    p.body[3] = { ...p.body[3], c: 0 };
    p.body[6] = hiddenPoint();
    const { ctx, calls } = recorder();
    let alpha = 0;
    (ctx as unknown as Record<string, unknown>).fill = () => {
      alpha = ctx.globalAlpha;
      calls.push(["fill", ctx.fillStyle]);
    };
    drawHidden(ctx, [p]);
    // R elbow only; the left one sits at (0, 0).
    expect(of(calls, "arc")).toEqual([["arc", 196, 280, 4, 0, Math.PI * 2]]);
    // Shoulder–elbow and elbow–wrist.
    expect(of(calls, "stroke")).toHaveLength(2);
    expect(alpha).toBe(HIDDEN_ALPHA);
    expect(calls.at(-1)).toEqual(["restore"]);
  });

  test("draws nothing for a fully visible pose", () => {
    const { ctx, calls } = recorder();
    drawHidden(ctx, [standingPerson()]);
    expect(of(calls, "arc")).toHaveLength(0);
    expect(of(calls, "stroke")).toHaveLength(0);
  });
});
