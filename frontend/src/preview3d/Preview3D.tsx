import { Line, OrbitControls } from "@react-three/drei";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowHelper, Color, Plane, Vector3, type PerspectiveCamera } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { editableSets } from "../editor/hitTest";
import { createCameraLink, type CameraLink } from "./cameraLink";
import { dragTarget, facingPlane, unitsPerPixel, type Xyz } from "./drag";
import { cameraOffset, fieldOfView, targetOf, world } from "../model/camera";
import { useEditor } from "../editor/store";
import { facingDirection, hasPlace, isVisible } from "../model/geometry";
import { BODY_COLORS, BODY_LIMBS, HAND_EDGES, handEdgeColor } from "../model/skeleton";
import type { Camera3d, CanvasSize, Keypoint, Person, SetName } from "../model/types";

const toColor = (c: readonly number[]) => new Color(c[0] / 255, c[1] / 255, c[2] / 255);

/** How strongly hidden points and their bones show. */
const HIDDEN_OPACITY = 0.3;

/** Where the camera is, in scene units. */
export function cameraPosition(c: Camera3d): [number, number, number] {
  const t = targetOf(c);
  const o = cameraOffset(c);
  return [t.x + o[0], t.y + o[1], t.z + o[2]];
}

interface PointDrag {
  pointerId: number;
  personId: string;
  set: SetName;
  index: number;
  key: string;
  /** Shift: only the depth changes, with vertical pointer movement. */
  depthOnly: boolean;
  plane: Plane;
  /** From the pointer's hit on the plane to the point's centre. */
  offset: Vector3;
  lastY: number;
}

let dragCounter = 0;

