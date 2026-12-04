# Drive Mad reskin acceptance — 2026-12-04

## Implemented scope

The release changes native vehicle silhouettes, wheel/tread details, cloud shapes, two stock plant resources and all 15 native event sounds. A compact background track starts after trusted input and follows the native game's pause/menu state. The packaged control works with pointer and keyboard input in windowed and fullscreen presentation.

The retained game remains the original 100-level campaign. New modular truck/SUV/cargo shapes are fitted to each original assembly; special wheels, axle layouts, trailers, excavator joints, moving platforms and other puzzle mechanisms retain their roles. No portal change is included.

| Material | Actual change |
| --- | --- |
| Campaign vehicles | 17 voxel-bearing body/cargo/wheel/tread records changed. Every starting level directly references at least one changed part. This is not 100 separately imported mesh files. |
| Campaign decoration | Cloud 739 replaced with an authored voxel shelf. |
| Stock decoration | FLOWERS and SHRUB replaced using selected Kenney Nature Kit meshes. |
| Event sounds | All 15 virtual WAV paths replaced with mapped Kenney clips or documented deterministic original synthesis. Existing sample counts, channels and native format preserved. |
| Music | Juhani Junkala Level 1, CC0; 594,810-byte MP3, 74.254 seconds, 32 kHz stereo/64 kbps, attenuation baked into the file. |
| Retained material | Original mountain, terrain, bridges, puzzle props, characters, UI/font, scripts and runtime. The build's complete replace/retain coverage gives each item a reason. |

Source files, conversion recipes, creator links, license notices and SHA-256 identities are committed under `.funnygames/skin/art/` and `.funnygames/skin/audio/`. Replacement-source licensing is recorded separately from retained original material; this report makes no clearance claim for the original runtime or campaign.

## Exact captured and exercised content

Frozen local release: `f422cac53e0dc678a9a39a8696475064969650bc-9000003-1`. The local server served a directory copy, not a symlink to a mutable build directory. Subsequent commits add QA/evidence/workflow documentation; the published build must retain the following native-content hashes.

| Resource | SHA-256 | Bytes |
| --- | --- | ---: |
| Original game.data | `a47bc6d455d2d1997dd1093a73a046f1353a965eba3e2436baa4e338644d8c63` | 717,057 |
| Reskinned game.data | `74c05c031f76687537cfc3f33f891b7bcc1b28548bc6b8e1034a545101f70314` | 715,959 |
| Unmodified WASM | `bac08f118aa21f4a80c9debbb442461e042a07cd8d145346918c425d26cf9f79` | 1,889,790 |
| Background MP3 | `57cd546faeda49b50b04331ffd657c901ad48c2819ce2032df021895c03ed144` | 594,810 |

Release metadata and notice links necessarily change with the final source revision and CI run identity. Native resource-table offsets/package size are regenerated after staging. All 249 resources remain contiguous and correctly referenced; unmodified resources retain their original bytes. The original game ID, native script/settings/grid/connection bytes and `/sandbox` IDBFS identity remain unchanged.

## Vehicle capture and visual inspection

[Open all 100 before/after comparisons](2026-12-02-drive-mad-vehicles/gallery.html). [Baseline inventory](2026-12-02-drive-mad-vehicles/baseline.json) and [final candidate inventory](2026-12-02-drive-mad-vehicles/reskin.json) record per-level identity, screenshot digest, runtime health and inspection status.

The baseline and final sets each contain all 100 starting configurations at 1280×720. Root visually inspected every final image in ten contact sheets, with full-resolution First Gear and larger First Gear/Moon Buggy/Excavator comparisons. Earlier baseline review identified 52 visual families and informed the offroad donor selection. All final entries report no page/asset errors, WebGL error 0 and no context loss. No native geometry-limit message was visible in the final set. This establishes startup/visual coverage, not completion of every level.

Rejected candidates are excluded: the converted boulder exceeded the native mesh budget; a simpler slab passed startup but looked detached. Mountain 724 therefore remains byte-identical. Flat black tread coloring was revised to charcoal with highlights while preserving that accepted wheel occupancy and glue flags.

![Representative original and reskinned vehicles](2026-12-02-drive-mad-vehicles/before-after.jpg)

## Verification

