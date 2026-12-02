# Drive Mad: vehicle/decor reskin, audio replacement and measured physics work

Date: 2026-12-02. Status: approved by user 2026-12-02; implementation authorized. Fresh-context builder check: nothing important left. Branch: `codex/drive-mad-voxel-reskin`, based on published Balanced commit `94c0759f79ba2d7396e215483ed6db1d7de7bff8`.

## Intent and agreed direction

The user wants new vehicle silhouettes and decorative objects, replacement music and related assets from quality public sources, and the best practical physics optimization while retaining the game. Their visual preference is a style similar to the current Drive Mad: bright voxel scenery and toy-like offroad vehicles. They want a commercially usable result and say they have checked the underlying rights; they do not want repeated license questions.

The proposed implementation uses the existing distribution and release pipeline. It preserves the Balanced DPR cap of 1.5 and antialiasing. It targets the same static R2 hosting and mobile browser environment, including the user's iPhone 14 Pro Max. The portal is outside this task.

The source assets selected below have verified CC0 notices. This design does not certify commercial rights to the retained Fancade WASM, original campaign, scripts or other retained material. Replacing art/audio does not itself establish those rights. The user's assumption is recorded without another permission request. Retain the original notices and record original and replacement provenance separately; do not label the entire game CC0 or commercially cleared.

## Approaches

1. **Existing runtime, build-time content replacement — proposed for this request.** Convert selected CC0 source meshes into native voxel art, repack content and replace audio/UI resources. Retains the current handling and CI/CD. Native authoring compatibility and collider behavior must be proved on a small sample before bulk conversion. Engine solver access remains limited.
2. **An independently authored game with a different engine.** Permissive engine licenses would allow direct mesh import, separate visual/physics representations, and solver configuration. This is a new game with new levels and handling work. It is outside the user's chosen reskin scope and will not be substituted automatically.

Runtime GL interception is not the implementation approach: prior prototypes reduced draw submissions without a reliable FPS benefit and introduced unqualified state/shader behavior. Existing renderer experiments stay on their own branch.

## Concrete art and audio set

The files in [the asset evidence directory](2026-12-02-drive-mad-reskin-assets/) contain creator previews, the original license texts and a SHA256 source manifest. These are review material, not runtime assets yet.

