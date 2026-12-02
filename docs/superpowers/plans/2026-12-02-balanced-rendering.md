# Drive Mad Balanced Rendering Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline. Approval and implementation scope were supplied by the user on 2026-12-02.

**Goal:** Ship Balanced rendering with DPR <= 1.5, unchanged AA and consistent fullscreen sizing.

**Architecture:** A narrow staging transform rewrites the pinned wrapper's resize/DPR/fullscreen seams. Native game bytes stay unchanged. Runtime regression checks run on the packaged artifact before upload.

**Tech Stack:** Node 26, node:test/vm, Playwright Chromium, existing immutable R2 publisher.

**Spec:** `docs/superpowers/specs/2026-12-02-balanced-rendering-design.md`

## Global Constraints

- DPR maximum 1.5; preserve smaller DPR and antialiasing.
- Do not change upstream HTML, WASM/data, physics, tick timing, save schema or CSS layout.
- Guard canvas assignments only; retain informC/native initialization notifications.
- Synchronize both DOM fullscreen notification and Emscripten high-DPI fullscreen strategy.
- Use existing pinned reusable publisher; publish checked artifact, ready receipt last.

## Review Focus

- Native DPR 1/1.25 must not become 1.5; fractional backing dimensions must settle without repeated writes.
- Resize before native readiness must size canvas without calling uninitialized WASM.
- Fullscreen enter/exit must not temporarily allocate at uncapped DPR or report native DPR 1.
- Source drift must fail build instead of silently dropping upstream behavior.
- Gameplay/menu hit targets and save progress must survive rotation, fullscreen and reload.

### Task 1: Stage Balanced rendering and prove behavior

**Files:** `.funnygames/rendering.mjs`, `.funnygames/rendering.test.mjs`, `.funnygames/build-lib.mjs`.

**Interface:** `adaptRendering(html: string): string` validates and transforms known wrapper seams.

- [x] Add tests executing the real adapted resize/DPR/fullscreen functions in VM; verify high/low/fractional DPR, unchanged writes, pre-init, fullscreen scale modes, notifications and drift rejection.
- [x] Run `node --test .funnygames/*.test.mjs`; observe behavior failures against current code.
- [x] Implement the minimal transform; rerun full adapter suite to green.

### Task 2: Verify packaged mobile/fullscreen gameplay in CI

**Files:** `.funnygames/check-rendering.mjs`, `.github/workflows/r2-release.yml`, `.funnygames/README.md`.

**Interface:** `node .funnygames/check-rendering.mjs .release/bundle` checks the packaged artifact without production credentials, using the pinned platform's Playwright and manifest reader.

- [x] Add a browser regression harness for DPR3/AA, dimension guard, portrait/landscape, DOM/native fullscreen enter/exit, real gameplay and persisted save, plus trusted touch win.
- [x] Demonstrate its key rendering assertions fail on a pre-change build; run successfully on the changed artifact.
- [x] Add the check before artifact upload; document behavior and test command.
- [x] Run full adapter tests, existing smoke build and new packaged browser check; verify native asset hashes match previous build.
- [x] Obtain a fresh branch review and fix material findings with regression tests.
- [ ] Create PR, follow CI and complete the authorized release workflow (publication evidence recorded separately).
