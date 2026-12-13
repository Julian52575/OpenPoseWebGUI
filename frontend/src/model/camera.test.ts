import { hiddenPoint } from "./person";
import { facingSide } from "./geometry";
import { BODY } from "./skeleton";
import { degrees, fieldOfView, FOCAL, fromWorld, isFrontView, viewBasis, viewPeople, world } from "./camera";
import { kp, standingPerson } from "../test/fixtures";
import type { Camera3d, Person } from "./types";

const size = { width: 512, height: 768 };
const deg = (d: number) => (d * Math.PI) / 180;
const cam = (yaw: number, pitch = 0, distance = FOCAL, target = { x: 0, y: 0, z: 0 }): Camera3d => ({
  yaw,
  pitch,
  distance,
  target,
});
const pts = (people: Person[]) => people.flatMap((p) => p.body.filter((k) => k.c > 0));
/** Each visible point in the 3D scene: re-rendering must keep this shape. */
const shape = (people: Person[]) => pts(people).map((k) => world(k, size));
const len = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("camera", () => {
  test("the basis is orthonormal; only the default camera is the front one", () => {
    const [r, u, b] = viewBasis({ yaw: deg(37), pitch: deg(-21) });
    const dot = (a: number[], c: number[]) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    for (const [a, c, want] of [[r, r, 1], [u, u, 1], [b, b, 1], [r, u, 0], [r, b, 0], [u, b, 0]] as const) {
      expect(dot(a, c)).toBeCloseTo(want, 12);
    }
    const people = [standingPerson()];
    expect(viewPeople(people, cam(0), size)[0]).toBe(people[0]);
    expect(isFrontView({ yaw: 0.0001, pitch: 0, distance: FOCAL })).toBe(true);
    expect(isFrontView(cam(0.01))).toBe(false);
    expect(isFrontView(cam(0, 0, 800))).toBe(false);
    expect(isFrontView(cam(0, 0, FOCAL, { x: 20, y: 0, z: 0 }))).toBe(false);
    expect(degrees(Math.PI / 2)).toBe(90);
  });

  test("the 3D scene puts each point where the front camera sees it on the canvas", () => {
    const k = { x: 100, y: 200, z: 150 };
    expect(fromWorld({ x: world(k, size)[0], y: world(k, size)[1], z: k.z }, size)).toEqual(
      expect.objectContaining({ x: expect.closeTo(100), y: expect.closeTo(200), z: 150 }),
    );
    // A nearer point is drawn bigger, so in the scene it sits closer to the centre.
    expect(Math.abs(world(k, size)[0])).toBeLessThan(Math.abs(k.x - size.width / 2));
    expect(world({ x: 100, y: 200, z: 0 }, size)).toEqual([-156, 184, 0]);
    // The lens frames the canvas height from the front camera's distance.
    expect(Math.tan(deg(fieldOfView(size)) / 2) * FOCAL).toBeCloseTo(size.height / 2);
  });

  test("zooming in or panning moves the pose on the canvas like the 3D view", () => {
    const p = standingPerson();
    const nose = p.body[BODY.nose];
    const [near] = viewPeople([p], cam(0, 0, FOCAL / 2), size);
    const cx = size.width / 2;
    const cy = size.height / 2;
    expect(near.body[BODY.nose].x - cx).toBeCloseTo((nose.x - cx) * 2);
    expect(near.body[BODY.nose].y - cy).toBeCloseTo((nose.y - cy) * 2);
    // Moving the camera's target right slides the pose left; depth is unchanged.
    const [panned] = viewPeople([p], cam(0, 0, FOCAL, { x: 50, y: 0, z: 0 }), size);
    expect(panned.body[BODY.nose]).toMatchObject({ x: expect.closeTo(nose.x - 50), y: expect.closeTo(nose.y), z: 0 });
  });

  test("from behind, the pose is mirrored about the canvas centre and faces away", () => {
    const p = standingPerson();
    p.body[BODY.nose] = { ...p.body[BODY.nose], z: 30 };
    const [back] = viewPeople([p], cam(Math.PI), size);
    pts([p]).forEach((k, i) => {
      if (k.z !== 0) return;
      expect(pts([back])[i].x).toBeCloseTo(size.width - k.x, 6);
      expect(pts([back])[i].y).toBeCloseTo(k.y, 6);
    });
    expect(back.body[BODY.nose].z).toBeLessThan(0);
    expect(facingSide(p)).toBe("front");
    expect(facingSide(back)).toBe("back");
  });

  test("a re-render keeps the 3D shape, and views compose", () => {
    const p = standingPerson();
    p.body.forEach((k, i) => (k.z = ((i * 7) % 23) * 3));
    const people = [p, standingPerson({ body: p.body.map((k) => ({ ...k, x: k.x + 100 })) })];
    const before = shape(people);
    const t = viewPeople(people, cam(deg(-65), deg(40), 1300, { x: 20, y: -30, z: 10 }), size);
    const after = shape(t);
    for (const [a, b] of [[3, 30], [0, 17], [5, 12]]) expect(len(after[a], after[b])).toBeCloseTo(len(before[a], before[b]), 6);
    // Turning 30° then 20° is turning 50°, about the canvas centre.
    const twice = viewPeople(viewPeople(people, cam(deg(30)), size), cam(deg(20)), size);
    shape(twice).forEach((w, i) => shape(viewPeople(people, cam(deg(50)), size))[i].forEach((v, j) => expect(w[j]).toBeCloseTo(v, 6)));
  });

  test("hidden points with a place turn too; points behind the camera are hidden", () => {
    const p = standingPerson({ rightHand: [kp(1, 2)] });
    p.body[BODY.lAnkle] = hiddenPoint();
    p.body[BODY.rAnkle] = { ...p.body[BODY.rAnkle], c: 0 };
    const [v] = viewPeople([p], cam(1, 0.3), size);
    expect(v.body[BODY.lAnkle]).toBe(p.body[BODY.lAnkle]);
    expect(v.body[BODY.rAnkle]).not.toEqual(p.body[BODY.rAnkle]);
    expect(v.body[BODY.rAnkle].c).toBe(0);
    expect(v.name).toBe(p.name);
    // A camera 100 px from the canvas centre, looking at it: the feet are behind it.
    const [close] = viewPeople([p], cam(0, deg(-90), 100), size);
    expect(close.body[BODY.nose].c).toBe(1);
    expect(close.body[BODY.lHip].c).toBe(1);
    expect(close.body[BODY.rKnee].c).toBe(0);
  });
});