| Role | Proposed source and selection | Integration |
| --- | --- | --- |
| Vehicle body | [Kenney Toy Car Kit 1.2](https://kenney.nl/assets/toy-car-kit), `vehicle-monster-truck`, `vehicle-suv`, `vehicle-truck`; main model `Models/OBJ format/vehicle-monster-truck.obj` | Convert the separate body/wheel groups into native voxel art. Fit the current chassis, direction and attachment constraints. The visual goal is a new toy-truck cab, hood, bed and bumper silhouette rather than a color swap. |
| Wheels and vehicle details | Same pack's wheel groups and matching wheel assets | New rim/tread appearance at the original wheel centers and physical radii. Preserve special square-wheel and other puzzle mechanics. |
| Decoration | Toy Car Kit `tree`, `tree-pine`, `gate-finish`, `item-cone`; [Nature Kit 2.1](https://kenney.nl/assets/nature-kit) rocks, bushes and fences | Small coherent selection converted to the native grid and palette. Pure decoration is Normal/noncolliding; working ramps, bridges, goals and moving puzzle props retain their roles. |
| Impacts and UI | [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds), [Interface Sounds](https://kenney.nl/assets/interface-sounds), [Music Jingles](https://kenney.nl/assets/music-jingles) | Match actual engine/UI events to distinct new sounds. Do not assign a random impact to every event. Jingles are short feedback, not the background soundtrack. |
| Gameplay music | [Juhani Junkala / SubspaceAudio: 5 Chiptunes (Action)](https://opengameart.org/content/5-chiptunes-action), `Juhani Junkala [Retro Game Music Pack] Level 1.wav` | A 74.254-second CC0 loop. Encode an appropriately sized browser asset, retain the loop source and conversion command, and audition seam/loudness after encoding. |

The creator files are mesh donors, not drop-in Fancade models. Palette quantization and the existing voxel resolution will change their appearance. No Blender dependency is assumed: the inspected OBJ has separate `body`, `wheel-bl`, `wheel-fr`, `wheel-fl`, and `wheel-br` groups with MTL/colormap input. The builder chooses the minimal conversion tooling after the first compatibility gate.

The builder chooses individual trees/rocks, exact palette mappings and final SFX after audition/inspection. Use short, readable forms at the game's normal camera distance. Avoid visual complexity that increases geometry, shadow work or audio memory without a visible benefit. New music and SFX should be lower in loudness than clipping levels and balanced together. The user has delegated these routine art/audio choices by asking for a similar style and public quality assets.

## Native content and scope

The verified `game.data` is 717,057 bytes with SHA256 `a47bc6d455d2d1997dd1093a73a046f1353a965eba3e2436baa4e338644d8c63`. It contains 249 files. The original game payload is 50,618 zlib-compressed bytes and 969,173 decoded bytes, version 30. The current read-only parser consumes all bytes and identifies 169 raw prefab records, including 100 level records and 69 records with voxel data.

These are raw format records, not active-body or independent-mesh counts. The 1,211 connections are script wires, not 1,211 physics joints. Build a coverage manifest before replacing assets: every rendered custom/stock asset, atlas region, menu/font resource and audio event is marked `replace`, `retain with reason/license`, or `unresolved`. It must not silently claim all art was replaced when some remains. Engine primitives, program data and level logic are tracked separately from visual/audio coverage.

The initial milestone is one complete representative vehicle, one noncolliding decoration and one new sound/music path. After that gate passes, extend the manifest and conversions across the remaining vehicle families, decorative parts and relevant stock art throughout the campaign. Existing level count, object IDs/references, goals and mechanics are preserved. Neither a new campaign nor deletion of difficult levels is an optimization.

## First engineering gate: reliable round-trip and one shape edit

Before changing art, implement a lossless native-content reader/writer with no-op tests. Preserve version 30, record order, opaque/unknown fields, flags, prefab references, game identity and save behavior. Do not use a serializer that silently upgrades to the third-party tool's current format. Decoded no-op content must be byte-identical; recompression may differ while decoding identically.

Then convert one car body component and one verified noncolliding decoration. Validate native import and compare before/after bounds, glue-connected parts, offsets/origins, contact/clearance behavior and representative input replays. Existing Car Middle 697, Car Front 709 and Car Back 723 have default Box colliders; Wheel 8x8 699 uses Sphere. They are not all visual-only assets.

Preserving the overall AABB alone is insufficient. Preserve each physical part's collider envelope, centers/radii, glue/assembly membership, pivots, constraints, mass behavior and driving scripts. Voxel color uses low seven bits; the high attribute bit and empty regions must be treated independently. Geometry changes must not accidentally alter glue or body ownership.

A separate noncolliding visual follower over an unchanged chassis is a possible seam, not an assumed engine feature. Use it only if the exact runtime proves it works and its script/draw overhead is acceptable. Otherwise constrain edits to shapes whose physical invariants can be established. If neither route can preserve the intended mechanics, report the exact failing part and evidence before changing handling or silently falling back to a color-only reskin. This is a feasibility gate, not a promise that all requested shape edits are already supported safely.

## Physics optimization

The goal is lower measured simulation cost and less stutter. No evidence currently identifies physics as the main bottleneck, and no supported solver-iteration, timestep, CCD or sleep-threshold setter was found in this shell. The native solver will not be presented as refactored through JavaScript.

1. Record repeatable baseline runs on simple driving, articulated vehicles, rope/chain bridges and contact-heavy props. Separate frame cadence, WASM/script work and render work where tools allow; an opaque WASM block is not a physics timer. The builder chooses representative existing levels from the inventory and records their IDs.
2. Give new pure decoration no body/collider/constraint. Audit actual runtime participation before removing any existing collision or simulation. Multiple current clouds, particles and tire visuals already have collider None, so large savings are not assumed.
3. Trace script behavior for redundant zero-force calls, repeated global-gravity writes and unnecessary repeated setup. Those operations can wake sleeping bodies. Change a pattern only after it is observed, shown unnecessary and checked against bridge/falling-floor/motor cases. Keep this separate from the first art milestone.
4. Retain the simulation rate, suspension, force/traction values, pivots and essential joints. Do not replace force dynamics with transform/velocity writes. Offscreen hiding is not a general physics optimization: the documented Set Visible operation disables physics/collision and deletes associated constraints.
5. Use fewer simpler visual parts or collision-free decorative additions where useful. Reducing essential dynamic bodies or joint chains is a gameplay redesign and requires a separate measured proposal if the safe optimizations do not help.

Every claimed performance gain includes the build, hardware/browser, level/input sequence, run count and median/p95 frame times. SwiftShader experiments establish neither iPhone FPS nor an on-device physics gain. Retain only optimizations with observed benefit and acceptable gameplay results; report zero measurable benefit honestly.

## Audio behavior

The inspected original pack contains event WAV files; it does not establish an existing background-music player. Adding a loop is new browser behavior. Start audible music only after a trusted user gesture, handle autoplay rejection, and provide a visible music mute control. Pause on page hide/exit and game pause using a verified existing game-to-shell state signal; resume without duplicate players or stacked listeners.

The builder must inspect the real pause/retry/menu transitions before choosing that signal. Avoid dependence on a guessed internal native address. If pause state cannot be observed reliably, complete the known SFX replacements and keep the music integration unresolved with evidence rather than auto-playing through menus/pause. Choose the smallest proven mobile audio path; do not assume programmatic element volume works identically in iOS. Audition after encoding and reloading; verify music, SFX and user mute behavior together.

## Build and CI/CD

Retain checksum validation of original downloaded inputs. Add pinned checksums and licenses for chosen external source assets; mirror only selected source files if appropriate, not every format and unused model in a pack. Kenney download URLs are signed/expiring, so stable creator pages plus cached/pinned archive identity are recorded; do not pin an HTML download response as a model archive.

Apply conversions/replacements deterministically during build, regenerate every changed package offset and `remote_package_size`, and calculate a new output artifact digest. Replace a source resource by virtual filename, not a stale byte offset after another file changes length. Validate all resource ranges, image dimensions/UV layout, WAV/audio metadata, references and notices.

Use the existing immutable artifact packaging, browser checks and main-only publisher. Test an isolated artifact before publication. Existing released paths are immutable. Current production stays on Balanced until all required implementation checks pass; no renderer experiment or portal change is bundled. After acceptance, use the existing PR/checks/merge/publish path, and verify the published receipt and exact public artifact.

## Validation and completion

- Lossless version-30 no-op round-trip; complete file-table/reference checks; explicit asset replacement/retention coverage with source/license hashes.
- Successful exact-artifact boot and visual checks across all campaign level entries using isolated test progress, with zero new startup/shader/WebGL errors and no missing assets. This is not a claim of completing every level.
- Representative real-input replays before/after: driving, braking, jump/landing, flip/fail/retry, wheel-ground contact, special-wheel behavior, articulated cars and rope bridge. Compare transforms/contact observations where available and document unobservable mass/inertia state rather than claiming it identical.
- Existing 14 adapter tests and packaged browser gameplay/save/fullscreen/touch checks. DPR3 remains capped at 1.5 with AA enabled. Saves/retry/menu and old release saves continue to behave as intended.
- Browser music gesture/mute/pause/resume/hidden-page checks, SFX event checks, loop seam and final mix audition. Keep audio memory/download accounting.
- Profile candidate changes against the same baseline and conditions, including sustained runs. Physical iPhone results require that device; local Chromium results are labeled as such. Do not block all useful implementation solely because the physical device is unavailable, but do not certify target-device performance without it.
- Final delivery states which art/audio was actually replaced, which original material remains, what physics changes survived measurement, validation limits, and publication status. No automatic statement that reskinning cleared the retained runtime's commercial rights.

## Builder-owned choices and current open risks

The builder chooses minimal tooling, exact voxel sampling/quantization, individual source models/SFX, encoding parameters, test harness mechanics and representative levels within the constraints above. No package/dependency installation or product changes have occurred for this proposal.

The key implementation risks are native writer/import compatibility, shape-to-collider coupling, no confirmed physics tuning interface, no proven current physics bottleneck, music pause-state integration, and untested iPhone behavior. These are explicit gated investigations inside the work, not unanswered preferences for the user. If a technical gate fails, preserve the current game and show the concrete failure before proposing changed handling or an engine rewrite.

Supporting research: [assets](../reports/2026-12-02-drive-mad-commercial-asset-shortlist.md), [physics](../reports/2026-12-02-drive-mad-physics-optimization-options.md), [runtime rights](../reports/2026-12-02-drive-mad-commercial-runtime-rights.md).
