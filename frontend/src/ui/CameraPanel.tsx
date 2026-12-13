import { useId } from "react";
import { useEditor } from "../editor/store";
import { degrees, isFrontView } from "../model/camera";
import { DEFAULT_CAMERA } from "../model/types";

const MAX_PITCH = 89;

function Angle({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (deg: number) => void }) {
  const id = useId();
  // Not wrapped in the label: an <output> inside would take the label for itself.
  return (
    <div className="field">
      <span className="angle-label">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{value}°</output>
      </span>
      <input
        id={id}
        type="range"
        min={-max}
        max={max}
        step={1}
        value={value}
        aria-valuetext={`${value}°`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/**
 * The 3D camera as numbers. The current pose is what the front camera sees;
 * turn the camera (here or by orbiting the 3D view), then re-render the pose
 * as that camera sees it.
 */
export default function CameraPanel() {
  const camera = useEditor((s) => s.camera3d);
  const setCamera = useEditor((s) => s.setCamera);
  const apply = useEditor((s) => s.applyCameraView);
  const guessDepth = useEditor((s) => s.guessDepth);
  const dispatch = useEditor((s) => s.dispatch);
  const hasPeople = useEditor((s) => s.scene.people.length > 0);
  const front = isFrontView(camera);
  const yaw = degrees(camera.yaw);
  const pitch = degrees(camera.pitch);
  const set = (key: "yaw" | "pitch", deg: number) => setCamera({ ...camera, [key]: (deg * Math.PI) / 180 });

  return (
    <fieldset className="camera">
      <legend>Camera</legend>
      <Angle label="Turn around" value={yaw} max={180} onChange={(d) => set("yaw", d)} />
      <Angle label="Height" value={pitch} max={MAX_PITCH} onChange={(d) => set("pitch", d)} />
      <p className="hint" aria-live="polite">
        {front
          ? "Front camera: the pose as it is. Turn the camera to see it from elsewhere."
          : "The canvas shows the pose from this camera over the faded current pose. Re-render to keep it."}
      </p>
      <div className="button-grid">
        <button type="button" className="primary" disabled={front || !hasPeople} onClick={apply}>
          Re-render from this camera
        </button>
        <button type="button" disabled={front} onClick={() => setCamera({ ...DEFAULT_CAMERA })}>
          Back to front
        </button>
        <button
          type="button"
          disabled={!hasPeople}
          onClick={guessDepth}
          title="Replaces every point's depth, guessed from how short each bone looks"
        >
          Guess depth
        </button>
        <button
          type="button"
          disabled={!hasPeople}
          onClick={() => dispatch({ type: "resetDepth" })}
          title="Sets every point's depth back to 0, for everyone"
        >
          All depth to 0
        </button>
      </div>
      <p className="hint">
        Flat poses turn into a line from the side. <em>Guess depth</em> works it out from bone lengths; fix any point
        with its depth slider.
      </p>
    </fieldset>
  );
}
