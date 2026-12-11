# OpenPose Editor

A frontend-only web app to import, edit and export
[OpenPose](https://github.com/CMU-Perceptual-Computing-Lab/openpose) JSON
files. Everything runs in the browser: no backend, no upload.

The product specification lives in
[`docs/Specifications.md`](docs/Specifications.md).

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
| Build / dev server | [Vite](https://vite.dev/) |
| Tests | [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/) (jsdom) |
| Lint | [oxlint](https://oxc.rs/docs/guide/usage/linter), shellcheck, hadolint |
| Containers | Docker (root daemon) + Docker Compose |

```
.
├── flake.nix, nix/        dev shell; one pinned tool per nix/<tool>.nix
├── justfile               every command
├── docker-compose.yml     dev container (Vite, hot reload)
├── .githooks/             commit-msg: Conventional Commits + signed commits
├── docs/                  specification, troubleshooting notes
└── frontend/              the app
    ├── Dockerfile         release image: static build served by `serve`
    ├── Dev.Dockerfile     dev image used by docker-compose.yml
    └── src/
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
