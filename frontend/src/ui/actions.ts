import { ImportError } from "../io/openpose";
import { serializeOpenPose } from "../io/openpose";
import { importText, type Imported } from "../io/importText";
import { PROJECT_EXTENSION, serializeProject } from "../io/project";
import type { CanvasSize, ReferenceImage } from "../model/types";
import { DEFAULT_CAMERA, DEFAULT_CANVAS, DEFAULT_NAME } from "../model/types";
import { skeletonPng } from "../render/exportPng";
import { currentProject, emptyScene, useEditor } from "../editor/store";

export type ImportMode = "replace" | "add" | "tab";

const store = () => useEditor.getState();

/** Parses text; reports problems as an error notice and returns null, leaving the scene untouched. */
export function parseImport(text: string): Imported | null {
  const { scene, notify } = store();
  const fallback = scene.reference ? referenceSize(scene.reference) : null;
  try {
    return importText(text, fallback);
  } catch (e) {
    notify("error", e instanceof ImportError ? e.message : `Could not import: ${(e as Error).message}`);
    return null;
  }
}

function referenceSize(r: ReferenceImage): CanvasSize | null {
  const size = imageSizes.get(r.dataUrl);
  return size ? { width: Math.round(size.width * r.scale), height: Math.round(size.height * r.scale) } : null;
}

export function applyImport(imported: Imported, mode: ImportMode) {
  const s = store();
  for (const n of imported.notices) s.notify("info", n);
  if (imported.kind === "project") {
    // Projects saved before names existed take the file's name.
    const project =
      imported.project.name === DEFAULT_NAME && imported.fileName ? { ...imported.project, name: imported.fileName } : imported.project;
    if (mode === "add") s.addPeople(project.people);
    else if (mode === "tab") s.newTab(project);
    else s.loadProject(project);
  } else if (mode === "add") {
    s.addPeople(imported.people);
  } else if (mode === "tab") {
    s.newTab({
      ...emptyScene(),
      name: imported.fileName ?? DEFAULT_NAME,
      canvas: imported.canvas ?? { ...DEFAULT_CANVAS },
      people: imported.people,
      camera3d: { ...DEFAULT_CAMERA },
    });
    store().select(imported.people[0] ? { personId: imported.people[0].id, point: null } : null);
  } else {
    s.dispatch({
      type: "replaceScene",
      scene: {
        ...s.scene,
        name: imported.fileName ?? s.scene.name,
        canvas: imported.canvas ?? s.scene.canvas,
        people: imported.people,
      },
    });
    s.select(imported.people[0] ? { personId: imported.people[0].id, point: null } : null);
  }
  const count = imported.kind === "project" ? imported.project.people.length : imported.people.length;
  s.notify("info", `Imported ${count} ${count === 1 ? "person" : "people"}.`);
}

/** Known natural sizes of loaded reference images, by data URL. */
export const imageSizes = new Map<string, CanvasSize>();

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error("The file could not be read."));
    r.readAsDataURL(file);
  });
}

export function loadImageSize(dataUrl: string): Promise<CanvasSize> {
  const known = imageSizes.get(dataUrl);
  if (known) return Promise.resolve(known);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = { width: img.naturalWidth, height: img.naturalHeight };
      imageSizes.set(dataUrl, size);
      resolve(size);
    };
    img.onerror = () => reject(new Error("The image could not be read."));
    img.src = dataUrl;
  });
}

export async function setReferenceFromFile(file: Blob) {
  const { dispatch, scene, notify } = store();
  try {
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl.startsWith("data:image/")) throw new Error("That file is not an image.");
    void loadImageSize(dataUrl).catch(() => notify("error", "The image could not be read."));
    const prev = scene.reference;
    dispatch({
      type: "setReference",
      reference: { dataUrl, x: 0, y: 0, scale: 1, opacity: prev?.opacity ?? 0.5, locked: false },
    });
  } catch (e) {
    notify("error", (e as Error).message);
  }
}

export async function fitCanvasToReference() {
  const { scene, dispatch, notify } = store();
  const r = scene.reference;
  if (!r) return;
  try {
    const size = await loadImageSize(r.dataUrl);
    dispatch({
      type: "batch",
      commands: [
        { type: "setCanvas", canvas: size },
        { type: "updateReference", patch: { x: 0, y: 0, scale: 1 } },
      ],
    });
  } catch (e) {
    notify("error", (e as Error).message);
  }
}

export function download(name: string, data: Blob | string, type = "application/json") {
  const blob = typeof data === "string" ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const poseJson = () => serializeOpenPose(store().scene.canvas, store().scene.people);
export const projectJson = () => serializeProject(currentProject(store()));
export const posePng = () => skeletonPng(store().scene.canvas, store().scene.people);

async function guarded(what: string, f: () => Promise<void> | void) {
  try {
    await f();
  } catch (e) {
    store().notify("error", `${what} failed: ${(e as Error).message}`);
  }
}

/** The pose name as a safe file name. */
export function fileBase(name = store().scene.name): string {
  // Characters Windows, macOS or Linux refuse in file names.
  const safe = [...name]
    .map((ch) => (ch.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(ch) ? "-" : ch))
    .join("")
    .trim()
    .replace(/^\.+/, "");
  return safe || DEFAULT_NAME;
}

/** "hero.json" → "hero"; also strips the project extension. */
export const nameFromFile = (fileName: string) =>
  fileName.replace(new RegExp(`(${PROJECT_EXTENSION.replace(/\./g, "\\.")}|\\.json)$`, "i"), "") || DEFAULT_NAME;

export const exportJson = () => guarded("JSON export", () => download(`${fileBase()}.json`, poseJson()));
export const exportPng = () => guarded("PNG export", async () => download(`${fileBase()}.png`, await posePng()));
export const exportProject = () =>
  guarded("Project export", () => download(`${fileBase()}${PROJECT_EXTENSION}`, projectJson()));

export const copyJson = () =>
  guarded("Copy", async () => {
    await navigator.clipboard.writeText(poseJson());
    store().notify("info", "JSON copied to the clipboard.");
  });

export const copyPng = () =>
  guarded("Copy", async () => {
    if (typeof ClipboardItem === "undefined") throw new Error("this browser cannot copy images");
    // Safari wants the promise inside the ClipboardItem, created in the click's turn.
    await navigator.clipboard.write([new ClipboardItem({ "image/png": posePng() })]);
    store().notify("info", "PNG copied to the clipboard.");
  });

/** A new scene opens in a new tab; the others are kept. */
export const newScene = () => store().newTab();
