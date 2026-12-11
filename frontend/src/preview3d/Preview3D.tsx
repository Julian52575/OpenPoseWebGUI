import { Line, OrbitControls } from "@react-three/drei";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { ArrowHelper, Color, Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { editableSets } from "../editor/hitTest";
import { createCameraLink, type CameraLink } from "./cameraLink";
import { useEditor } from "../editor/store";
import { facingDirection, isVisible } from "../model/geometry";
import { BODY_COLORS, BODY_LIMBS, HAND_EDGES, handEdgeColor } from "../model/skeleton";
import type { Camera3d, CanvasSize, Keypoint, Person, SetName } from "../model/types";

const toColor = (c: readonly number[]) => new Color(c[0] / 255, c[1] / 255, c[2] / 255);

/** Canvas pixels to scene units: centred on the canvas, y up, z towards the viewer. */
const world = (k: Keypoint, size: CanvasSize): [number, number, number] => [
  k.x - size.width / 2,
  -(k.y - size.height / 2),
  k.z,
];

export function cameraPosition(c: Camera3d): [number, number, number] {
  return [
    c.distance * Math.sin(c.yaw) * Math.cos(c.pitch),
    c.distance * Math.sin(c.pitch),
    c.distance * Math.cos(c.yaw) * Math.cos(c.pitch),
  ];
}

function PersonModel({ person, size }: { person: Person; size: CanvasSize }) {
  const select = useEditor((s) => s.select);
  const editable = editableSets(person);
  const pick = (set: SetName, index: number) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    select({ personId: person.id, point: editable.includes(set) ? { set, index } : null });
  };
  const pickPerson = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    select({ personId: person.id, point: null });
  };
  const facing = facingDirection(person);
  const f = facing ? [facing.origin.x, facing.origin.y, facing.origin.z, facing.direction.x, facing.direction.y, facing.direction.z] : null;
  const key = f?.join(",") ?? "";
  // Keyed on the numbers: facingDirection returns a new object every render.
  const arrow = useMemo(() => {
    if (!f) return null;
    const origin = new Vector3(f[0] - size.width / 2, f[1] + size.height / 2, f[2]);
    return new ArrowHelper(new Vector3(f[3], f[4], f[5]), origin, 80, 0xffffff, 20, 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size.width, size.height]);
  useEffect(() => () => arrow?.dispose(), [arrow]);

  const bones = (set: SetName, edges: readonly (readonly [number, number])[], color: (i: number) => Color, width: number) =>
    edges.map(([a, b], i) => {
      const p = person[set][a];
      const q = person[set][b];
      if (!p || !q || !isVisible(p) || !isVisible(q)) return null;
      return (
        <Line key={`${set}-${i}`} points={[world(p, size), world(q, size)]} color={color(i)} lineWidth={width} onClick={pickPerson} />
      );
    });
  const spheres = (set: SetName, radius: number, color: (i: number) => Color) =>
    person[set].map((k, i) =>
      isVisible(k) ? (
        <mesh key={`${set}-p${i}`} position={world(k, size)} onClick={pick(set, i)}>
          <sphereGeometry args={[radius, 12, 8]} />
          <meshBasicMaterial color={color(i)} />
        </mesh>
      ) : null,
    );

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

/** Moves the 3D camera when camera3d changes elsewhere (sliders, re-render, tab switch). */
function CameraSync({ camera, link }: { camera: Camera3d; link: CameraLink }) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  useEffect(() => {
    if (!controls || !link.mustMove(camera)) return;
    const want = new Vector3(...cameraPosition(camera)).add(controls.target);
    // Already there, e.g. a slider set back to the current view.
    if (want.distanceTo(controls.object.position) < 0.5) return;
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
    const next = { yaw: Math.atan2(v.x, v.z), pitch: Math.asin(Math.max(-1, Math.min(1, v.y / distance))), distance };
    const now = useEditor.getState().camera3d;
    if (Math.abs(next.yaw - now.yaw) + Math.abs(next.pitch - now.pitch) + Math.abs(next.distance - now.distance) > 1e-6) {
      setCamera(link.orbited(next));
    }
  };

  return (
    <Canvas
      camera={{ position: initial, fov: 50, near: 1, far: 20000 }}
      // A bare div may not carry aria-label (axe: aria-prohibited-attr).
      role="img"
      aria-label={`3D preview, camera yaw ${Math.round((camera.yaw * 180) / Math.PI)}°`}
      onPointerMissed={() => undefined}
    >
      <color attach="background" args={["#111116"]} />
      <gridHelper args={[Math.max(size.width, size.height) * 1.5, 12, "#444", "#2a2a2a"]} position={[0, -size.height / 2, 0]} />
      {people.map((p) => (
        <PersonModel key={p.id} person={p} size={size} />
      ))}
      <OrbitControls makeDefault enableDamping={false} onChange={onChange as never} />
      <CameraSync camera={camera} link={link} />
    </Canvas>
  );
}
