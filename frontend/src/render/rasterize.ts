import { BODY_COLORS, BODY_LIMBS, HAND_EDGES, handEdgeColor } from "../model/skeleton";
import type { Keypoint, Person } from "../model/types";
import { BODY_POINT_RADIUS, FACE_POINT_RADIUS, HAND_LINE_WIDTH, HAND_POINT_RADIUS, LIMB_DIM, STICK_WIDTH } from "./drawPose";

type RGB = readonly [number, number, number];

/**
 * Aliased RGBA raster with OpenCV's integer drawing algorithms, so the PNG
 * export matches ControlNet's draw_pose pixel for pixel (a 2D canvas always
 * antialiases, which OpenCV's LINE_8 drawing does not).
 */
export class Raster {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
    for (let i = 3; i < this.data.length; i += 4) this.data[i] = 255;
  }

  pixel(x: number, y: number): RGB {
    const i = (y * this.width + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2]];
  }

  private hline(y: number, x1: number, x2: number, c: RGB) {
    if (y < 0 || y >= this.height) return;
    const a = Math.max(0, Math.min(x1, x2));
    const b = Math.min(this.width - 1, Math.max(x1, x2));
    for (let x = a; x <= b; x++) {
      const i = (y * this.width + x) * 4;
      this.data[i] = c[0];
      this.data[i + 1] = c[1];
      this.data[i + 2] = c[2];
    }
  }

  /** 8-connected Bresenham line, both ends included. */
  line(x0: number, y0: number, x1: number, y1: number, c: RGB) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.hline(y0, x0, x0, c);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** cv2.fillConvexPoly for integer vertices: scanline fill plus the outline. */
  fillConvexPoly(pts: readonly (readonly [number, number])[], c: RGB) {
    if (pts.length === 0) return;
    const ys = pts.map((p) => p[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        if ((y < ay && y < by) || (y > ay && y > by)) continue;
        const xs = ay === by ? [ax, bx] : [ax + ((y - ay) * (bx - ax)) / (by - ay)];
        for (const x of xs) {
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
      }
      if (lo <= hi) this.hline(y, Math.round(lo), Math.round(hi), c);
    }
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length];
      this.line(x, y, nx, ny, c);
    });
  }

  /** OpenCV's filled midpoint circle (cv2.circle with thickness -1, LINE_8). */
  fillCircle(cx: number, cy: number, radius: number, c: RGB) {
    let err = 0;
    let dx = radius;
    let dy = 0;
    let plus = 1;
    let minus = (radius << 1) - 1;
    while (dx >= dy) {
      this.hline(cy - dy, cx - dx, cx + dx, c);
      this.hline(cy + dy, cx - dx, cx + dx, c);
      this.hline(cy - dx, cx - dy, cx + dy, c);
      this.hline(cy + dx, cx - dy, cx + dy, c);
      dy++;
      err += plus;
      plus += 2;
      const mask = (err <= 0 ? 1 : 0) - 1;
      err -= minus & mask;
      dx += mask;
      minus -= mask & 2;
    }
  }

  /** cv2.line with thickness > 1: a filled quad with round caps. */
  thickLine(x0: number, y0: number, x1: number, y1: number, thickness: number, c: RGB) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const r = thickness / 2;
    if (len > 0) {
      const ox = (-(y1 - y0) / len) * r;
      const oy = ((x1 - x0) / len) * r;
      this.fillConvexPoly(
        [
          [cvRound(x0 + ox), cvRound(y0 + oy)],
          [cvRound(x1 + ox), cvRound(y1 + oy)],
          [cvRound(x1 - ox), cvRound(y1 - oy)],
          [cvRound(x0 - ox), cvRound(y0 - oy)],
        ],
        c,
      );
    }
    this.fillCircle(x0, y0, thickness >> 1, c);
    this.fillCircle(x1, y1, thickness >> 1, c);
  }
}

/** OpenCV's cvRound: half to even. */
export function cvRound(v: number): number {
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

/** cv2.ellipse2Poly with integer output, duplicates dropped. */
export function ellipse2Poly(
  cx: number,
  cy: number,
  a: number,
  b: number,
  angleDeg: number,
  delta = 1,
): [number, number][] {
  let angle = angleDeg;
  while (angle < 0) angle += 360;
  while (angle > 360) angle -= 360;
  const alpha = Math.cos((angle * Math.PI) / 180);
  const beta = Math.sin((angle * Math.PI) / 180);
  const pts: [number, number][] = [];
  for (let i = 0; i < 360 + delta; i += delta) {
    const t = (Math.min(i, 360) * Math.PI) / 180;
    const x = a * Math.cos(t);
    const y = b * Math.sin(t);
    const p: [number, number] = [cvRound(cx + x * alpha - y * beta), cvRound(cy + x * beta + y * alpha)];
    const last = pts.at(-1);
    if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
  }
  return pts.length === 1 ? [pts[0], pts[0]] : pts;
}

const visible = (k: Keypoint | undefined): k is Keypoint => k !== undefined && k.c > 0;
const onImage = (k: Keypoint | undefined): k is Keypoint => visible(k) && Math.trunc(k.x) > 0 && Math.trunc(k.y) > 0;

/** ControlNet's draw_pose on a black raster: bodies, then hands, then faces. */
export function rasterizePose(width: number, height: number, people: readonly Person[]): Raster {
  const r = new Raster(width, height);
  for (const p of people) {
    BODY_LIMBS.forEach(([a, b], i) => {
      const k1 = p.body[a];
      const k2 = p.body[b];
      if (!visible(k1) || !visible(k2)) return;
      const length = Math.hypot(k1.x - k2.x, k1.y - k2.y);
      const angle = Math.trunc((Math.atan2(k1.y - k2.y, k1.x - k2.x) * 180) / Math.PI);
      const poly = ellipse2Poly(
        Math.trunc((k1.x + k2.x) / 2),
        Math.trunc((k1.y + k2.y) / 2),
        Math.trunc(length / 2),
        STICK_WIDTH,
        angle,
      );
      r.fillConvexPoly(poly, BODY_COLORS[i].map((c) => Math.trunc(c * LIMB_DIM)) as unknown as RGB);
    });
    p.body.forEach((k, i) => {
      if (visible(k)) r.fillCircle(Math.trunc(k.x), Math.trunc(k.y), BODY_POINT_RADIUS, BODY_COLORS[i]);
    });
  }
  for (const p of people) {
    for (const hand of [p.leftHand, p.rightHand]) {
      HAND_EDGES.forEach(([a, b], i) => {
        const k1 = hand[a];
        const k2 = hand[b];
        if (!onImage(k1) || !onImage(k2)) return;
        r.thickLine(Math.trunc(k1.x), Math.trunc(k1.y), Math.trunc(k2.x), Math.trunc(k2.y), HAND_LINE_WIDTH, handEdgeColor(i));
      });
      for (const k of hand) if (onImage(k)) r.fillCircle(Math.trunc(k.x), Math.trunc(k.y), HAND_POINT_RADIUS, [0, 0, 255]);
    }
  }
  for (const p of people) {
    for (const k of p.face) if (onImage(k)) r.fillCircle(Math.trunc(k.x), Math.trunc(k.y), FACE_POINT_RADIUS, [255, 255, 255]);
  }
  return r;
}
