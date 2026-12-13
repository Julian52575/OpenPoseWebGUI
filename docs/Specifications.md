# OpenPoseWebGUI: Application Specification

Status: **agreed draft**. Every decision is logged in
[§9 Decisions](#9-decisions); [§10](#10-open-questions) lists what is left.

## 1. Overview & goals

**Problem.** There is no easy way to create an OpenPose JSON online.
[sd-webui-openpose-editor](https://huchenlei.github.io/sd-webui-openpose-editor/)
exists but is hard to learn, and feels both complicated and limited.

**Solution.** A frontend-only web app to create, import, edit and export
OpenPose JSON files for AI image generation (ControlNet). Users move
keypoints by hand on a 2D canvas over an optional reference image, and check
the pose and its facing direction in a 3D preview.

**Success metrics.**

| Metric | Target |
| ------ | ------ |
| Round trip | Importing then exporting a valid ControlNet JSON is lossless (same people, points and confidences, within float precision). |
| Time to first pose | A new user makes a usable pose from a template in under 2 minutes, without documentation. |
| Compatibility | The exported JSON and PNG are accepted by ControlNet (sd-webui-controlnet / ComfyUI) without any changes. |
| Responsiveness | Dragging a point stays at 60 fps with 10 people on screen. |

## 2. Scope

**In v1:** import; 2D editing of several people, including hands and face
(opt-in per person); pose templates; reference image; depth per point and a
3D preview; export to JSON / PNG / clipboard / project file; autosave;
hosting on GitHub Pages.

**Out of v1:** automatic pose detection from a photo, a backend or accounts,
camera-driven movement of the exported 2D points (the camera only changes the
3D preview), animation and multi-frame files, the BODY_25 format.

**Platform:** latest desktop Chrome, Firefox and Safari. Works offline once
loaded, and makes no network requests: files never leave the browser.

## 3. Data format

### 3.1 OpenPose JSON: ControlNet flavour

This is the format AI tools read and write. Coordinates are in pixels of the
canvas:

```json
{
  "canvas_width": 512,
  "canvas_height": 768,
  "people": [
    {
      "pose_keypoints_2d": [x0, y0, c0, "…", x17, y17, c17],
      "hand_left_keypoints_2d": [],
      "hand_right_keypoints_2d": [],
      "face_keypoints_2d": []
    }
  ]
}
```

- Body: **COCO-18**, in this order:

  | # | Point | # | Point | # | Point |
  |---|-------|---|-------|---|-------|
  | 0 | Nose | 6 | L elbow | 12 | L knee |
  | 1 | Neck | 7 | L wrist | 13 | L ankle |
  | 2 | R shoulder | 8 | R hip | 14 | R eye |
  | 3 | R elbow | 9 | R knee | 15 | L eye |
  | 4 | R wrist | 10 | R ankle | 16 | R ear |
  | 5 | L shoulder | 11 | L hip | 17 | L ear |

- Hands: 21 points each (OpenPose hand model). Face: 70 points (OpenPose face
  model). An empty array means "absent".
- **Confidence** `c` (0 to 1) is the detector's certainty that a point is
  there. AI tools only distinguish `0` (missing, not drawn) from anything
  above. The editor never asks the user for it; it only shows or hides
  points:
  - imported points keep their value, so a round trip is lossless;
  - points created, or shown again, in the editor get `1`;
  - hidden points get `0`.
- **Canvas size:** a file without `canvas_width`/`canvas_height` gets the
  reference image size, or else 512 × 512.
- **Normalized coordinates:** when every coordinate of every visible point is
  between 0 and 1, the file is treated as normalized: coordinates are
  multiplied by the canvas size and a notice says so. Export always writes
  pixels.
- **Rejected,** with a message that names the problem: invalid JSON, no
  `people` array, or a keypoint array whose length is not a multiple of 3 or
  does not match its set (54 values for the body, 63 for a hand, 210 for the
  face).
- A top-level **array** of such objects (as exported by
  sd-webui-openpose-editor) is accepted: each element is one pose; importing
  several adds them all.
- Unknown fields are ignored on import and not written on export.

### 3.2 Depth

Every body, hand and face point has an extra **depth** `z` (default `0`, in
canvas pixels, positive = towards the viewer). It is used only by the 3D
preview. Since OpenPose JSON has no place for it, it is saved only in the
project file and in the autosave.

### 3.3 Project file

A `*.openpose-project.json` file holds everything needed to resume editing.
The autosave (F6) uses the same structure:

```json
{
  "format": "openpose-web-project",
  "version": 1,
  "name": "pose",
  "canvas": { "width": 512, "height": 768 },
  "people": [
    {
      "id": "…",
      "name": "Person 1",
      "body": [{ "x": 0, "y": 0, "z": 0, "c": 1 }],
      "leftHand": [], "rightHand": [], "face": [],
      "editParts": { "leftHand": false, "rightHand": false, "face": false }
    }
  ],
  "reference": { "dataUrl": "data:image/png;base64,…", "x": 0, "y": 0, "scale": 1, "opacity": 0.5, "locked": false },
  "camera3d": { "yaw": 0, "pitch": 0, "distance": 1000 }
}
```

`version` lets later releases migrate older files; a file with a newer
version than the app knows is refused with a message. `name` (the pose name,
F2) is optional: files written before it existed are read as `pose`.

## 4. Features

### F1 Import

- Open a `.json` file (file picker, or drag and drop onto the page). This can
  be an OpenPose JSON or a project file, told apart by its `format` field.
- Paste a JSON text with Ctrl/Cmd+V when the canvas has focus.
- Replace the current scene, or add the imported people to it.

### F2 Canvas editor (2D)

- Draws every person with the ControlNet colours, on a canvas of the chosen
  size (preset sizes: 512², 512×768, 768×512, 1024², 832×1216; or custom).
- **Points:** drag to move; arrow keys nudge by 1 px (Shift: 10 px). Hide a
  point (`c = 0`), or show it again at a sensible place (`c = 1`). A hidden
  point stays in the editor, faded with the bones reaching it, and can still
  be selected and moved; it is never exported. One with no place (imported
  hidden, at `(0, 0)`) is not drawn.
- **Rotate bone:** with a point selected, turn the bone ending at it, and
  everything past it (a wrist carries its hand, the nose its face), about
  its parent joint, by ±15° (Shift: 5°) around x (tilt), y (swing) or z
  (roll). Tilt and swing change depth. The neck and a hand's wrist have no
  parent and turn what hangs off them about themselves. Face points have no
  bones.
- **Several points:** Shift+click adds a point to the selection or removes
  it. Dragging any selected point, or the arrow keys, moves them all as one
  undo step; *Delete* hides them all. A hand or face always follows its
  wrist or nose, hidden or not, unless its own points are selected and move
  with it anyway. A wrist or nose with no place yet takes its part along
  when it is shown.
- **Person:** select it by clicking a bone or point; move, rotate and scale it
  as a whole (hands and face follow); mirror it left↔right (swapping left and
  right points, hands included); duplicate it; delete it; rename it.
- **Front or back:** the inspector says whether the selected person faces the
  camera, faces away, or is seen from the side (from the torso's normal,
  depth included). *Turn around* swaps the left and right labels without
  moving a point, which is how OpenPose tells a front view from a back view,
  so the AI draws the other side.
- **Hands and face:** each person has three checkboxes, *Left hand*, *Right
  hand* and *Face*, unticked by default.
  - Unticked: the part is not drawn in the editor and its points can't be
    selected. It is **still exported** in the JSON and the PNG if it exists.
  - Ticked: the part is drawn and each of its points can be dragged. If the
    person has no such part yet, one is created from a default template,
    placed at the wrist (hand) or around the head (face), and scaled to the
    person. Default hand: open, fingers slightly apart and relaxed. Default
    face: neutral ("poker face").
  - Moving the wrist or head moves its hand or face along with it.
- **Templates** (see F7) to add a new person.
- **View:** zoom and pan, without changing coordinates. A toggle for point
  labels.
- **Undo / redo** for every change (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z).
- **Tabs:** each pose opens in its own tab, with its own name, people,
  reference image, 3D camera, selection and undo history. *New scene* (or
  *+*) opens an empty tab; opening a file over a pose offers *Open in new
  tab*, *Replace scene* or *Add to scene*. A tab shows the pose name;
  closing one that holds people or an image asks first. Closing the last
  tab leaves an empty one.
- **Pose name:** a text box in the toolbar names the scene and its tab. Exports are
  named after it (`<name>.json`, `<name>.png`, `<name>.openpose-project.json`,
  with characters that file systems refuse replaced by `-`). Opening a file
  takes its name; it defaults to `pose`. The name is saved in the project
  file, but not in the OpenPose JSON.
- **Layout:** the side panels are resized by dragging their border (or with
  the keyboard on the focused border: arrows, Home, End, Enter to collapse
  and restore). Their default width is the maximum; at the minimum only the
  border is left. Widths are remembered in the browser.
- Selecting a point shows its name, x, y and z, all editable.

### F3 Reference image

- Load it by upload, drag and drop, or paste from the clipboard.
- Adjust position, scale and opacity; lock it so it can't be moved by mistake.
- "Fit canvas to image" sets the canvas size to the image size.
- Never included in the OpenPose JSON or the PNG; kept in the project file
  and the autosave.

### F4 Depth and 3D preview

- When a point is selected, a depth slider sets its `z`. *Point depth to 0*,
  *Depth to 0* (the person) and *All depth to 0* (everyone) flatten depth
  back, one undo step each.
- A 3D view shows every person in 3D: bones as lines, points as spheres, in
  the ControlNet colours. The camera orbits, zooms and pans.
- A **facing arrow** for each person, from the chest, pointing along the
  normal of the plane through both shoulders and the hips.
- Clicking in the 3D view selects a person or point. Dragging a point moves
  it on the plane facing the camera, so from any camera but the front one
  it changes depth; Shift+drag changes only depth, with vertical movement.
  One drag is one undo step. Hidden points show faded, as in F2.
- Layout: the 3D view sits next to the canvas, and can be collapsed. *3D in
  the middle* swaps the two: the 3D view fills the middle and the canvas
  moves to the side panel.

#### Re-rendering from another camera

- The current pose is what a **front camera** sees: in front of the pose,
  looking straight at it (yaw 0°, pitch 0°).
- The 3D view's camera is that camera. Orbit it, or use the *Turn around*
  (yaw, −180°…180°) and *Height* (pitch, −89°…89°) sliders, which work
  without a mouse and without WebGL.
- While the camera is not at the front, the 2D canvas previews the pose as
  this camera sees it, over the faded current pose. The data does not
  change.
- *Re-render from this camera* replaces every person's points with that
  view (one undo step), and the camera returns to the front: the new pose
  is now what the front camera sees, and can be turned again.
- The re-render is exactly the 3D view's picture: a perspective camera that
  orbits, zooms (distance) and pans (target), saved with the project. The
  3D view takes the canvas's shape, and its lens frames the canvas from the
  front camera's place, 1000 px in front of the canvas centre, which is
  also the focal length. Depth is measured from the canvas plane, so a point
  at depth 0 sits on the canvas exactly where it is drawn, and a nearer
  point is drawn larger. In the 3D scene each point therefore sits where
  the front camera would see it, and a re-render keeps the 3D shape.
- Hidden points turn too (hands and faces stay attached); one with no place
  (`(0, 0)`) is left alone. A point behind the camera is hidden. Left and
  right labels are kept, so a camera behind the pose gives a back view
  (F2, *front or back*). *Back to front* resets angle, zoom and pan.
- A pose is only as 3D as its depths: with every `z` at 0, a side view
  flattens it into a line. *Guess depth* fills them in (one undo step, for
  every person):
  - A bone looks shorter when it points towards or away from the camera.
    With typical adult proportions (relative to the neck-to-hip length), its
    missing depth is `√(true length² − seen length²)`. The person's size
    comes from the least foreshortened bone.
  - Which way a bone points cannot be seen, so: arms reach forward, knees
    come forward, shins go back, the nose is in front of the neck, and a
    short torso leans its top towards the camera. "Forward" is towards the
    camera for a front view and away for a back view. Narrow shoulders turn
    away on the side the nose turned to.
  - The neck is at depth 0. Hands and face move with their wrist and nose.
  - It needs the neck and the shoulders or one whole limb; people without
    them are left alone, and a notice names them. Any point can then be
    corrected with its depth slider.

### F5 Export

| Export | Contents |
| ------ | -------- |
| OpenPose JSON | §3.1, download as `<pose name>.json` |
| Skeleton PNG | The standard ControlNet drawing (coloured bones and points on black, hands and face included), at canvas size |
| Clipboard | Copy the JSON as text, or the PNG as an image |
| Project file | §3.3 |

The PNG rendering must match ControlNet's own `draw_pose` (bone thickness,
point radius, colours, opacity), so that a pose drawn by ControlNet's
preprocessor and the same pose drawn here look the same.

### F6 Autosave

- Every open tab (scene, reference image, 3D camera) and which one is active
  are saved in the browser (IndexedDB) shortly after each change, and
  restored on the next visit. Undo history is not saved.
- A save from before tabs is restored as one tab.
- Nothing leaves the browser. If storage fails (private mode, quota), a
  notice says that work is only kept by exporting a project file.

### F7 Pose templates

- Built in: standing, T-pose, sitting, walking, running, kneeling, crouching,
  arms raised, waving.
- A **template library** panel lists them with a small preview, filterable by
  name and category; clicking one adds a person to the scene.
- Poses come from **existing free collections** first, and are authored for
  this project only to fill gaps. A collection qualifies only if its licence
  allows redistribution and modification (CC0, CC-BY, MIT, Apache-2.0…).
  Share-alike (CC-BY-SA) needs a check first, and no-derivatives or
  non-commercial licences are refused.
- Imported poses are **stored in the repo** (`frontend/src/templates/`),
  converted to the project format, never fetched at runtime.
- **Sources chosen** (checked 2026-12-11 against each repository's LICENSE
  file and pose files):

  | Collection | Author | Licence | What it has | Conversion |
  | ---------- | ------ | ------- | ----------- | ---------- |
  | [ComfyUI-OpenPose-Studio](https://github.com/andreszs/ComfyUI-OpenPose-Studio) `poses/` | andreszs | MIT (© 2026 andreszs) | ~114 poses: 11 multi-pose collections (sitting, walking, jumping, leaning, hugging, back-to-back, seiza, wariza, reference sheet, dynamic, gestures) and 26 single poses in `misc/` (standing, running, kneeling, raised arms, pointing, crossed arms…). Some poses have 2 people. `gestures` has hand keypoints. No face data. | Already ControlNet JSON, COCO-18, 512×768: split collections into one template each. |
  | [OpenPoses Collection (Civitai)](https://civitai.com/models/22214/openposes-collection) | ChrGriffin | Custom permissive grant on the model page: *"These poses are free to use for any and all projects, commercial or otherwise."* (quoted 2026-12-11) | 46 body-only poses: standing ×19, sitting ×9, dance ×5, jumping ×5, flexing ×3, laying ×3, T-pose ×2. Each also has a PNG preview. | ControlNet JSON, COCO-18, 768×768, wrapped in a one-element array. |
| [Rock's Simple OpenPose Editor](https://github.com/rock-stevens/rocks-simple-openpose-editor) `rkopenpose.html` | Rock Stevens | MIT (© 2025 Rock Stevens) | 20 body-only presets: arms open (front, left), facing left/right, leg up, hand on hip, squat (front, left, right), standing (arms out, front), walking side view. | Presets are JS objects (`dataSet1`…) with 18 nodes in COCO-18 order: extract once with a script and convert to ControlNet JSON. |

  ChrGriffin's grant does not name redistribution or modification
  explicitly; "any and all projects" is read as covering both. If the author
  ever objects, their poses are removed.

- **Sources left out:**

  | Collection | Why |
  | ---------- | --- |
  | [pose-depot](https://github.com/a-lgil/pose-depot) | Rendered PNGs only, no keypoints; its Apache-2.0 licence is for the repo, and does not clearly cover the images. |
  | [openpose-controlnet-recipes](https://github.com/generativelabs/openpose-controlnet-recipes) | MIT, but only 3 skeleton PNGs, no JSON; the poses are covered by the two sources above. |
    | COCO person keypoints | Annotations are commonly described as CC BY 4.0, but the official terms could not be checked, and its 17-point format needs curating. Can be revisited. |

- **Built-in list coverage:** standing, sitting, walking, running, kneeling,
  crouching (squat), arms raised and **T-pose** come from the sources above.
  **Waving** is authored for this project. Gestures that may offend
  (`middle finger left/right hand`) are not imported.
- **Default parts:** the default open hand is derived from the *shrug with
  open palms* pose (ComfyUI-OpenPose-Studio `gestures`), with the fingers
  spread slightly. No source has face data, so the neutral face (70 points)
  is authored for this project.
- **Credits:** `frontend/src/templates/SOURCES.md` records, for each
  collection, its name, author, URL, licence, the date it was copied and the
  poses taken from it. Each collection's licence is kept verbatim in
  `frontend/src/templates/licenses/<collection>.LICENSE`: the two MIT
  licences require their copyright and licence notice, and the Civitai file
  holds ChrGriffin's quoted grant, the page URL and the date it was quoted. The app has an *About / Credits* panel built from the same
  data, and each template's preview shows its author.
- **Your own folders:** *Add folder…* in the library picks a folder on the
  computer. Its `.json` files (subfolders included) are read in the browser:
  OpenPose JSON, sd-webui-openpose-editor arrays (one template per pose) and
  project files. Subfolders become categories; files that are not poses are
  skipped and listed in a notice. A *Source* menu shows the built-in poses,
  one folder, or all of them. The folder's poses are kept in IndexedDB (a
  copy: later changes on disk need the folder added again) until *Remove
  folder*. Nothing is uploaded.

## 5. Non-functional requirements

- **Privacy:** no backend, no analytics, no external requests.
- **Accessibility:** every action can be done with the keyboard; controls have
  labels; the UI meets WCAG 2.2 AA (contrast and target size included). This
  is checked automatically, see §7.
- **Language:** English UI.
- **Robustness:** a broken file shows an error and leaves the scene untouched.

## 6. Architecture

```
frontend/src/
├── model/       types, COCO-18 / hand / face definitions, colours, geometry
├── io/          parse + validate + serialize (OpenPose JSON, project file)
├── render/      2D drawing, shared by the editor canvas and the PNG export
├── editor/      Zustand store: scene, selection, commands, undo/redo
├── persistence/ autosave to IndexedDB
├── templates/   bundled poses + SOURCES.md
├── preview3d/   React Three Fiber view
└── ui/          React components (toolbar, panels, canvas, dialogs)
```

- `model/`, `io/` and `render/` are pure TypeScript, with no React, so they
  are easy to test.
- **State:** a [Zustand](https://zustand.docs.pmnd.rs/) store. Components
  subscribe to slices, so dragging a point re-renders only what depends on
  it. Every change is a command applied by a reducer inside the store, which
  is what makes undo/redo work.
- **3D:** [React Three Fiber](https://r3f.docs.pmnd.rs/) with
  [drei](https://drei.docs.pmnd.rs/) helpers (orbit controls, arrows); it
  reads the same store.
- **Hosting:** GitHub Pages. A GitHub Actions workflow builds and deploys on
  every push to `main` that passes `just check`. Vite's `base` is set to the
  Pages path (`/OpenPoseWebGUI/`). The workflow follows the template's rules:
  actions pinned to commit SHAs, least-privilege `permissions:`,
  `harden-runner`, `timeout-minutes`, and `just lint-workflows` (actionlint,
  zizmor) added to the dev shell and `just check`.

## 7. Testing

- **Unit** (Vitest): parsing and validation (valid, invalid and edge-case
  fixtures, normalized coordinates), export round trips, confidence
  handling, geometry (rotate, scale, mirror, facing direction, hands following
  wrists), commands and undo/redo, project file migration.
- **Rendering:** compare the PNG for reference poses against images made by
  ControlNet's `draw_pose`, kept in `src/render/__fixtures__/`. A browser
  canvas always antialiases, so the PNG export uses its own aliased rasteriser
  (`render/rasterize.ts`) with OpenCV's integer algorithms; the editor canvas
  keeps smooth drawing. The reference images are drawn by
  `__fixtures__/make_fixtures.py` with real OpenCV (run through `nix-shell`:
  the one helper that is not standard-library only, as it must call OpenCV).
- **Accessibility** ([axe-core](https://github.com/dequelabs/axe-core)), on
  every run of `just check`:
  - component tests run axe on each rendered panel and dialog (WCAG 2.0–2.2
    A/AA and best practices; colour contrast is skipped there, as jsdom
    cannot compute colours);
  - Playwright tests run `@axe-core/playwright` on the real app in Chromium
    and Firefox (empty editor, a selection, every dialog, an error notice),
    contrast included, and check a keyboard-only flow (focus moves into a
    dialog and back out).
- **Components** (Testing Library): import, select, edit, hand/face
  checkboxes, export flows.
- **End-to-end** ([Playwright](https://playwright.dev/)), from M1, in
  Chromium and Firefox: real drag and drop, clipboard, downloads, canvas
  pixels, autosave across a reload. Browsers come from Nix
  (`playwright-driver.browsers`), so the `@playwright/test` npm version must
  match the nixpkgs one; `just e2e` runs them and `just check` includes them.
- **Coverage:** at least 90% of lines in `model/`, `io/`, `render/`,
  `editor/` and `persistence/`.

## 8. Milestones

1. **M1 Read and show:** import the JSON (normalized included), draw it on
   the 2D canvas, export the JSON again (round trip). Playwright set up. Deploy
   to GitHub Pages.
2. **M2 Edit:** move points, act on whole people, undo/redo, autosave.
3. **M3 Templates:** re-check the sources' licences, import their poses
   with their credits, author the T-pose, waving pose and default face,
   template library, credits panel.
4. **M4 Hands and face:** per-person checkboxes, editing, default part
   templates.
5. **M5 Reference image.**
6. **M6 Exports:** PNG, clipboard, project file.
7. **M7 Depth and 3D preview.**

## 9. Decisions

| # | Topic | Decision |
| - | ----- | -------- |
| 1 | Format | ControlNet-style OpenPose JSON, COCO-18 body; no BODY_25. |
| 2 | 3D | 2D editing with editable depth per point; in the 3D view points can be dragged, nothing else. |
| 3 | People | Several people per scene. |
| 4 | Exports | JSON, skeleton PNG, clipboard, project file. |
| 5 | Hands and face | Editable in v1, opt-in by a checkbox per person and part, unticked by default; unticked parts are still exported. |
| 6 | Confidence | Keep imported values; new or re-shown points get 1; hidden points get 0. |
| 7 | Normalized coordinates | Auto-detected on import and converted to pixels, with a notice. |
| 8 | Autosave | Yes, in IndexedDB. |
| 9 | Templates | Standing, T-pose, sitting, walking, running, kneeling, crouching, arms raised, waving, plus a browsable library of freely licensed poses. |
| 10 | State | Zustand. |
| 11 | 3D library | React Three Fiber + drei. |
| 12 | E2E tests | Playwright from M1, Chromium and Firefox. |
| 13 | Hosting | GitHub Pages, deployed by GitHub Actions. |
| 14 | Template sources | Existing freely licensed pose collections, copied into the repo with proper credits; poses are authored by us only to fill gaps. Chosen: ComfyUI-OpenPose-Studio (MIT), Rock's Simple OpenPose Editor (MIT), and ChrGriffin's OpenPoses Collection (Civitai, free for any use); see F7. |
| 15 | Default parts | Hands: open, fingers slightly apart and relaxed. Face: neutral ("poker face"). |
| 16 | Accessibility tests | axe-core in component tests (jsdom) and in Playwright (real browsers, contrast included), part of `just check`. |
| 17 | PNG rendering | Exported through an aliased rasteriser that copies OpenCV's algorithms, so it matches ControlNet's `draw_pose`; the editor canvas stays antialiased. |
| 18 | User pose folders | Picked with `<input webkitdirectory>` and copied into IndexedDB; the File System Access API would keep a live link but is Chromium-only. |
| 19 | Front / back | Turning around swaps left and right labels; positions are unchanged. |
| 20 | Tabs | Several poses open at once, one per tab, each with its own undo history; all autosaved. Tabs are plain buttons (each has a close button, which ARIA tabs cannot hold). |
| 21 | Camera re-render | Perspective, exactly as the 3D view shows it, panning and zoom included. The front camera stands 1000 px from the canvas, which is also the focal length, so it sees the pose unchanged and every depth is consistent with the 2D image. |
| 22 | Depth guess | From bone foreshortening and typical proportions, with fixed rules for the direction a bone points; no machine-learning model (it would mean a large download or a server). |

## 10. Open questions

None at the moment.
