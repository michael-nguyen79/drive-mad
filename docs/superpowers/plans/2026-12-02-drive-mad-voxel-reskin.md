# Drive Mad Voxel Reskin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans task-by-task. Track completion with checkboxes and evidence in the plan workspace.

**Goal:** Replace vehicle/decor silhouettes and audio with verified source assets, capture and inspect every vehicle configuration, and retain only demonstrated gameplay-safe physics improvements.

**Architecture:** Keep the original WASM and Balanced adapter. Apply lossless, version-preserving patches to native voxel spans and repack the resource table at build time. Separate native content, art conversion, audio, and browser acceptance checks.

**Tech Stack:** Node.js ESM, native zlib/Buffer, Playwright from the pinned infra checkout, OBJ/MTL source meshes, ffmpeg for offline audio conversion.

**Spec:** `docs/superpowers/specs/2026-12-02-drive-mad-voxel-reskin-design.md` (approved by user 2026-12-02).

## Global Constraints

- Preserve native WASM, version-30 game payload, game/save identity, existing levels and core gameplay.
- Keep DPR maximum 1.5 and antialiasing enabled.
- Retain original input checksums and record replacement asset/license/output hashes.
- Capture and view each vehicle configuration before matching replacement silhouettes; preserve special-wheel and articulated mechanics.
- Do not claim iPhone performance from SwiftShader or rights to the retained runtime from replacement-asset CC0.
- Work in isolated branch `codex/drive-mad-voxel-reskin`; no portal changes or renderer interception prototypes.

## Review Focus

- Scientific-notation file offsets and variable-length replacements must not corrupt later files: Task 1 tests.
- Vehicle glue/component bounds and wheel radii can change physics: Task 4 signatures and actual replay comparisons.
- Rapid pause/resume/retry/visibility transitions must not stack or autoplay music: Task 3 state-machine and browser checks.
- Late-game unique vehicles and stock terrain must not silently remain unreviewed: Task 2 inventory and Task 6 capture coverage.
- Build/output drift and old saves must fail safely or retain compatibility: Tasks 5–6 artifact and persisted-progress checks.

### Task 1: Lossless native content and resource repacking

**Files:** create `.funnygames/native-content.mjs`, `.funnygames/native-content.test.mjs`, minimal pinned fixture if needed.

**Interfaces:** `readPackIndex(html) -> entries`; `unpackData(html,data) -> Map<string,Buffer>`; `repackData(html,data,replacements) -> {html,data,index}`; `decodeGame(compressed) -> {raw,version,idOffset,prefabs}`; `patchGameVoxels(compressed,Map<rawId,Uint8Array>) -> Buffer`. Prefabs expose voxel spans, type/collider/default, group, grid/settings/connection spans and raw flags without normalizing unknown fields.

- [ ] Write/run RED tests: complete contiguous 249-file table including `51e3`; grow/shrink replacements; reject traversal/overlap/truncation/unknown file; decode pinned game 169 records/100 levels; no-op raw byte equality; preserve version/opaque bytes; patch only an approved 3072-byte voxel span.
- [ ] Implement bounded parsing and raw-span patching; retain original compressed bytes for no-op.
- [ ] Run GREEN tests and existing adapter suite; commit only owned module/tests/fixtures.

### Task 2: Baseline vehicle capture and visual inventory

**Files:** create `.funnygames/capture-vehicles.mjs`; evidence under `docs/superpowers/reports/2026-12-02-drive-mad-vehicles/`.

**Interfaces:** CLI accepts immutable entrypoint/output and captures level index/name/PNG/runtime errors. A JSON inventory maps every 0–99 level to viewed image, visual family, wheel/attachment features and candidate donor. QA progress is isolated; never changes production/user saves.

- [ ] Capture all 100 initial level configurations through the real runtime/menu in disposable browser contexts; mark restricted/unavailable configurations explicitly rather than skipping.
- [ ] View contact sheets and individual representatives at enough resolution to identify each distinct vehicle. Add further frames where the initial view hides a unique feature.
- [ ] Match offroad/monster-truck, SUV/pickup, long chassis, articulated, special wheel and non-car variants individually. Browse additional creator packs if the existing donor set lacks a faithful match; verify their licenses.
- [ ] Check every level has capture/error status and every distinct family has an inspected representative; record vehicle/decor choices and preserve baseline screenshots for before/after review.

### Task 3: Licensed SFX replacements and browser music

**Files:** create `.funnygames/reskin-audio.mjs`, `.funnygames/reskin-audio.test.mjs`, `.funnygames/skin/audio/` selected output files and provenance/licenses. Do not edit build integration owned by Task 5.

