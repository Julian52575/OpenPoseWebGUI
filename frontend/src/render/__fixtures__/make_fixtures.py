#!/usr/bin/env python3
"""Draw the reference skeleton PNGs with OpenCV, following ControlNet's
draw_pose (body, then hands, then face; sizes and colours as in
controlnet_aux's open_pose/util.py).

Needs OpenCV and NumPy, which the dev shell does not carry on purpose:
  nix-shell -p 'python3.withPackages (p: [ p.opencv4 p.numpy ])' \
    --run 'python3 make_fixtures.py'
Each <name>.json here becomes <name>.png.
"""

import colorsys
import json
import math
from pathlib import Path

import cv2
import numpy as np

LIMBS = [(2, 3), (2, 6), (3, 4), (4, 5), (6, 7), (7, 8), (2, 9), (9, 10), (10, 11), (2, 12), (12, 13),
         (13, 14), (2, 1), (1, 15), (15, 17), (1, 16), (16, 18)]
COLORS = [(255, 0, 0), (255, 85, 0), (255, 170, 0), (255, 255, 0), (170, 255, 0), (85, 255, 0), (0, 255, 0),
          (0, 255, 85), (0, 255, 170), (0, 255, 255), (0, 170, 255), (0, 85, 255), (0, 0, 255), (85, 0, 255),
          (170, 0, 255), (255, 0, 255), (255, 0, 170), (255, 0, 85)]
HAND_EDGES = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8), (0, 9), (9, 10), (10, 11),
              (11, 12), (0, 13), (13, 14), (14, 15), (15, 16), (0, 17), (17, 18), (18, 19), (19, 20)]


def points(flat):
    return [None if flat[i + 2] <= 0 else (flat[i], flat[i + 1]) for i in range(0, len(flat), 3)]


def body(canvas, kps):
    for (a, b), color in zip(LIMBS, COLORS):
        p, q = kps[a - 1], kps[b - 1]
        if p is None or q is None:
            continue
        xs, ys = (p[0], q[0]), (p[1], q[1])
        length = math.hypot(xs[0] - xs[1], ys[0] - ys[1])
        angle = math.degrees(math.atan2(ys[0] - ys[1], xs[0] - xs[1]))
        poly = cv2.ellipse2Poly((int(np.mean(xs)), int(np.mean(ys))), (int(length / 2), 4), int(angle), 0, 360, 1)
        cv2.fillConvexPoly(canvas, poly, [int(c * 0.6) for c in color])
    for k, color in zip(kps, COLORS):
        if k is not None:
            cv2.circle(canvas, (int(k[0]), int(k[1])), 4, color, thickness=-1)


def hand(canvas, kps):
    for i, (a, b) in enumerate(HAND_EDGES):
        p, q = kps[a], kps[b]
        if p is None or q is None:
            continue
        x1, y1, x2, y2 = int(p[0]), int(p[1]), int(q[0]), int(q[1])
        if min(x1, y1, x2, y2) > 0:
            color = [c * 255 for c in colorsys.hsv_to_rgb(i / len(HAND_EDGES), 1.0, 1.0)]
            cv2.line(canvas, (x1, y1), (x2, y2), color, thickness=2)
    dots(canvas, kps, 4, (0, 0, 255))


def dots(canvas, kps, radius, color):
    for k in kps:
        if k is not None and int(k[0]) > 0 and int(k[1]) > 0:
            cv2.circle(canvas, (int(k[0]), int(k[1])), radius, color, thickness=-1)


def draw(pose):
    canvas = np.zeros((pose["canvas_height"], pose["canvas_width"], 3), dtype=np.uint8)
    people = pose["people"]
    for p in people:
        body(canvas, points(p["pose_keypoints_2d"]))
    for p in people:
        for key in ("hand_left_keypoints_2d", "hand_right_keypoints_2d"):
            if p.get(key):
                hand(canvas, points(p[key]))
    for p in people:
        if p.get("face_keypoints_2d"):
            dots(canvas, points(p["face_keypoints_2d"]), 3, (255, 255, 255))
    return canvas


for src in sorted(Path(__file__).parent.glob("*.json")):
    image = draw(json.loads(src.read_text()))
    cv2.imwrite(str(src.with_suffix(".png")), cv2.cvtColor(image, cv2.COLOR_RGB2BGR))
    print("wrote", src.with_suffix(".png").name)
