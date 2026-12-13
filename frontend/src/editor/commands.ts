import { rotateBone, type Axis } from "../model/bones";
import { estimateDepth } from "../model/depth";
import { isFrontView, viewPeople } from "../model/camera";
import { createDefaultPart } from "../model/defaultParts";
import { hasPlace, mapPoints, mirrorPerson, rotatePerson, scalePerson, translatePerson, translatePoints, turnAround, type Vec2 } from "../model/geometry";
import { placeForShownPoint } from "../model/person";
import { BODY } from "../model/skeleton";
import type { Camera3d, CanvasSize, Keypoint, PartName, Person, ReferenceImage, Scene, SetName } from "../model/types";
import { SET_NAMES } from "../model/types";

/** One keypoint of one person. */
export interface NodeRef {
  personId: string;
  set: SetName;
  index: number;
}

export type Command =
  | { type: "replaceScene"; scene: Scene }
  | { type: "addPeople"; people: Person[] }
  | { type: "setCanvas"; canvas: CanvasSize }
  | { type: "setName"; name: string }
  | { type: "setPoint"; personId: string; set: SetName; index: number; patch: Partial<Pick<Keypoint, "x" | "y" | "z">> }
  | { type: "setPointVisible"; personId: string; set: SetName; index: number; visible: boolean }
  | { type: "movePoints"; nodes: NodeRef[]; dx: number; dy: number }
  | { type: "translatePerson"; personId: string; dx: number; dy: number }
  | { type: "rotatePerson"; personId: string; radians: number; center?: Vec2 }
  | { type: "scalePerson"; personId: string; factor: number; center?: Vec2 }
  | { type: "mirrorPerson"; personId: string }
  | { type: "turnPerson"; personId: string }
  /** Re-renders every person as a camera at this view sees them. */
  | { type: "viewFrom"; view: Camera3d }
  /** Replaces each person's depths by a guess from bone lengths; people it cannot read are left alone. */
  | { type: "estimateDepth" }
  /** Turns the bone ending at a point, and all it carries, about its parent joint. */
  | { type: "rotateBone"; personId: string; set: SetName; index: number; axis: Axis; radians: number }
  /** Sets every depth to 0: of one person, or of everyone. */
  | { type: "resetDepth"; personId?: string }
  | { type: "deletePerson"; personId: string }
  | { type: "renamePerson"; personId: string; name: string }
  | { type: "setEditPart"; personId: string; part: PartName; enabled: boolean }
  | { type: "setReference"; reference: ReferenceImage | null }
  | { type: "updateReference"; patch: Partial<ReferenceImage> }
  | { type: "batch"; commands: Command[] };

/** Parts carried along when their anchor body point moves. */
const FOLLOWERS: Partial<Record<number, PartName>> = {
  [BODY.rWrist]: "rightHand",
  [BODY.lWrist]: "leftHand",
  [BODY.nose]: "face",
};

/** The point of each part that sits on its anchor: the hand's wrist, the face's nose tip. */
const PART_ANCHOR: Record<PartName, number> = { rightHand: 0, leftHand: 0, face: 30 };

function updatePerson(scene: Scene, id: string, f: (p: Person) => Person): Scene {
  const i = scene.people.findIndex((p) => p.id === id);
  if (i < 0) return scene;
  const people = scene.people.slice();
  people[i] = f(people[i]);
  return { ...scene, people };
}

function setPoint(person: Person, set: SetName, index: number, patch: Partial<Keypoint>, follow = true): Person {
  const old = person[set][index];
  if (!old) return person;
  const next = { ...old, ...patch };
  const out: Person = { ...person, [set]: person[set].map((k, i) => (i === index ? next : k)) };
  const follower = set === "body" ? FOLLOWERS[index] : undefined;
  if (follow && follower && out[follower].length > 0) {
    // An anchor with no place yet (imported hidden) gives no offset to keep: snap the part onto it.
    const from = hasPlace(old) ? old : out[follower][PART_ANCHOR[follower]];
    out[follower] = translatePoints(out[follower], next.x - from.x, next.y - from.y, next.z - from.z);
  }
  return out;
}

