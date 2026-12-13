# OpenPose Editor

A frontend-only web app to import, edit and export
[OpenPose](https://github.com/CMU-Perceptual-Computing-Lab/openpose) JSON
files.    
It handles multiple skeleton, multiple scenes and a 3d view whose camera POV can alter the skeleton !    

<img width="1671" height="1321" alt="image" src="https://github.com/user-attachments/assets/9498be6b-0468-407f-b8a6-158d3ecee8fd" />

**Use it right now at  https://julian52575.github.io/OpenPoseWebGUI/ !**

## What it does

- Import ControlNet OpenPose JSON (COCO-18 body, hands, face; normalized
  coordinates and sd-webui-openpose-editor arrays too) by file picker, drag
  and drop or paste, replacing the scene or adding to it.
- Edit several people on a 2D canvas: drag points (Shift+click to move
  several at once), move / rotate / scale / mirror / duplicate people, turn
  a person around (front ↔ back), hide and show points, opt-in hand and face
  editing, undo / redo, zoom and pan, keyboard nudging.
- 177 pose templates from freely licensed collections (credits in
  *About*), your own pose folders (kept in the browser), and a reference
  image to trace over.
- Several poses at once, one per tab.
- Depth per point and a 3D preview with each person's facing arrow; turn
  its camera and re-render the pose as seen from there; *Guess depth* fills
  in depth for flat poses from their bone lengths. Drag points in the 3D
  view to set their depth, rotate bones about x, y and z, and swap the 3D
  view into the middle.
- Name the pose, then export the JSON, the ControlNet skeleton PNG (pixel-matched to `draw_pose`),
  either to the clipboard, or a project file; autosave in IndexedDB.
- Works offline once loaded; makes no network requests.

## Quick start

```bash
nix develop        # enter the dev shell (first run downloads the tools)
just install       # install the locked npm dependencies
just dev           # Vite dev server on http://localhost:3000
just               # list every command
```

Or in Docker (the host's root daemon): `just up -d`, then
<http://localhost:8000>.

## The stack

| Layer | Tool |
| ----- | ---- |
| Dev environment | [Nix flake](flake.nix) (`nix develop`, or `direnv allow` once) |
| Task runner | [just](https://just.systems/) ([`justfile`](justfile)) |
| UI | [React](https://react.dev/) 19 + [TypeScript](https://www.typescriptlang.org/) (strict) |
| State | [Zustand](https://zustand.docs.pmnd.rs/) (commands + undo/redo) |
| 3D preview | [React Three Fiber](https://r3f.docs.pmnd.rs/) + [drei](https://drei.docs.pmnd.rs/) |
| Build / dev server | [Vite](https://vite.dev/) |
| Tests | [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/) (jsdom), [Playwright](https://playwright.dev/) (Chromium, Firefox) |
| Accessibility | [axe-core](https://github.com/dequelabs/axe-core) in component and end-to-end tests (WCAG 2.2 AA) |
| Lint | [oxlint](https://oxc.rs/docs/guide/usage/linter), shellcheck, hadolint, actionlint, zizmor |
| Hosting | GitHub Pages, deployed by [`.github/workflows/pages.yml`](.github/workflows/pages.yml) |
| Containers | Docker (root daemon) + Docker Compose |

```
.
├── flake.nix, nix/        dev shell; one pinned tool per nix/<tool>.nix
├── justfile               every command
├── docker-compose.yml     dev container (Vite, hot reload)
├── .githooks/             commit-msg: Conventional Commits + signed commits
├── docs/                  specification, troubleshooting notes
├── scripts/               Python helpers (template import)
└── frontend/              the app
    ├── Dockerfile         release image: static build served by `serve`
    ├── Dev.Dockerfile     dev image used by docker-compose.yml
    ├── e2e/               Playwright end-to-end and accessibility tests
    └── src/
        ├── model/         types, COCO-18 / hand / face, geometry, default parts
        ├── io/            parse, validate, serialize (OpenPose JSON, project file)
        ├── render/        2D drawing and the ControlNet-exact PNG rasteriser
        ├── editor/        Zustand store, commands, hit testing
        ├── persistence/   IndexedDB autosave
        ├── templates/     bundled poses, SOURCES.md, licences
        ├── preview3d/     React Three Fiber view
        └── ui/            components
```

## Release image

`just image` builds `openpose-web:local`, which serves the static build on
port 3000 as an unprivileged user:

```bash
docker run --rm -p 127.0.0.1:8080:3000 openpose-web:local
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md): Conventional, signed commits, and
`just check` green before anything lands on `main`.
