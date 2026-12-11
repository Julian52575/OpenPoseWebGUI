import { useEditor } from "../editor/store";
import { usePendingImport } from "../ui/importRequest";

const initial = useEditor.getState();

/** Gives each component test a fresh editor. */
export function resetStores() {
  useEditor.setState(initial, true);
  usePendingImport.setState({ pending: null });
}
