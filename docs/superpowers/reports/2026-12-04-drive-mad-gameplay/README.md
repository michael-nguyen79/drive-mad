# Drive Mad reskin gameplay acceptance

Checked on December 4, 2026. Balanced source revision `94c0759f79ba2d7396e215483ed6db1d7de7bff8` ran from a local reconstruction with the original pinned resources. The candidate was the frozen `f422cac53e0dc678a9a39a8696475064969650bc` package. Both ran under distinct release paths on `http://127.0.0.1:8791`. The [replay summary](paired-traces/summary.json) records the release paths and SHA-256 digests for both HTML and runtime files.

| Runtime file | Balanced SHA-256 | Candidate SHA-256 |
|---|---|---|
| `runtime/index.wasm` | `bac08f118aa21f4a80c9debbb442461e042a07cd8d145346918c425d26cf9f79` | `bac08f118aa21f4a80c9debbb442461e042a07cd8d145346918c425d26cf9f79` |
| `runtime/game.data` | `a47bc6d455d2d1997dd1093a73a046f1353a965eba3e2436baa4e338644d8c63` | `74c05c031f76687537cfc3f33f891b7bcc1b28548bc6b8e1034a545101f70314` |

## Existing save upgrade

One fresh Chromium context first showed Level 2 locked in Balanced. Holding the real right-arrow control won Level 1. The checker verified its completion entry `-1` through the `/sandbox/db` native filesystem and in the IndexedDB `/sandbox` version 21 `FILE_DATA` store. It navigated the same page and context to the candidate's release path. On both initial candidate load and candidate reload it read the earned completion, found Level 2 unlocked in the native menu, selected `Back Up`, and confirmed the native menu reported Level 2 selected. This flow used normal unlock rules throughout. [Save screenshots](save-upgrade.jpg), [save event summary](paired-traces/summary.json).

## Native input and render observations

Playwright delivered trusted arrow key events to packaged Chromium. The replay contexts temporarily lifted the menu's presentation lock to reach late levels, then used native level selection. Each build ran the seven cases twice. First Gear braking was refined and repeated in the isolated timing runs. Trailer and Rope Bridge also received a matched wall-clock input follow-up to limit differences from driving by render-frame count. No page errors, HTTP errors, context losses or WebGL errors were recorded in these runs. The canvas remained 1280 × 720 with antialiasing enabled.

The trace observer forwards the renderer's WebGL calls and samples the `m_mat` transform uploads at every eighth native iteration. The translation centroid of the last 16 uploads provides a wheel-detail render position proxy during active play in these scenes. Values below describe those observed render positions. The observer has no physics body IDs, contact forces, joint state or inertia. Comparison at common X uses the first crossing interpolated between adjacent render samples. Input order and durations are preserved in each raw trace, and browser time was left unmodified.

| Level and input | Paired observation |
|---|---|
| 1 First Gear. Right for 20 native frames, then left, then click native Retry and accelerate again. | Both isolated pairs showed backward travel under left input, a native failure and successful restart. Retreat from the furthest sampled X was 2.701 vs 2.696 units in the first pair and 2.684 vs 2.715 in the reverse-order pair. |
| 4 Ramp Up. Hold right through jump and landing. | The first pair rose and fell through the ramp area and both showed the native win screen. At X 35, sampled wheel Y was 108.84 vs 109.10. At X 55 after landing, Y was 102.51 vs 102.55. At X 45 in mid-descent, Y differed by 1.00 unit. The second pair also showed the required ascent and descent. |
| 7 Square Wheels. Hold right. | Both versions made it onto the initial slope before a native failure. At X 5, the paired Y estimates were 105.67 vs 105.66 and 105.66 vs 105.67. Furthest observed X in the two pairs ranged from 6.37 to 6.51. |
| 19 Trailer. Hold right while the articulated vehicle descends and enters the flexible bridge. | The measured holds were 6.804 vs 6.803 seconds. Both produced native failure, with last active sampled X of 14.89 vs 15.84. Exploratory endpoint distance varied between repetitions in both builds. The on-screen rigs articulated during the attempts. |
| 3 Rope Bridge. Hold right over the linked planks. | Both builds reached the flag area at X ≈61.9 in the first exploratory pair. The follow-up holds were 8.504 vs 8.503 seconds. Both failed on the bridge, with last active sampled X of 35.87 vs 35.95. In both isolated 205-frame timing pairs, both builds remained active for the full drive segment. |
| 18 Tank. Hold right over contact-heavy road and landing geometry. | Both remained active through the contact sequence. At X 30, sampled wheel-detail Y was 104.69 vs 104.55 and 104.45 vs 104.61. The corresponding screenshots show both multi-wheel chassis pitched up on the raised landing. |
| 43 Excavator. Hold right as the six-wheel chassis moves and the arm moves. | Both remained active. At X 4.5 in the first pair, Y was 102.51 vs 102.52. Forward distance varied with the contact sequence. The second pair reached X 3.89 and 3.88. |

