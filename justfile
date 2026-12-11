set dotenv-load := true
set shell := ["bash", "-eu", "-c"]
# Recipes also get their arguments as "$@", so quoted arguments stay intact.
set positional-arguments := true

compose := "docker compose"

# List available recipes
default:
    @just --list

#### Frontend (host, through the Nix shell's Node.js)

# Install the frontend's locked dependencies
install:
    cd frontend && npm ci

# Start the Vite dev server on the host
dev *args:
    cd frontend && npm run dev -- "$@"

# Run the tests once (extra arguments go to vitest)
test *args:
    cd frontend && npx vitest run "$@"

# Re-run the tests on every save
test-watch:
    cd frontend && npm run test:watch

# Run the tests with a coverage report (frontend/coverage/); fails under 90 % of lines in the core folders
coverage:
    cd frontend && npm run test:coverage

# End-to-end and accessibility tests in Chromium and Firefox, on the production build (extra arguments go to playwright)
e2e *args:
    cd frontend && npx playwright test "$@"

# Lint the TypeScript sources
lint:
    cd frontend && npm run lint

# Type-check without emitting
typecheck:
    cd frontend && npm run typecheck

# Build the static site into frontend/dist/
build:
    cd frontend && npm run build

# Everything that must pass before a commit lands on main
check: lint typecheck coverage build e2e lint-shell lint-docker lint-workflows
    nix flake check --no-build

#### Lint (repository tooling)

# shellcheck the git hooks
lint-shell:
    shellcheck .githooks/*

# actionlint and zizmor on the GitHub Actions workflows
lint-workflows:
    actionlint
    zizmor --offline .github/workflows

# hadolint every Dockerfile (runs the hadolint image, nothing to install)
lint-docker:
    for f in frontend/*Dockerfile; do docker run --rm -i -v "$PWD/.hadolint.yaml:/.config/hadolint.yaml:ro" docker.io/hadolint/hadolint:v2.16.1-alpine hadolint - < "$f"; done

#### Templates

# Rebuild frontend/src/templates/poses.json from the credited sources: `just templates <studio checkout> <rkopenpose.html> <civitai zip>`
templates studio rock civitai:
    python3 scripts/import_templates.py "$1" "$2" "$3"

#### Container (host's root Docker daemon)

# Start the dev container. Pass `-d` to detach.
up *args:
    {{compose}} up "$@"

# Stop the dev container
down *args:
    {{compose}} down "$@"

# Show container status
ps:
    {{compose}} ps

# Follow logs
logs *args:
    {{compose}} logs -f "$@"

# Rebuild the frontend image from scratch and recreate it
rebuild:
    {{compose}} build --no-cache frontend
    {{compose}} rm -sf frontend
    # a stale node_modules volume would hide the image's fresh dependencies
    docker volume rm -f "$({{compose}} config --format json | jq -r .name)_frontend-node-modules" >/dev/null
    {{compose}} up -d frontend

# Open a shell in the running frontend container
sh:
    {{compose}} exec frontend sh

# Build the release image (static files served by `serve`): `just image openpose-web:dev`
image tag="openpose-web:local":
    docker build -t "{{tag}}" frontend

# Stop the stack and delete its images and volumes
nuke:
    #!/usr/bin/env bash
    set -euo pipefail
    read -rp "Delete this project's containers, images AND volumes? type 'yes': " c
    [[ "$c" == "yes" ]] || { echo "aborted"; exit 1; }
    {{compose}} down --volumes --remove-orphans --rmi local
