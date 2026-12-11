import type { CanvasSize, Person, Project } from "../model/types";
import { ImportError, parseOpenPose } from "./openpose";
import { isProjectData, parseProject } from "./project";

export type Imported = (
  | { kind: "openpose"; canvas: CanvasSize | null; people: Person[]; notices: string[] }
  | { kind: "project"; project: Project; notices: string[] }
) & {
  /** File name without extension, when the text came from a file. */
  fileName?: string;
};

/** Parses the text of a dropped, opened or pasted file: OpenPose JSON or a project file. */
export function importText(text: string, fallbackCanvas: CanvasSize | null = null): Imported {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new ImportError(`Invalid JSON: ${(e as Error).message}`);
  }
  if (isProjectData(data)) return { kind: "project", project: parseProject(data), notices: [] };
  return { kind: "openpose", ...parseOpenPose(data, fallbackCanvas) };
}
