# The 3D preview shows "needs WebGL" in Playwright

**Error:** in screenshots taken by Playwright, the 3D preview panel says
"The 3D preview needs WebGL, which this browser does not offer", in both
Chromium and Firefox.

**Occurrences:** 2026-12-11 (WSL2, Nix `playwright-driver.browsers` 1.64.1,
headless; also with `channel: "chromium"` and `--enable-unsafe-swiftshader`).

**Cause:** the headless browsers find no GPU and no software GL in this
environment, so `getContext("webgl2")` and `getContext("webgl")` return null.
The app then shows its fallback message, which is the intended behaviour.

**Solution:** none needed for the test suite: the end-to-end tests do not
depend on the 3D view. Check the 3D preview by hand in a desktop browser
(`just dev`). If a GL-capable runner is available later, a Playwright test
can be added for it.
