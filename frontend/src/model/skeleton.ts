import type { SetName } from "./types";

export const BODY_POINT_NAMES = [
  "Nose",
  "Neck",
  "R shoulder",
  "R elbow",
  "R wrist",
  "L shoulder",
  "L elbow",
  "L wrist",
  "R hip",
  "R knee",
  "R ankle",
  "L hip",
  "L knee",
  "L ankle",
  "R eye",
  "L eye",
  "R ear",
  "L ear",
] as const;

export const BODY = {
  nose: 0,
  neck: 1,
  rShoulder: 2,
  rElbow: 3,
  rWrist: 4,
  lShoulder: 5,
  lElbow: 6,
  lWrist: 7,
  rHip: 8,
  rKnee: 9,
  rAnkle: 10,
  lHip: 11,
  lKnee: 12,
  lAnkle: 13,
  rEye: 14,
  lEye: 15,
  rEar: 16,
  lEar: 17,
} as const;

/** The 17 bones ControlNet draws, in its order (0-based). */
export const BODY_LIMBS: readonly (readonly [number, number])[] = [
  [1, 2],
  [1, 5],
  [2, 3],
  [3, 4],
  [5, 6],
  [6, 7],
  [1, 8],
  [8, 9],
  [9, 10],
  [1, 11],
  [11, 12],
  [12, 13],
  [1, 0],
  [0, 14],
  [14, 16],
  [0, 15],
  [15, 17],
];

/** ControlNet's 18 body colours (RGB), shared by points and limbs. */
export const BODY_COLORS: readonly (readonly [number, number, number])[] = [
  [255, 0, 0],
  [255, 85, 0],
  [255, 170, 0],
  [255, 255, 0],
  [170, 255, 0],
  [85, 255, 0],
  [0, 255, 0],
  [0, 255, 85],
  [0, 255, 170],
  [0, 255, 255],
  [0, 170, 255],
  [0, 85, 255],
  [0, 0, 255],
  [85, 0, 255],
  [170, 0, 255],
  [255, 0, 255],
  [255, 0, 170],
  [255, 0, 85],
];

/** Left↔right partner of each body point, for mirroring. */
export const BODY_MIRROR: readonly number[] = [0, 1, 5, 6, 7, 2, 3, 4, 11, 12, 13, 8, 9, 10, 15, 14, 17, 16];

export const HAND_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
];

const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Pinky"];
const JOINTS = ["base", "joint 1", "joint 2", "tip"];
export const HAND_POINT_NAMES: readonly string[] = [
  "Wrist",
  ...FINGERS.flatMap((f) => JOINTS.map((j) => `${f} ${j}`)),
];

/** Face model points 0-69, mirrored for left↔right swaps. */
export const FACE_MIRROR: readonly number[] = (() => {
  const m = Array.from({ length: 70 }, (_, i) => i);
  const pair = (a: number, b: number) => {
    m[a] = b;
    m[b] = a;
  };
  for (let i = 0; i < 8; i++) pair(i, 16 - i);
  for (let i = 0; i < 5; i++) pair(17 + i, 26 - i);
  pair(31, 35);
  pair(32, 34);
  // eyes: 36..41 ↔ 45,44,43,42,47,46
  [
    [36, 45],
    [37, 44],
    [38, 43],
    [39, 42],
    [40, 47],
    [41, 46],
  ].forEach(([a, b]) => pair(a, b));
  [
    [48, 54],
    [49, 53],
    [50, 52],
    [55, 59],
    [56, 58],
    [60, 64],
    [61, 63],
    [65, 67],
    [68, 69],
  ].forEach(([a, b]) => pair(a, b));
  return m;
})();

export function facePointName(i: number): string {
  if (i <= 16) return `Jaw ${i + 1}`;
  if (i <= 21) return `R brow ${i - 16}`;
  if (i <= 26) return `L brow ${i - 21}`;
  if (i <= 30) return `Nose bridge ${i - 26}`;
  if (i <= 35) return `Nostril ${i - 30}`;
  if (i <= 41) return `R eye ${i - 35}`;
  if (i <= 47) return `L eye ${i - 41}`;
  if (i <= 59) return `Outer lip ${i - 47}`;
  if (i <= 67) return `Inner lip ${i - 59}`;
  return i === 68 ? "R pupil" : "L pupil";
}

export const SET_LENGTHS: Record<SetName, number> = { body: 18, leftHand: 21, rightHand: 21, face: 70 };

export const SET_LABELS: Record<SetName, string> = {
  body: "Body",
  leftHand: "Left hand",
  rightHand: "Right hand",
  face: "Face",
};

export function pointName(set: SetName, index: number): string {
  if (set === "body") return BODY_POINT_NAMES[index] ?? `Point ${index}`;
  if (set === "face") return `Face: ${facePointName(index)}`;
  return `${SET_LABELS[set]}: ${HAND_POINT_NAMES[index] ?? index}`;
}

/** Hue-wheel colour of hand edge `i`, as ControlNet's hsv_to_rgb([i / n, 1, 1]). */
export function handEdgeColor(i: number): [number, number, number] {
  const h = (i / HAND_EDGES.length) * 6;
  const k = Math.floor(h) % 6;
  const f = h - Math.floor(h);
  const q = 1 - f;
  const rgb: [number, number, number][] = [
    [1, f, 0],
    [q, 1, 0],
    [0, 1, f],
    [0, q, 1],
    [f, 0, 1],
    [1, 0, q],
  ];
  // cv2 rounds float colours to uint8
  return rgb[k].map((v) => Math.round(v * 255)) as [number, number, number];
}

export function rgb(c: readonly [number, number, number], factor = 1): string {
  return `rgb(${Math.floor(c[0] * factor)}, ${Math.floor(c[1] * factor)}, ${Math.floor(c[2] * factor)})`;
}
