import { COLLECTIONS } from "../templates/credits";
import Modal from "./Modal";

export default function CreditsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="About / Credits" onClose={onClose} wide>
      <p>
        OpenPose Editor creates, imports, edits and exports OpenPose JSON for ControlNet. Everything runs in your
        browser: files are never uploaded, and the app makes no network requests.
      </p>
      <h3>Pose templates</h3>
      <ul className="credits">
        {Object.values(COLLECTIONS).map((c) => (
          <li key={c.id}>
            <p>
              <strong>{c.name}</strong> by {c.author}
              {c.url && (
                <>
                  {" "}
                  (<a href={c.url} target="_blank" rel="noreferrer noopener">{c.url}</a>)
                </>
              )}
              . Licence: {c.license}. Copied {c.copied}.
            </p>
            {c.licenseText && (
              <details>
                <summary>Licence text for {c.name}</summary>
                <pre>{c.licenseText}</pre>
              </details>
            )}
          </li>
        ))}
      </ul>
      <p>The default hand is derived from ComfyUI-OpenPose-Studio's "shrug with open palms" pose.</p>
    </Modal>
  );
}
