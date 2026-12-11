import { useEffect, useState } from "react";
import { editableSets } from "../editor/hitTest";
import { useEditor } from "../editor/store";
import { pointName, SET_LABELS } from "../model/skeleton";
import type { PartName, Person, SetName } from "../model/types";
import { PART_NAMES } from "../model/types";

let sliderGesture = 0;

/** Number input that commits on change, keeping a local draft while typing. */
function NumberField(props: { label: string; value: number; onCommit: (v: number) => void; step?: number }) {
  const [draft, setDraft] = useState(fmt(props.value));
  useEffect(() => setDraft(fmt(props.value)), [props.value]);
  return (
    <label className="field">
      <span>{props.label}</span>
      <input
        type="number"
        step={props.step ?? 1}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(v)) props.onCommit(v);
        }}
        onBlur={() => setDraft(fmt(props.value))}
      />
    </label>
  );
}

const fmt = (v: number) => String(Math.round(v * 100) / 100);

export default function Inspector() {
  const selection = useEditor((s) => s.selection);
  const person = useEditor((s) => s.scene.people.find((p) => p.id === s.selection?.personId));
  if (!selection || !person) {
    return (
      <section className="panel" aria-labelledby="inspector-heading">
        <h2 id="inspector-heading">Selection</h2>
        <p className="hint">Click a bone to select a person, or a point to select it.</p>
      </section>
    );
  }
  return (
    <>
      <PersonSection person={person} />
      <PointSection person={person} />
    </>
  );
}

function PersonSection({ person }: { person: Person }) {
  const dispatch = useEditor((s) => s.dispatch);
  const duplicate = useEditor((s) => s.duplicatePerson);
  const remove = useEditor((s) => s.deletePerson);
  const id = person.id;
  const renameKey = `rename-${id}`;

  return (
    <section className="panel" aria-labelledby="person-heading">
      <h2 id="person-heading">Person</h2>
      <label className="field">
        <span>Name</span>
        <input
          value={person.name}
          onChange={(e) => dispatch({ type: "renamePerson", personId: id, name: e.target.value }, { coalesce: renameKey })}
        />
      </label>
      <div className="button-grid">
        <button type="button" onClick={() => dispatch({ type: "rotatePerson", personId: id, radians: -Math.PI / 12 })}>
          Rotate −15°
        </button>
        <button type="button" onClick={() => dispatch({ type: "rotatePerson", personId: id, radians: Math.PI / 12 })}>
          Rotate +15°
        </button>
        <button type="button" onClick={() => dispatch({ type: "scalePerson", personId: id, factor: 1 / 1.1 })}>
          Smaller
        </button>
        <button type="button" onClick={() => dispatch({ type: "scalePerson", personId: id, factor: 1.1 })}>
          Larger
        </button>
        <button type="button" onClick={() => dispatch({ type: "mirrorPerson", personId: id })}>
          Mirror
        </button>
        <button type="button" onClick={() => duplicate(id)}>
          Duplicate
        </button>
        <button type="button" className="danger" onClick={() => remove(id)}>
          Delete
        </button>
      </div>
      <fieldset className="parts">
        <legend>Edit parts</legend>
        {PART_NAMES.map((part: PartName) => (
          <label key={part} className="check">
            <input
              type="checkbox"
              checked={person.editParts[part]}
              onChange={(e) => dispatch({ type: "setEditPart", personId: id, part, enabled: e.target.checked })}
            />
            {SET_LABELS[part]}
          </label>
        ))}
      </fieldset>
    </section>
  );
}

function PointSection({ person }: { person: Person }) {
  const point = useEditor((s) => s.selection?.point ?? null);
  const select = useEditor((s) => s.select);
  const dispatch = useEditor((s) => s.dispatch);
  const sets = editableSets(person);
  const value = point ? `${point.set}:${point.index}` : "";
  const k = point ? person[point.set][point.index] : null;

  const set = (patch: { x?: number; y?: number; z?: number }, coalesce?: string) =>
    point && dispatch({ type: "setPoint", personId: person.id, ...point, patch }, coalesce ? { coalesce } : undefined);

  return (
    <section className="panel" aria-labelledby="point-heading">
      <h2 id="point-heading">Point</h2>
      <label className="field">
        <span>Point</span>
        <select
          value={value}
          onChange={(e) => {
            if (!e.target.value) return select({ personId: person.id, point: null });
            const [s, i] = e.target.value.split(":");
            select({ personId: person.id, point: { set: s as SetName, index: Number(i) } });
          }}
        >
          <option value="">None (whole person)</option>
          {sets.map((s) => (
            <optgroup key={s} label={SET_LABELS[s]}>
              {person[s].map((p, i) => (
                <option key={i} value={`${s}:${i}`}>
                  {pointName(s, i)}
                  {p.c > 0 ? "" : " (hidden)"}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {point && k && (
        <>
          <p className="point-name">{pointName(point.set, point.index)}</p>
          <div className="xyz">
            <NumberField label="x" value={k.x} onCommit={(x) => set({ x })} />
            <NumberField label="y" value={k.y} onCommit={(y) => set({ y })} />
            <NumberField label="z" value={k.z} onCommit={(z) => set({ z })} />
          </div>
          <label className="field">
            <span>Depth</span>
            <input
              type="range"
              min={-500}
              max={500}
              step={1}
              value={Math.max(-500, Math.min(500, k.z))}
              onPointerDown={() => (sliderGesture += 1)}
              onKeyDown={() => (sliderGesture += 1)}
              onChange={(e) => set({ z: Number(e.target.value) }, `depth-${sliderGesture}`)}
            />
          </label>
          <button
            type="button"
            onClick={() =>
              dispatch({ type: "setPointVisible", personId: person.id, ...point, visible: !(k.c > 0) })
            }
          >
            {k.c > 0 ? "Hide point" : "Show point"}
          </button>
        </>
      )}
    </section>
  );
}
