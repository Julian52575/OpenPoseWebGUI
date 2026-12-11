import studioLicense from "./licenses/comfyui-openpose-studio.LICENSE?raw";
import civitaiLicense from "./licenses/openposes-collection-civitai.LICENSE?raw";
import rockLicense from "./licenses/rocks-simple-openpose-editor.LICENSE?raw";

export type CollectionId = "studio" | "civitai" | "rock" | "authored";

export interface Collection {
  id: CollectionId;
  name: string;
  author: string;
  url: string | null;
  license: string;
  licenseText: string | null;
  copied: string;
}

/** Mirrors SOURCES.md; keep both in step. */
export const COLLECTIONS: Record<CollectionId, Collection> = {
  studio: {
    id: "studio",
    name: "ComfyUI-OpenPose-Studio",
    author: "andreszs",
    url: "https://github.com/andreszs/ComfyUI-OpenPose-Studio",
    license: "MIT (© 2026 andreszs)",
    licenseText: studioLicense,
    copied: "2026-12-11",
  },
  civitai: {
    id: "civitai",
    name: "OpenPoses Collection",
    author: "ChrGriffin",
    url: "https://civitai.com/models/22214/openposes-collection",
    license: "Free to use for any and all projects, commercial or otherwise",
    licenseText: civitaiLicense,
    copied: "2026-12-11",
  },
  rock: {
    id: "rock",
    name: "Rock's Simple OpenPose Editor",
    author: "Rock Stevens",
    url: "https://github.com/rock-stevens/rocks-simple-openpose-editor",
    license: "MIT (© 2025 Rock Stevens)",
    licenseText: rockLicense,
    copied: "2026-12-11",
  },
  authored: {
    id: "authored",
    name: "OpenPoseWebGUI",
    author: "OpenPoseWebGUI contributors",
    url: null,
    license: "Same as this app",
    licenseText: null,
    copied: "2026-12-11",
  },
};