function PersonModel({ person, size }: { person: Person; size: CanvasSize }) {
  const select = useEditor((s) => s.select);
  const selected = useEditor((s) => s.selectedNodes);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const viewportHeight = useThree((s) => s.size.height);
  const drag = useRef<PointDrag | null>(null);
  const editable = editableSets(person);
  const pickPerson = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    select({ personId: person.id, point: null });
  };

  const startDrag = (set: SetName, index: number) => (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (!editable.includes(set)) return select({ personId: person.id, point: null });
    select({ personId: person.id, point: { set, index } });
    const k = person[set][index];
    const centre = new Vector3(...world(k, size));
    const plane = facingPlane(centre, e.camera.getWorldDirection(new Vector3()));
    const hit = e.ray.intersectPlane(plane, new Vector3()) ?? centre.clone();
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    if (controls) controls.enabled = false;
    drag.current = {
      pointerId: e.pointerId,
      personId: person.id,
      set,
      index,
      key: `drag3d-${++dragCounter}`,
      depthOnly: e.shiftKey,
      plane,
      offset: centre.sub(hit),
      lastY: e.nativeEvent.clientY,
    };
  };
  const moveDrag = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const { dispatch } = useEditor.getState();
    let patch: Partial<Xyz> | null;
    if (d.depthOnly) {
      const k = person[d.set][d.index];
      const units = unitsPerPixel(
        e.camera.position.distanceTo(new Vector3(...world(k, size))),
        fieldOfView(size),
        viewportHeight,
      );
      patch = {
        z: Math.round(k.z + (d.lastY - e.nativeEvent.clientY) * units),
      };
      d.lastY = e.nativeEvent.clientY;
    } else {
      const to = dragTarget(e.ray, d.plane, d.offset, size);
      patch = to && { x: to.x, y: to.y, z: Math.round(to.z * 100) / 100 };
    }
    if (patch)
      dispatch(
        {
          type: "setPoint",
          personId: d.personId,
          set: d.set,
          index: d.index,
          patch,
        },
        { coalesce: d.key },
      );
  };
  const endDrag = (e: ThreeEvent<PointerEvent>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    if (controls) controls.enabled = true;
  };

  const facing = facingDirection(person);
  const f = facing ? [facing.origin.x, facing.origin.y, facing.origin.z, facing.direction.x, facing.direction.y, facing.direction.z] : null;
  const key = f?.join(",") ?? "";
  // Keyed on the numbers: facingDirection returns a new object every render.
  const arrow = useMemo(() => {
    if (!f) return null;
    // Facing works in canvas pixels with y up.
    const origin = new Vector3(...world({ x: f[0], y: -f[1], z: f[2] }, size));
    return new ArrowHelper(new Vector3(f[3], f[4], f[5]), origin, 80, 0xffffff, 20, 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size.width, size.height]);
  useEffect(() => () => arrow?.dispose(), [arrow]);

  const shown = (k: Keypoint | undefined): k is Keypoint => k !== undefined && (isVisible(k) || hasPlace(k));
  const bones = (set: SetName, edges: readonly (readonly [number, number])[], color: (i: number) => Color, width: number) =>
    edges.map(([a, b], i) => {
      const p = person[set][a];
      const q = person[set][b];
      if (!shown(p) || !shown(q)) return null;
      const faded = !isVisible(p) || !isVisible(q);
      return (
        <Line
          key={`${set}-${i}`}
          points={[world(p, size), world(q, size)]}
          color={color(i)}
          lineWidth={width}
          transparent={faded}
          opacity={faded ? HIDDEN_OPACITY : 1}
          onClick={pickPerson}
        />
      );
    });
  const spheres = (set: SetName, radius: number, color: (i: number) => Color) =>
    person[set].map((k, i) => {
      if (!shown(k)) return null;
      const faded = !isVisible(k);
      const isSelected = selected.some((n) => n.personId === person.id && n.set === set && n.index === i);
      return (
        <mesh
          key={`${set}-p${i}`}
          position={world(k, size)}
          onPointerDown={startDrag(set, i)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <sphereGeometry args={[isSelected ? radius * 1.6 : radius, 12, 8]} />
          <meshBasicMaterial
            color={isSelected ? new Color(1, 1, 1) : color(i)}
            transparent={faded}
            opacity={faded ? HIDDEN_OPACITY : 1}
            depthWrite={!faded}
          />
        </mesh>
      );
    });

  return (
    <group>
      {bones("body", BODY_LIMBS, (i) => toColor(BODY_COLORS[i]).multiplyScalar(0.6), 4)}
      {spheres("body", 5, (i) => toColor(BODY_COLORS[i]))}
      {(["leftHand", "rightHand"] as const).map((h) => (
        <group key={h}>
          {bones(h, HAND_EDGES, (i) => toColor(handEdgeColor(i)), 2)}
          {spheres(h, 2.5, () => new Color(0, 0, 1))}
        </group>
      ))}
      {spheres("face", 2, () => new Color(1, 1, 1))}
      {arrow && <primitive object={arrow} />}
    </group>
  );
}

/** Keeps the lens framing the canvas exactly, as the re-render does. */
function LensSync({ size }: { size: CanvasSize }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useEffect(() => {
    camera.fov = fieldOfView(size);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

/** Moves the 3D camera when camera3d changes elsewhere (sliders, re-render, tab switch). */
function CameraSync({ camera, link }: { camera: Camera3d; link: CameraLink }) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  useEffect(() => {
    if (!controls || !link.mustMove(camera)) return;
    const t = targetOf(camera);
    const target = new Vector3(t.x, t.y, t.z);
    const want = new Vector3(...cameraPosition(camera));
    // Already there, e.g. a slider set back to the current view.
    if (want.distanceTo(controls.object.position) < 0.5 && target.distanceTo(controls.target) < 0.5) return;
    controls.target.copy(target);
    controls.object.position.copy(want);
    controls.update();
  }, [controls, camera, link]);
  return null;
}

export default function Preview3D() {
  const people = useEditor((s) => s.scene.people);
  const size = useEditor((s) => s.scene.canvas);
  const camera = useEditor((s) => s.camera3d);
  const setCamera = useEditor((s) => s.setCamera);
  // The saved camera only seeds the view; afterwards OrbitControls owns it.
  const initial = useMemo(() => cameraPosition(useEditor.getState().camera3d), []);
  const [link] = useState(createCameraLink);

  // Live, so the canvas preview follows the orbit.
  const onChange = (e?: { target: OrbitControlsImpl }) => {
    const c = e?.target?.object;
    if (!c) return;
    const t = e.target.target;
    const v = c.position.clone().sub(t);
    const distance = v.length();
    const next = {
      yaw: Math.atan2(v.x, v.z),
      pitch: Math.asin(Math.max(-1, Math.min(1, v.y / distance))),
      distance,
      target: { x: t.x, y: t.y, z: t.z },
    };
    const now = useEditor.getState().camera3d;
    const was = targetOf(now);
    const moved =
      Math.abs(next.yaw - now.yaw) +
      Math.abs(next.pitch - now.pitch) +
      Math.abs(next.distance - now.distance) +
      Math.abs(t.x - was.x) +
      Math.abs(t.y - was.y) +
      Math.abs(t.z - was.z);
    if (moved > 1e-6) {
      setCamera(link.orbited(next));
    }
  };

  // The frame has the canvas's shape, so the view shows exactly what a re-render keeps.
  return (
    <div className="camera-frame" style={{ "--aspect": size.width / size.height } as CSSProperties}>
      <Canvas
        camera={{ position: initial, fov: fieldOfView(size), near: 1, far: 20000 }}
        // A bare div may not carry aria-label (axe: aria-prohibited-attr).
        role="img"
        aria-label={`3D preview, camera yaw ${Math.round((camera.yaw * 180) / Math.PI)}°`}
        onPointerMissed={() => undefined}
      >
        <color attach="background" args={["#111116"]} />
        <gridHelper
          args={[Math.max(size.width, size.height) * 1.5, 12, "#444", "#2a2a2a"]}
          position={[0, -size.height / 2, 0]}
        />
        {people.map((p) => (
          <PersonModel key={p.id} person={p} size={size} />
        ))}
        <OrbitControls makeDefault enableDamping={false} onChange={onChange as never} />
        <CameraSync camera={camera} link={link} />
        <LensSync size={size} />
      </Canvas>
    </div>
  );
}
