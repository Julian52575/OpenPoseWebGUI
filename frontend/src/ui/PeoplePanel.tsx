import { useEditor } from "../editor/store";

export default function PeoplePanel({ onAdd }: { onAdd: () => void }) {
  const people = useEditor((s) => s.scene.people);
  const selectedId = useEditor((s) => s.selection?.personId ?? null);
  const select = useEditor((s) => s.select);

  return (
    <section className="panel" aria-labelledby="people-heading">
      <h2 id="people-heading">People</h2>
      {people.length === 0 ? (
        <p className="hint">No one yet. Add a pose from a template, or open a JSON file.</p>
      ) : (
        <ul className="people-list">
          {people.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={p.id === selectedId}
                onClick={() => select({ personId: p.id, point: null })}
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="primary" onClick={onAdd}>
        Add pose…
      </button>
    </section>
  );
}
