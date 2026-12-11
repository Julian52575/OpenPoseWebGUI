import { useEditor } from "../editor/store";
import { applyImport, nameFromFile, parseImport, setReferenceFromFile } from "./actions";
import { requestImport } from "./importRequest";

const isJson = (f: File) => f.type === "application/json" || f.name.toLowerCase().endsWith(".json");

/** Opens dropped or picked files: JSON is imported, an image becomes the reference. */
export async function openFiles(files: Iterable<File>) {
  const { notify } = useEditor.getState();
  for (const file of files) {
    if (file.type.startsWith("image/")) {
      await setReferenceFromFile(file);
    } else if (isJson(file)) {
      const imported = parseImport(await file.text());
      if (!imported) continue;
      imported.fileName = nameFromFile(file.name);
      if (useEditor.getState().scene.people.length === 0) applyImport(imported, "replace");
      else requestImport(imported);
    } else {
      notify("error", `${file.name}: only JSON files and images can be opened.`);
    }
  }
}