**Interfaces:** `audioReplacements() -> Map<virtualPath,Buffer>` for the 15 existing WAV events; `audioWebAssets() -> Map<releasePath,Buffer>` for music; `adaptAudioHtml(html) -> html` embeds a standalone controller. Preserve virtual filenames. Controller uses verified `poki_gameplay_start/stop` imports (`pokiEnsureStart/Stop`) for real gameplay transitions, plus gesture/visibility handling.

- [ ] Write/run RED tests for exactly mapped audio roles, valid replacement WAVs/source hashes, no autoplay before gesture, pause/menu/hidden mute, rapid resume/retry without duplicate players, mute persistence and autoplay rejection handling.
- [ ] Inspect/audition selected source sounds. Use appropriate engine/scrape/squeak/splash/impact/coin/error events; do not replace all with generic clicks. If approved packs lack an engine loop, source a verified CC0 alternative or author a clearly recorded original loop.
- [ ] Convert/pin a compact Juhani Level 1 loop with source/conversion records. Implement the state controller without guessed native memory fields or production credentials.
- [ ] Run GREEN unit checks and a real browser gesture/pause/resume audition; commit owned files only.

### Task 4: Shape conversion and conservative collider guards

**Files:** create `.funnygames/voxel-art.mjs`, `.funnygames/voxel-art.test.mjs`, `.funnygames/reskin-content.mjs`, `.funnygames/reskin-content.test.mjs`, `.funnygames/skin/` donor selections, converted voxel data and coverage/provenance.

**Consumes:** Task 1 codec and Task 2 viewed inventory. **Produces:** `reskinContent(files) -> {replacements,coverage,physicsReport}`; deterministic OBJ group/MTL color conversion and native voxel patches.

- [ ] Write/run RED tests for native voxel ordering/color flags, known OBJ grouping/material input, deterministic fitting/quantization, no unknown prefab edits and collider/glue-component guard violations.
- [ ] Fit donor body/wheel groups per inspected vehicle family; introduce actual silhouette changes, not only recolor. Begin with one car and a collider-None decoration; prove native boot, visual quality and collision/replay guard before wider edits.
- [ ] Preserve required glue-connected component envelopes, pivots, center/radius and behavior; use a separately following shell only if runtime evidence proves it safe. Reject unsafe shape edits and revise the art locally before changing handling.
- [ ] Expand to all intended vehicle/decor/stock visual families; mark retained original material with reason and license in coverage rather than claiming total replacement.
- [ ] Run GREEN codec/art checks and initial before/after browser comparison; commit changes with capture evidence.

### Task 5: Build integration and measured physics audit

**Files:** modify `.funnygames/build.mjs`, `.funnygames/build-lib.mjs`, relevant tests/README; add diagnostic evidence script/report if needed.

**Consumes:** Tasks 1, 3, 4. Source input verification remains unchanged. Repack output before extracting runtime menu/font resources; regenerate file metadata and package size; emit music/notices/coverage and exact hashes.

- [ ] Write/run RED integration checks for replacement lengths/offsets, unchanged WASM/save/schema/DPR, correct staged music URLs, dependency packaging and complete source notices.
- [ ] Integrate deterministic staging; no runtime network dependency on donor sites or unsigned HTML archives.
- [ ] Record controlled baseline/candidate driving, articulated/bridge/contact-heavy samples. Audit actual zero-force/gravity/setup wake patterns; change only an observed unnecessary operation with a covering regression and measured benefit.
- [ ] Keep existing physics unchanged if no safe benefit is demonstrated. Do not reduce tick rate, remove essential joints or hide offscreen physics objects.
- [ ] Run unit/build checks and commit production integration.

### Task 6: Full artifact acceptance, visual review and release

**Files:** extend `.funnygames/check-rendering.mjs` or add `.funnygames/check-reskin.mjs`; reports and acceptance evidence; workflow only if a separate new check is required.

- [ ] Capture the reskinned artifact for all level entries and view every matched vehicle family against baseline, enlarging any poor/ambiguous match. Fix wheel size/clearance/silhouette issues before release.
- [ ] Run existing 14 adapter tests, native/art/audio tests, exact packaged gameplay/touch/fullscreen/save checks, music lifecycle checks, missing-asset/page/GL-error checks and representative replay/profile comparisons.
- [ ] Fresh independent whole-branch review; address material findings with RED→GREEN regressions, then final green checks.
- [ ] Use the authorized PR/checks/merge/immutable-R2 workflow once acceptance passes. Verify exact published receipt/public artifact and report coverage, actual physics changes, device-testing limits and new playable URL.
