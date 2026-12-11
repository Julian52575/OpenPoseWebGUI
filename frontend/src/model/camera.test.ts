import { hiddenPoint } from "./person";
import { facingSide } from "./geometry";
import { BODY } from "./skeleton";
import { degrees, isFrontView, viewBasis, viewPeople } from "./camera";
import { kp, standingPerson } from "../test/fixtures";
import type { Person } from "./types";

const deg = (d: number) => (d * Math.PI) / 180;
const pts = (people: Person[]) => people.flatMap((p) => p.body.filter((k) => k.c > 0));
const close = (a: Person[], b: Person[]) =>
  pts(a).forEach((k, i) => {
    const q = pts(b)[i];
    expect(k.x).toBeCloseTo(q.x, 6);
    expect(k.y).toBeCloseTo(q.y, 6);
    expect(k.z).toBeCloseTo(q.z, 6);
  });

describe("camera views", () => {
  test("the basis is orthonormal and the front camera changes nothing", () => {
    const [r, u, b] = viewBasis({ yaw: deg(37), pitch: deg(-21) });
    const dot = (a: number[], c: number[]) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    for (const [a, c, want] of [[r, r, 1], [u, u, 1], [b, b, 1], [r, u, 0], [r, b, 0], [u, b, 0]] as const) {
      expect(dot(a, c)).toBeCloseTo(want, 12);
    }
    const people = [standingPerson()];
    expect(viewPeople(people, { yaw: 0, pitch: 0 })[0]).toBe(people[0]);
    expect(isFrontView({ yaw: 0.0001, pitch: 0 })).toBe(true);
    expect(isFrontView({ yaw: 0.01, pitch: 0 })).toBe(false);
    expect(degrees(Math.PI / 2)).toBe(90);
  });

  test("from behind, the pose is mirrored around its centre and faces away", () => {
    const p = standingPerson();
    p.body[BODY.nose] = { ...p.body[BODY.nose], z: 30 };
    const [back] = viewPeople([p], { yaw: Math.PI, pitch: 0 });
    const xs = pts([p]).map((k) => k.x);
    const cx = xs.reduce((a, x) => a + x, 0) / xs.length;
    pts([p]).forEach((k, i) => {
      const q = pts([back])[i];
      expect(q.x).toBeCloseTo(2 * cx - k.x, 6);
      expect(q.y).toBeCloseTo(k.y, 6);
    });
    expect(back.body[BODY.nose].z).toBeLessThan(0);
    expect(facingSide(p)).toBe("front");
    expect(facingSide(back)).toBe("back");
  });

  test("from the side, a flat pose becomes a line and its x becomes depth", () => {
    const p = standingPerson();
    const [side] = viewPeople([p], { yaw: deg(90), pitch: 0 });
    const x0 = side.body[0].x;
    for (const k of pts([side])) expect(k.x).toBeCloseTo(x0, 6);
    expect(side.body[BODY.lShoulder].z - side.body[BODY.rShoulder].z).toBeCloseTo(
      p.body[BODY.lShoulder].x - p.body[BODY.rShoulder].x,
      6,
    );
    // Seen from above, the height becomes depth instead.
    const [top] = viewPeople([p], { yaw: 0, pitch: deg(90) });
    for (const k of pts([top])) expect(k.y).toBeCloseTo(top.body[0].y, 6);
  });

  test("views compose, undo each other and keep every 3D distance", () => {
    const p = standingPerson();
    p.body.forEach((k, i) => (k.z = (i * 7) % 23));
    const people = [p, standingPerson({ body: p.body.map((k) => ({ ...k, x: k.x + 100 })) })];
    const a = viewPeople(people, { yaw: deg(30), pitch: 0 });
    close(viewPeople(a, { yaw: deg(-30), pitch: 0 }), people);
    close(viewPeople(a, { yaw: deg(20), pitch: 0 }), viewPeople(people, { yaw: deg(50), pitch: 0 }));
    const t = viewPeople(people, { yaw: deg(-65), pitch: deg(40) });
    const d = (k: { x: number; y: number; z: number }, q: typeof k) => Math.hypot(k.x - q.x, k.y - q.y, k.z - q.z);
    const before = pts(people);
    const after = pts(t);
    expect(d(after[3], after[30])).toBeCloseTo(d(before[3], before[30]), 6);
    expect(d(after[0], after[17])).toBeCloseTo(d(before[0], before[17]), 6);
  });

  test("hidden points stay put; a scene with nothing visible is unchanged", () => {
    const p = standingPerson({ rightHand: [kp(1, 2)] });
    p.body[BODY.lAnkle] = hiddenPoint();
    const [v] = viewPeople([p], { yaw: 1, pitch: 0.3 });
    expect(v.body[BODY.lAnkle]).toBe(p.body[BODY.lAnkle]);
    expect(v.rightHand[0]).not.toEqual(p.rightHand[0]);
    expect(v.name).toBe(p.name);
    const empty = standingPerson({ body: p.body.map(() => hiddenPoint()) });
    expect(viewPeople([empty], { yaw: 1, pitch: 0 })[0]).toBe(empty);
  });
});
