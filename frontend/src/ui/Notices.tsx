import { useEffect } from "react";
import { useEditor } from "../editor/store";

const INFO_TIMEOUT_MS = 6000;

/** Messages for the user; errors stay until dismissed, info fades. */
export default function Notices() {
  const notices = useEditor((s) => s.notices);
  const dismiss = useEditor((s) => s.dismissNotice);

  useEffect(() => {
    const timers = notices
      .filter((n) => n.kind === "info")
      .map((n) => setTimeout(() => dismiss(n.id), INFO_TIMEOUT_MS));
    return () => timers.forEach(clearTimeout);
  }, [notices, dismiss]);

  return (
    <div className="notices">
      <div role="status" aria-live="polite">
        {notices
          .filter((n) => n.kind === "info")
          .map((n) => (
            <Notice key={n.id} kind={n.kind} text={n.text} onDismiss={() => dismiss(n.id)} />
          ))}
      </div>
      <div role="alert">
        {notices
          .filter((n) => n.kind !== "info")
          .map((n) => (
            <Notice key={n.id} kind={n.kind} text={n.text} onDismiss={() => dismiss(n.id)} />
          ))}
      </div>
    </div>
  );
}

function Notice({ kind, text, onDismiss }: { kind: string; text: string; onDismiss: () => void }) {
  return (
    <div className={`notice notice-${kind}`}>
      <span>{text}</span>
      <button type="button" onClick={onDismiss} aria-label={`Dismiss: ${text}`}>
        ×
      </button>
    </div>
  );
}