[Braking, jump and square-wheel screenshots](brake-jump-square.jpg), [trailer, bridge and contact screenshots](trailer-bridge-contact.jpg), [exploratory replay summary and traces](paired-traces/summary.json), [matched wall-clock summary and traces](wall-hold-traces/summary.json).

## Isolated frame cadence

Apple M5, macOS Darwin 27.2.0, headless Chromium `153.0.8010.12`, ANGLE Vulkan SwiftShader, 1280 × 720 at DPR 1. Two pairs per scenario, alternating build order, with other browser QA jobs closed. Measurements use intervals between consecutive active native render iterations within each input segment. The synchronous main-loop callback includes native and WebGL submission work. Frame intervals also reflect browser scheduling and software rendering. Isolated runs skipped screenshots.

| Scenario | Pair order | Balanced median / p95 | Candidate median / p95 |
|---|---|---:|---:|
| First Gear | Balanced first | 21.4 / 23.7 ms | 22.6 / 24.9 ms |
| First Gear | Candidate first | 22.8 / 24.9 ms | 23.4 / 28.8 ms |
| Rope Bridge | Balanced first | 22.9 / 25.0 ms | 23.2 / 25.2 ms |
| Rope Bridge | Candidate first | 23.0 / 25.1 ms | 23.0 / 25.0 ms |
| Tank | Balanced first | 26.8 / 30.0 ms | 27.3 / 29.1 ms |
| Tank | Candidate first | 26.7 / 29.4 ms | 28.4 / 32.3 ms |

Rope Bridge cadence was nearly identical in the isolated comparison. The candidate medians were slower by 0.6–1.2 ms in First Gear and 0.5–1.7 ms in Tank. The largest candidate p95 increases were 3.9 ms in First Gear and 2.9 ms in Tank. Tank synchronous callback medians were 4.1 vs 4.0 ms and 3.9 vs 4.0 ms. The wide Rope Bridge difference in the exploratory run occurred during concurrent browser QA and did not repeat. These measurements characterize the instrumented desktop software renderer. Solver timing and physical iPhone performance remain unmeasured. [Isolated run summary and raw traces](isolated-traces/summary.json).

## Rerun

Run from the game checkout with Playwright installed in the pinned infra checkout. Supply distinct Balanced and candidate entrypoints on the same origin. The [QA harness](../../../../.funnygames/check-reskin-gameplay.mjs) writes the summary, sampled-transform traces and representative screenshots.

```sh
FG_PLATFORM_DIR=/path/to/funny-games-infra \
  node .funnygames/check-reskin-gameplay.mjs "$BALANCED_URL" "$RESKIN_URL" /tmp/drive-replay 2

FG_PLATFORM_DIR=/path/to/funny-games-infra \
  node .funnygames/check-reskin-gameplay.mjs "$BALANCED_URL" "$RESKIN_URL" /tmp/drive-timing 2 \
  --skip-upgrade --traces-only --scenarios=brake-fail-retry,rope-bridge,tank-contact

FG_PLATFORM_DIR=/path/to/funny-games-infra \
  node .funnygames/check-reskin-gameplay.mjs "$BALANCED_URL" "$RESKIN_URL" /tmp/drive-wall-hold 1 \
  --skip-upgrade --wall-hold --scenarios=articulated-trailer,rope-bridge
```
