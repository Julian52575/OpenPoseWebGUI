# axe fails on the 3D preview in CI only

**Error:** in the GitHub Actions run, the Chromium accessibility checks fail
with `aria-prohibited-attr: Elements must only use permitted ARIA attributes
→ div[aria-label="3D preview, camera yaw 0°"]`. The same tests pass locally
and in Firefox.

**Occurrences:** 2026-12-11, first run of the *Check and deploy* workflow
(ubuntu-24.04 runner); the deploy was skipped.

**Cause:** `<Canvas>` from `@react-three/fiber` passes `aria-label` to its
wrapper `<div>`, which has no role, and ARIA forbids naming a generic
element. Chromium on the runner has software WebGL, so the 3D preview is
drawn there; locally (see `no-webgl-in-headless-browsers.md`) and in CI
Firefox it is replaced by the "needs WebGL" hint, which hid the problem.

**Solution:** give the canvas wrapper `role="img"` so the label is allowed.
`preview3d/Preview3D.a11y.test.tsx` renders the wrapper without WebGL and
runs axe on it, so this is caught locally too.
