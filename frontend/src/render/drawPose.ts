import { hasPlace } from "../model/geometry";
import { BODY_COLORS, BODY_LIMBS, HAND_EDGES, handEdgeColor, rgb } from "../model/skeleton";
import type { Keypoint, PartName, Person } from "../model/types";

/** The subset of CanvasRenderingContext2D the renderer needs, so tests can record calls. */
export type Ctx = Pick<
  CanvasRenderingContext2D,
  "beginPath" | "ellipse" | "arc" | "fill" | "moveTo" | "lineTo" | "stroke" | "fillRect" | "save" | "restore"
> & {
  fillStyle: CanvasRenderingContext2D["fillStyle"];
  strokeStyle: CanvasRenderingContext2D["strokeStyle"];
  lineWidth: number;
  lineCap: CanvasLineCap;
  globalAlpha: number;
};

/** ControlNet's draw_pose sizes, in pixels. */
export const STICK_WIDTH = 4;
export const BODY_POINT_RADIUS = 4;
export const HAND_LINE_WIDTH = 2;
export const HAND_POINT_RADIUS = 4;
export const FACE_POINT_RADIUS = 3;
export const LIMB_DIM = 0.6;
export const HAND_POINT_COLOR = "rgb(0, 0, 255)";
export const FACE_POINT_COLOR = "rgb(255, 255, 255)";

export interface DrawOptions {
  /** Which hand/face parts to draw; the default draws every part that exists. */
  showPart?: (person: Person, part: PartName) => boolean;
  /** Draw scale (e.g. for thumbnails); the PNG export uses 1. */
  scale?: number;
}

const visible = (k: Keypoint | undefined): k is Keypoint => k !== undefined && k.c > 0;
// cv2 draws on integer pixels; +0.5 puts canvas shapes on the same pixel centres.
const px = (v: number, s: number) => Math.trunc(v * s) + 0.5;

function drawBody(ctx: Ctx, body: Keypoint[], s: number) {
  BODY_LIMBS.forEach(([a, b], i) => {
    const p = body[a];
    const q = body[b];
    if (!visible(p) || !visible(q)) return;
    const dx = (q.x - p.x) * s;
    const dy = (q.y - p.y) * s;
    const length = Math.hypot(dx, dy);
    // Same truncations as cv2.ellipse2Poly's integer arguments.
    const angle = Math.trunc((Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI);
    ctx.beginPath();
    ctx.ellipse(
      px((p.x + q.x) / 2, s),
      px((p.y + q.y) / 2, s),
      Math.trunc(length / 2) + 0.5,
      STICK_WIDTH * s + 0.5,
      (angle * Math.PI) / 180,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = rgb(BODY_COLORS[i], LIMB_DIM);
    ctx.fill();
  });
  body.forEach((k, i) => {
    if (!visible(k)) return;
    ctx.beginPath();
    ctx.arc(px(k.x, s), px(k.y, s), BODY_POINT_RADIUS * s + 0.5, 0, Math.PI * 2);
    ctx.fillStyle = rgb(BODY_COLORS[i]);
    ctx.fill();
  });
}

// ControlNet skips hand and face points at the image's top or left edge.
const drawable = (k: Keypoint | undefined, s: number): k is Keypoint =>
  visible(k) && Math.trunc(k.x * s) >= 1 && Math.trunc(k.y * s) >= 1;

function drawHand(ctx: Ctx, hand: Keypoint[], s: number) {
  ctx.lineWidth = HAND_LINE_WIDTH * s;
  ctx.lineCap = "round";
  HAND_EDGES.forEach(([a, b], i) => {
    const p = hand[a];
    const q = hand[b];
    if (!drawable(p, s) || !drawable(q, s)) return;
    ctx.beginPath();
    ctx.moveTo(px(p.x, s), px(p.y, s));
    ctx.lineTo(px(q.x, s), px(q.y, s));
    ctx.strokeStyle = rgb(handEdgeColor(i));
    ctx.stroke();
  });
  dots(ctx, hand, s, HAND_POINT_RADIUS, HAND_POINT_COLOR);
}

function dots(ctx: Ctx, pts: Keypoint[], s: number, radius: number, color: string) {
  ctx.fillStyle = color;
  for (const k of pts) {
    if (!drawable(k, s)) continue;
    ctx.beginPath();
    ctx.arc(px(k.x, s), px(k.y, s), radius * s + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draws people as ControlNet does: every body, then every hand, then every face. */
export function drawPose(ctx: Ctx, people: readonly Person[], options: DrawOptions = {}) {
  const s = options.scale ?? 1;
  const show = options.showPart ?? (() => true);
  for (const p of people) drawBody(ctx, p.body, s);
  for (const p of people) {
    if (show(p, "leftHand")) drawHand(ctx, p.leftHand, s);
    if (show(p, "rightHand")) drawHand(ctx, p.rightHand, s);
  }
  for (const p of people) if (show(p, "face")) dots(ctx, p.face, s, FACE_POINT_RADIUS, FACE_POINT_COLOR);
}

/** The ControlNet skeleton image: black background, canvas size. */
export function drawSkeletonImage(ctx: Ctx, width: number, height: number, people: readonly Person[]) {
  ctx.fillStyle = "rgb(0, 0, 0)";
  ctx.fillRect(0, 0, width, height);
  drawPose(ctx, people);
}

/** How strongly the editor shows hidden points and their bones. */
export const HIDDEN_ALPHA = 0.35;

/** Editor overlay, never exported: hidden points and the bones that reach them, faded. */
export function drawHidden(ctx: Ctx, people: readonly Person[], options: DrawOptions = {}) {
  const show = options.showPart ?? (() => true);
  const ghost = (k: Keypoint | undefined): k is Keypoint => k !== undefined && hasPlace(k);
  const bone = (p: Keypoint | undefined, q: Keypoint | undefined, color: string, width: number) => {
    if (!ghost(p) || !ghost(q) || (p.c > 0 && q.c > 0)) return;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const dot = (k: Keypoint, color: string, radius: number) => {
    if (!ghost(k) || k.c > 0) return;
    ctx.beginPath();
    ctx.arc(k.x, k.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  ctx.save();
  ctx.globalAlpha = HIDDEN_ALPHA;
  ctx.lineCap = "round";
  for (const p of people) {
    BODY_LIMBS.forEach(([a, b], i) => bone(p.body[a], p.body[b], rgb(BODY_COLORS[i], LIMB_DIM), STICK_WIDTH));
    p.body.forEach((k, i) => dot(k, rgb(BODY_COLORS[i]), BODY_POINT_RADIUS));
    for (const hand of ["leftHand", "rightHand"] as const) {
      if (!show(p, hand)) continue;
      HAND_EDGES.forEach(([a, b], i) => bone(p[hand][a], p[hand][b], rgb(handEdgeColor(i)), HAND_LINE_WIDTH));
      p[hand].forEach((k) => dot(k, HAND_POINT_COLOR, HAND_POINT_RADIUS));
    }
    if (show(p, "face")) p.face.forEach((k) => dot(k, FACE_POINT_COLOR, FACE_POINT_RADIUS));
  }
  ctx.restore();
}
