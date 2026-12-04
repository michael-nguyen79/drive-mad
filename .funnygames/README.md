# Immutable Drive Mad release

Use Node.js 26 and curl. Run `node --test .funnygames/*.test.mjs`, then build with both `GAME_RELEASE_ID=<checked-out-full-SHA>-<run-id>-<attempt>` and `GAME_BASE_PATH=/releases/<release-id>/`. The adapter rejects mutable, partial or mismatched identities before downloading or writing output. `FG_RUNTIME_CACHE_DIR` optionally selects the checksum-verified download cache.

The original `index.html` remains unchanged. The adapter stages its Emscripten runtime in `dist/`, decodes the two source-referenced base64 wrappers only after verifying their pinned SHA256 digests, and emits local WASM/data. It extracts the original Baloo 2 font and embedded menu resources from the repacked asset table. Bootstrap 5.2.0, used by the original level menu, is downloaded with pinned digests and served locally; its original SRI remains valid. Embedded menus receive the same immutable base path and local font URLs. The missing source cover image is replaced with a neutral local SVG. Original Martin Magni attribution remains in the game, and project/runtime/font/Bootstrap notices are provided at `licenses.html` without covering the playfield.

Game progression keeps the original Emscripten IDBFS mount and database `/sandbox`, store `FILE_DATA`, version 21. That database already stays the same across release paths. All save code, including the unused legacy `FS.DB_NAME()` helper, and the original `startup-time` localStorage value remain unchanged. Serve all releases from the stable Drive Mad origin. The iframe needs `allow-scripts allow-same-origin` for gameplay and IndexedDB. Fullscreen, autoplay and gamepad permissions are useful; cross-origin isolation and pointer lock are unnecessary. The source snapshot contains no optional per-level hint GIFs; hints are unavailable in this static release, and staging makes their availability check a no-op without issuing missing-file requests.

The source starts directly in level 1. ArrowRight, D or X drives forward; ArrowLeft, A or Z reverses. The canvas Pause icon, then Menu, opens the real level menu. The production runtime exposes `Module._get_app_inited()` for startup verification. Release browser checks drive level 1 through the real keyboard controls, inspect the level menu's unlocked progression and select an available level through its DOM rather than invoking native gameplay functions.

Pull requests build, package and smoke-test the artifact without production secrets. Only a push to `main` calls the shared immutable publisher, which publishes the exact checked artifact.

## Balanced rendering

Staging caps render DPR at 1.5 while preserving lower native DPR and the original antialiasing request. CSS playfield size and input coordinates retain their existing behavior. Native DPR lookup, ordinary resize and the Emscripten high-DPI fullscreen strategy share one render-DPR helper. Fullscreen entry/exit keeps the existing delayed resize notification and removes the second notification that hardcoded DPR 1.

Canvas width/height are assigned only when their integer backing dimensions change, including at fractional DPR. Explicit `informC`/initialization notifications and overlay styling are retained. The source-seam digests make the build fail if the reviewed upstream rendering functions change. Original HTML, WASM/data, physics, tick timing and `/sandbox` saves remain unchanged.

CI additionally runs `node .funnygames/check-rendering.mjs .release/bundle` against the frozen artifact. It checks DPR 3 capped to 1.5 with AA, the unchanged-size guard, portrait/landscape, DOM/native fullscreen entry and exit, real keyboard gameplay, persisted progress and a trusted touch win. Local runs may select the pinned platform checkout with `FG_PLATFORM_DIR=/path/to/funny-games-infra`. `--public` checks the same bundle's public entrypoint after publication. Browser checks reject production credentials. Chromium emulation does not replace physical iPhone testing.

## Reviewed voxel reskin

The build reads the original pinned pack, applies `.funnygames/reskin-content.mjs` voxel replacements and the 15 event sounds, then regenerates every resource offset and package size. Native WASM, game identity, scripts, level grids, connections and saves are retained. `reskin-report.json` records actual replaced/retained art and collider checks; static checks do not certify all runtime physics state.

The selected source objects, licenses, offline converter and checksums are in `.funnygames/skin/art/`; audio sources, synthesis/conversion reproduction and licenses are in `.funnygames/skin/audio/`. CI consumes pinned generated art/audio, without downloading creator packs or requiring Blender/FFmpeg. The new background track starts after trusted input, follows native gameplay pause/menu signals and page visibility, and has a persistent accessible mute control.

`capture-vehicles.mjs <immutable-entrypoint> <output> [start] [end]` is an optional QA tool using the infra checkout via `FG_PLATFORM_DIR`. It captures real level-menu selections in a fresh isolated profile. Its QA-only menu presentation override allows all 100 levels; it never modifies production/user saves and is never included in runtime HTML. The baseline inventory and all viewed starting configurations are in `docs/superpowers/reports/2026-12-02-drive-mad-vehicles/`.