| Check | Observed result |
| --- | --- |
| Full Node suite | 59 passed, 0 failed, including original adapter, lossless codec, art guards, audio state machine and integration. |
| Offline art regeneration | Python converter test passed; regenerating `models.json` produced no diff. |
| Exact packaged rendering check | Passed high-DPR initialization, AA, unchanged-size resize guard, rotation, direct DOM and native Emscripten fullscreen, keyboard win, native menu, persisted reload and trusted touch win. |
| Exact packaged audio check, Chromium | Passed trusted-gesture gating, one player, keyboard/native controls, both fullscreen hit targets, pointer mute/keyboard unmute, capped DPR, native pause/menu/resume, visibility, loop rollover and mute persistence after reload. |
| Exact packaged audio check, desktop WebKit | Same checks passed. Desktop WebKit is not a physical iPhone run. |
| Same-origin save upgrade | Earned a real level-1 win on Balanced without the QA unlock; the same browser context navigated to the candidate's different release path, retained completion, selected unlocked level 2 and retained it again after reload. |
| Representative native replays and cadence | See [the gameplay evidence](2026-12-04-drive-mad-gameplay/README.md) for inputs, paired outcomes, observed transforms, timings and limitations. |

Reproduction uses the pinned infra checkout via `FG_PLATFORM_DIR`. Build and package with an identity matching the checked-out full SHA; then run:

```sh
node --test .funnygames/*.test.mjs
node .funnygames/check-rendering.mjs .release/bundle
node .funnygames/check-reskin-audio.mjs .release/bundle
node .funnygames/check-reskin-audio.mjs .release/bundle --webkit
node .funnygames/check-reskin-gameplay.mjs "$BALANCED_URL" "$CANDIDATE_URL" output 2
```

The two replay URLs must share an origin but have distinct immutable release paths. Only the disposable scenario menu uses QA unlock; the separate upgrade profile earns progression through native gameplay. No QA observer, unlock or screenshot tooling is emitted into the game.

[Captured unit/build/browser verification output](2026-12-04-drive-mad-reskin-verification.txt). Cloudflare connector inspection also confirmed the existing APAC bucket and enabled custom domain with active ownership/SSL.

## Physics and performance boundary

Native solver/timestep/forces, suspension, essential joints and active-body arrangement were retained. Static guards preserve glued-component envelopes, sphere extents, all exterior attachment occupancy and high-bit glue flags; these guards alone cannot prove mass/inertia/contact equivalence. New pure decoration uses collider None, and the implementation adds no dynamic decoration bodies.

Isolated software-renderer candidate medians were 0.5–1.7 ms slower in the sampled First Gear/Tank pairs; Rope Bridge was nearly unchanged. The report preserves the actual numbers rather than claiming a speedup.

No supported solver tuning interface or unnecessary executed wakeup operation was demonstrated. No speculative physics patch was included, and no iPhone FPS improvement is claimed. Render transforms and total native-loop callback/cadence measurements are regression observations, not isolated physics timers. A physical iPhone run and human listening judgment of the final music/SFX mix remain outside the available automated environment.

## Review findings resolved

1. **Fullscreen music control hidden:** reproduced with hit testing, fixed by presenting the existing canvas container while native sizing still uses the original canvas; pointer/keyboard and capped-DPR regressions pass in Chromium and WebKit. Unsupported fullscreen targets pause music when the control is unavailable.
2. **Representative gameplay evidence missing:** added native input scenarios for brake/fail/retry, jump/landing, square wheels, trailer, rope bridge, tank and excavator, with recorded traces and paired review.
3. **Old-save upgrade evidence missing:** added an actual earned Balanced save followed by candidate navigation/reload in the same context and origin, without QA unlocking.

The scoped independent follow-up through `a223155` marked all three Important findings resolved, with no material merge blocker remaining.

## Shared smoke-check integration

The final shared smoke check initially timed out on Chromium’s cached `networkidle` lifecycle state after iframe reload with music, although all HTTP requests had completed and both documents were loaded. An original Balanced control passed. The shared checker now observes actual HTTP request completion plus a 500 ms quiet window; media bodies are included, and existing page/HTTP/request/origin/release-path failures remain enforced. The same packaged reskin then passed the complete shared smoke check. Six focused regressions and all 98 infra tests passed, formatting passed, and a scoped GPT-6.1 Sol high review found no material issue. The Drive Mad workflow pins merged infra tooling `ddc74e30a61fda9ff1534cba02fd0c6c0ea6c60e` from [infra PR #2](https://github.com/michael-nguyen79/funny-games-infra/pull/2).

## Release gate

CI runs unit tests, builds once, freezes the artifact, smoke-tests it and runs rendering plus audio acceptance before upload. Only a main-branch push can publish. The existing publisher uploads immutable files, exercises the public game without credentials, rechecks bytes and creates the ready receipt last. It does not modify the portal's pinned catalog entry. The final publication status and playable immutable URL are reported from that run and its receipt.
