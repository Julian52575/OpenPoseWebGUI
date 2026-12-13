import { BODY } from "../model/skeleton";
import type { Scene } from "../model/types";
import { kp, standingPerson } from "../test/fixtures";
import { applyCommand } from "./commands";
import { emptyScene } from "./store";

const scene = (): Scene => ({ name: "pose", canvas: { width: 512, height: 768 }, people: [standingPerson()], reference: null });

describe("applyCommand", () => {
  test("setPoint moves one point and leaves the input untouched", () => {
    const s = scene();
    const id = s.people[0].id;
    const next = applyCommand(s, { type: "setPoint", personId: id, set: "body", index: 0, patch: { x: 1, z: 5 } });
    expect(next.people[0].body[0]).toEqual({ x: 1, y: 130, z: 5, c: 1 });
    expect(s.people[0].body[0].x).toBe(256);
    expect(applyCommand(s, { type: "setPoint", personId: id, set: "leftHand", index: 3, patch: { x: 1 } })).toEqual(s);
  });

  test("unknown people leave the scene as it is", () => {
    const s = scene();
    expect(applyCommand(s, { type: "renamePerson", personId: "nope", name: "x" })).toBe(s);
  });

  test("moving a wrist or the nose carries its hand or face", () => {
    const s = scene();
    const id = s.people[0].id;
    let next = applyCommand(s, { type: "setEditPart", personId: id, part: "rightHand", enabled: true });
    next = applyCommand(next, { type: "setEditPart", personId: id, part: "face", enabled: true });
    const hand0 = next.people[0].rightHand[5];
    const face0 = next.people[0].face[10];
    next = applyCommand(next, { type: "setPoint", personId: id, set: "body", index: BODY.rWrist, patch: { x: 200, y: 370, z: 7 } });
    expect(next.people[0].rightHand[5]).toMatchObject({ x: hand0.x + 10, y: hand0.y + 10, z: 7 });
    next = applyCommand(next, { type: "setPoint", personId: id, set: "body", index: BODY.nose, patch: { y: 120 } });
    expect(next.people[0].face[10]).toMatchObject({ x: face0.x, y: face0.y - 10 });
    // A hidden wrist keeps its place, and its hand.
    next = applyCommand(next, { type: "setPointVisible", personId: id, set: "body", index: BODY.lWrist, visible: false });
    next = applyCommand(next, { type: "setEditPart", personId: id, part: "leftHand", enabled: true });
    const left = next.people[0].leftHand[0];
    const wristX = next.people[0].body[BODY.lWrist].x;
    next = applyCommand(next, { type: "setPoint", personId: id, set: "body", index: BODY.lWrist, patch: { x: wristX - 50 } });
    expect(next.people[0].leftHand[0]).toEqual({ ...left, x: left.x - 50 });
  });

  test("hiding sets c to 0; showing sets 1 at a sensible place", () => {
    const s = scene();
    const id = s.people[0].id;
    let next = applyCommand(s, { type: "setPointVisible", personId: id, set: "body", index: 3, visible: false });
    expect(next.people[0].body[3]).toMatchObject({ x: 196, y: 280, c: 0 });
    next = applyCommand(next, { type: "setPointVisible", personId: id, set: "body", index: 3, visible: true });
    expect(next.people[0].body[3]).toMatchObject({ x: 196, y: 280, c: 1 });
  });

  test("edit parts: ticking creates a default part once; unticking keeps it", () => {
    const s = scene();
    const id = s.people[0].id;
    let next = applyCommand(s, { type: "setEditPart", personId: id, part: "leftHand", enabled: true });
    expect(next.people[0].leftHand).toHaveLength(21);
    expect(next.people[0].editParts.leftHand).toBe(true);
    const created = next.people[0].leftHand;
    next = applyCommand(next, { type: "setEditPart", personId: id, part: "leftHand", enabled: false });
    expect(next.people[0].leftHand).toBe(created);
    next = applyCommand(next, { type: "setEditPart", personId: id, part: "leftHand", enabled: true });
    expect(next.people[0].leftHand).toBe(created);
    next = applyCommand(next, { type: "setEditPart", personId: id, part: "face", enabled: true });
    expect(next.people[0].face).toHaveLength(70);
  });

  test("person transforms", () => {
    const s = scene();
    const id = s.people[0].id;
    expect(applyCommand(s, { type: "translatePerson", personId: id, dx: 1, dy: 2 }).people[0].body[0]).toMatchObject({ x: 257, y: 132 });
    const r = applyCommand(s, { type: "rotatePerson", personId: id, radians: Math.PI / 2, center: { x: 0, y: 0 } });
    expect(r.people[0].body[0].x).toBeCloseTo(-130);
    const sc = applyCommand(s, { type: "scalePerson", personId: id, factor: 2, center: { x: 0, y: 0 } });
    expect(sc.people[0].body[0]).toMatchObject({ x: 512, y: 260 });
    const m = applyCommand(s, { type: "mirrorPerson", personId: id });
    // Mirrored about the centroid (x ≈ 256): the arms swap sides.
    expect(m.people[0].body[BODY.rWrist].x).toBeCloseTo(512 - 322, 0);
    expect(m.people[0].body[BODY.rElbow].x).toBeCloseTo(512 - 316, 0);
    expect(applyCommand(s, { type: "renamePerson", personId: id, name: "Zoe" }).people[0].name).toBe("Zoe");
    expect(applyCommand(s, { type: "deletePerson", personId: id }).people).toEqual([]);
  });

  test("scene-level commands", () => {
    const s = scene();
    expect(applyCommand(s, { type: "setCanvas", canvas: { width: 1, height: 2 } }).canvas).toEqual({ width: 1, height: 2 });
    expect(applyCommand(s, { type: "addPeople", people: [standingPerson()] }).people).toHaveLength(2);
    const other = { ...scene(), people: [] };
    expect(applyCommand(s, { type: "replaceScene", scene: other })).toBe(other);
    expect(applyCommand(s, { type: "updateReference", patch: { x: 1 } })).toBe(s);
    const ref = { dataUrl: "data:image/png;base64,", x: 0, y: 0, scale: 1, opacity: 0.5, locked: false };
    const withRef = applyCommand(s, { type: "setReference", reference: ref });
    expect(applyCommand(withRef, { type: "updateReference", patch: { opacity: 0.2 } }).reference?.opacity).toBe(0.2);
    const batch = applyCommand(s, {
      type: "batch",
      commands: [
        { type: "setCanvas", canvas: { width: 3, height: 3 } },
        { type: "setReference", reference: ref },
      ],
    });
    expect(batch.canvas.width).toBe(3);
    expect(batch.reference).toEqual(ref);
  });

  test("kp helper sanity", () => expect(kp(1, 2)).toEqual({ x: 1, y: 2, z: 0, c: 1 }));

  test("movePoints moves every node, across people, by the same delta", () => {
    const s = { ...scene(), people: [standingPerson(), standingPerson()] };
    const [a, b] = s.people;
    const next = applyCommand(s, {
      type: "movePoints",
      nodes: [
        { personId: a.id, set: "body", index: 0 },
        { personId: a.id, set: "body", index: 3 },
        { personId: b.id, set: "body", index: 10 },
        { personId: b.id, set: "leftHand", index: 4 },
      ],
      dx: 5,
      dy: -2,
    });
    expect(next.people[0].body[0]).toMatchObject({ x: 261, y: 128 });
    expect(next.people[0].body[3]).toMatchObject({ x: 201, y: 278 });
    expect(next.people[0].body[1]).toEqual(a.body[1]);
    expect(next.people[1].body[10]).toMatchObject({ x: 229, y: 630 });
  });

  test("movePoints carries a hand with its wrist only when the hand is not selected too", () => {
    let s = scene();
    const id = s.people[0].id;
    s = applyCommand(s, { type: "setEditPart", personId: id, part: "rightHand", enabled: true });
    const tip = s.people[0].rightHand[8];
    const wrist = { personId: id, set: "body" as const, index: BODY.rWrist };
    const moved = applyCommand(s, { type: "movePoints", nodes: [wrist], dx: 10, dy: 0 });
    expect(moved.people[0].rightHand[8].x).toBeCloseTo(tip.x + 10);
    const both = applyCommand(s, {
      type: "movePoints",
      nodes: [wrist, { personId: id, set: "rightHand", index: 8 }],
      dx: 10,
      dy: 0,
    });
    expect(both.people[0].rightHand[8].x).toBeCloseTo(tip.x + 10);
    expect(both.people[0].rightHand[7].x).toBeCloseTo(s.people[0].rightHand[7].x);
  });

  test("viewFrom re-renders every person; the front view is not a change", () => {
    const scene = { ...emptyScene(), people: [standingPerson(), standingPerson()] };
    expect(applyCommand(scene, { type: "viewFrom", view: { yaw: 0, pitch: 0, distance: 1000 } })).toBe(scene);
    const turned = applyCommand(scene, { type: "viewFrom", view: { yaw: Math.PI, pitch: 0, distance: 1000 } });
    expect(turned.people).toHaveLength(2);
    expect(turned.people[0].body[2].x).not.toBeCloseTo(scene.people[0].body[2].x);
  });

  test("estimateDepth leaves unreadable people alone, and an unreadable scene unchanged", () => {
    const blind = standingPerson();
    blind.body[1] = { x: 0, y: 0, z: 0, c: 0 };
    const scene = { ...emptyScene(), people: [blind] };
    expect(applyCommand(scene, { type: "estimateDepth" })).toBe(scene);
  });

  test("rotateBone turns a bone; resetDepth flattens one person or everyone", () => {
    const s = { ...scene(), people: [standingPerson(), standingPerson()] };
    const [a, b] = s.people.map((p) => p.id);
    let next = applyCommand(s, { type: "rotateBone", personId: a, set: "body", index: BODY.rWrist, axis: "y", radians: 1 });
    next = applyCommand(next, { type: "rotateBone", personId: b, set: "body", index: BODY.lWrist, axis: "x", radians: 1 });
    expect(next.people[0].body[BODY.rWrist].z).not.toBe(0);
    const one = applyCommand(next, { type: "resetDepth", personId: a });
    expect(one.people[0].body.every((k) => k.z === 0)).toBe(true);
    expect(one.people[1]).toBe(next.people[1]);
    const all = applyCommand(one, { type: "resetDepth" });
    expect(all.people[1].body.every((k) => k.z === 0)).toBe(true);
    expect(applyCommand(all, { type: "resetDepth" })).toBe(all);
  });

  test("hands and face always follow their wrist and nose, hidden or not", () => {
    const s = scene();
    const id = s.people[0].id;
    let next = applyCommand(s, { type: "setEditPart", personId: id, part: "rightHand", enabled: true });
    next = applyCommand(next, { type: "setEditPart", personId: id, part: "face", enabled: true });
    const gap = (n: Scene) => {
      const p = n.people[0];
      return [p.rightHand[0].x - p.body[BODY.rWrist].x, p.rightHand[0].y - p.body[BODY.rWrist].y];
    };
    const before = gap(next);
    // Dragging a hidden wrist.
    next = applyCommand(next, { type: "setPointVisible", personId: id, set: "body", index: BODY.rWrist, visible: false });
    next = applyCommand(next, { type: "setPoint", personId: id, set: "body", index: BODY.rWrist, patch: { x: 100, y: 100 } });
    expect(gap(next)).toEqual(before);
    // A wrist with no place (imported hidden) reappears with its hand attached.
    const lost = { ...next.people[0], body: next.people[0].body.map((k, i) => (i === BODY.rWrist ? { x: 0, y: 0, z: 0, c: 0 } : k)) };
    next = applyCommand({ ...next, people: [lost] }, { type: "setPointVisible", personId: id, set: "body", index: BODY.rWrist, visible: true });
    const p = next.people[0];
    expect(p.rightHand[0]).toMatchObject({ x: p.body[BODY.rWrist].x, y: p.body[BODY.rWrist].y });
    // Re-rendering from another camera turns a hidden nose with its face.
    next = applyCommand(next, { type: "setPointVisible", personId: id, set: "body", index: BODY.nose, visible: false });
    const offset = (n: Scene) => n.people[0].face[30].x - n.people[0].body[BODY.nose].x;
    const turned = applyCommand(next, { type: "viewFrom", view: { yaw: 0.7, pitch: 0, distance: 1000 } });
    // In perspective, the face's offset shrinks about as the turn does.
    expect(Math.abs(offset(turned) - offset(next) * Math.cos(0.7))).toBeLessThan(3);
    expect(turned.people[0].body[BODY.nose]).not.toEqual(next.people[0].body[BODY.nose]);
  });
});