const allFlat = (p: Person) => SET_NAMES.every((s) => p[s].every((k) => k.z === 0));

/** Pure reducer: applies one command to the scene. */
export function applyCommand(scene: Scene, cmd: Command): Scene {
  switch (cmd.type) {
    case "replaceScene":
      return cmd.scene;
    case "addPeople":
      return { ...scene, people: [...scene.people, ...cmd.people] };
    case "setName":
      return { ...scene, name: cmd.name };
    case "setCanvas":
      return { ...scene, canvas: { ...cmd.canvas } };
    case "setPoint":
      return updatePerson(scene, cmd.personId, (p) => setPoint(p, cmd.set, cmd.index, cmd.patch));
    case "movePoints":
      return cmd.nodes.reduce(
        (s, n) =>
          updatePerson(s, n.personId, (p) => {
            const k = p[n.set][n.index];
            if (!k) return p;
            // A part whose own points are selected already moves with them.
            const follower = n.set === "body" ? FOLLOWERS[n.index] : undefined;
            const carried = cmd.nodes.some((m) => m.personId === n.personId && m.set === follower);
            return setPoint(p, n.set, n.index, { x: k.x + cmd.dx, y: k.y + cmd.dy }, !carried);
          }),
        scene,
      );
    case "setPointVisible":
      return updatePerson(scene, cmd.personId, (p) => {
        if (!cmd.visible) return setPoint(p, cmd.set, cmd.index, { c: 0 });
        const place = placeForShownPoint(p, cmd.set, cmd.index);
        return setPoint(p, cmd.set, cmd.index, { ...place, c: 1 });
      });
    case "translatePerson":
      return updatePerson(scene, cmd.personId, (p) => translatePerson(p, cmd.dx, cmd.dy));
    case "rotatePerson":
      return updatePerson(scene, cmd.personId, (p) => rotatePerson(p, cmd.radians, cmd.center));
    case "scalePerson":
      return updatePerson(scene, cmd.personId, (p) => scalePerson(p, cmd.factor, cmd.center));
    case "mirrorPerson":
      return updatePerson(scene, cmd.personId, (p) => mirrorPerson(p));
    case "estimateDepth": {
      const people = scene.people.map((p) => estimateDepth(p) ?? p);
      return people.every((p, i) => p === scene.people[i]) ? scene : { ...scene, people };
    }
    case "viewFrom":
      return isFrontView(cmd.view) ? scene : { ...scene, people: viewPeople(scene.people, cmd.view, scene.canvas) };
    case "rotateBone":
      return updatePerson(scene, cmd.personId, (p) => rotateBone(p, cmd.set, cmd.index, cmd.axis, cmd.radians));
    case "resetDepth": {
      const flat = (p: Person) => (allFlat(p) ? p : mapPoints(p, (k) => ({ ...k, z: 0 })));
      const people = scene.people.map((p) => (cmd.personId === undefined || p.id === cmd.personId ? flat(p) : p));
      return people.every((p, i) => p === scene.people[i]) ? scene : { ...scene, people };
    }
    case "turnPerson":
      return updatePerson(scene, cmd.personId, turnAround);
    case "deletePerson":
      return scene.people.some((p) => p.id === cmd.personId)
        ? { ...scene, people: scene.people.filter((p) => p.id !== cmd.personId) }
        : scene;
    case "renamePerson":
      return updatePerson(scene, cmd.personId, (p) => ({ ...p, name: cmd.name }));
    case "setEditPart":
      return updatePerson(scene, cmd.personId, (p) => {
        const out = { ...p, editParts: { ...p.editParts, [cmd.part]: cmd.enabled } };
        if (cmd.enabled && p[cmd.part].length === 0) out[cmd.part] = createDefaultPart(p, cmd.part);
        return out;
      });
    case "setReference":
      return { ...scene, reference: cmd.reference };
    case "updateReference":
      return scene.reference ? { ...scene, reference: { ...scene.reference, ...cmd.patch } } : scene;
    case "batch":
      return cmd.commands.reduce(applyCommand, scene);
  }
}
