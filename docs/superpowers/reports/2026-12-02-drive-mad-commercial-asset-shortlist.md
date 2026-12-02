# Drive Mad commercial asset shortlist

Verified 2026-12-02 against creator pages and downloaded archives. Scope: replacement art and audio only. No game files changed by this research.

## Recommended set

Use **Kenney Toy Car Kit 1.2** for vehicle silhouettes, wheels, gates, and toy scenery; add a small selection from **Kenney Nature Kit 2.1**. These visually inspected previews share clean, bright, low-poly forms that should survive conversion to the current voxel style. Use **Juhani Junkala’s Level 1** for a gameplay music loop, plus Kenney’s impact/interface sounds where replacement events are available. This is an art-direction judgment, not an assertion of direct engine compatibility.

The current project uses Fancade voxel game data and palette33, so the mesh packs below are **conversion donors**, not drop-in runtime models. Keep existing wheel/body attachment points, collision behavior, and level object identities while converting geometry and mapping colors. None of the four inspected Kenney 3D archives contains native `.vox` files.

## Shortlist and licenses

| Priority / role | Exact creator source and verified content | License / requirements | Fit and caveats |
| --- | --- | --- | --- |
| 1 — vehicles and matching toy decoration | [Kenney Toy Car Kit](https://kenney.nl/assets/toy-car-kit). Downloaded 1.2 archive contains 157 models in **GLB, FBX, OBJ/MTL**, shared colormap and two color variations. Useful names: `vehicle-monster-truck`, `vehicle-suv`, `vehicle-truck`, `vehicle-speedster`, `vehicle-racer`, `wheel-large`, `wheel-medium`, `wheel-small`, `tree`, `tree-pine`, `gate`, `gate-finish`, `item-cone`, support and track pieces. | **CC0 1.0**, confirmed in archive `License.txt`: commercial use allowed; credit optional. Creator’s [own OpenGameArt upload](https://opengameart.org/content/toy-car-kit) independently lists CC0 and optional credit. | Strongest coherent donor. Monster truck GLB has `body` plus four individually named wheel nodes and a single `colormap` material; useful for separating conversion inputs. Curved wheel/track surfaces need voxel approximation. Current archive is newer/larger than the older 3.4 MB OGA mirror. |
| 2 — nature decoration | [Kenney Nature Kit](https://kenney.nl/assets/nature-kit). Downloaded 2.1 archive: **329 models**, GLB, FBX, OBJ/MTL, DAE, STL, and PNG previews. Examples: `tree_oak`, `tree_pineDefaultA`, `rock_largeA`, `plant_bush`, `cactus_short`, `fence_simple`. | **CC0 1.0**, archive `License.txt` explicitly allows commercial projects and makes credit optional. | Bright trees, rocks, bushes and fences suit a playful voxel world. Select a few simple silhouettes; detailed foliage loses detail at a small voxel resolution. Normalize scale and palette consistently. |
| Optional — broader vehicle variety | [Kenney Car Kit](https://kenney.nl/assets/car-kit). Downloaded 3.1 archive contains **50 models** in GLB, FBX, OBJ/MTL; source page currently advertises 45. Includes trucks, vans, hatchbacks, sedan, race car, tractor, wheels, and debris. | **CC0 1.0**, archive `License.txt`; commercial use allowed, no required credit. | Clean toy vehicles; broader variety than Toy Car Kit. Select ordinary vehicles rather than character karts to preserve the current look. Inspected SUV also has separate wheel nodes and one colormap material. |
| Optional — racing decoration | [Kenney Racing Kit](https://kenney.nl/assets/racing-kit). Downloaded 2.0 archive contains **112 models**, GLB, FBX, OBJ/MTL, DAE, STL, PNG previews; source page advertises 110. Barriers, fences, flags, stands, pit buildings, lights, and billboards. | **CC0 1.0**, archive `License.txt`; commercial use allowed, optional credit. | Best for a themed racing subset. Its road/stand vocabulary feels more like a circuit than a toy obstacle course; avoid indiscriminate mixing. |
| 1 — gameplay music | [5 Chiptunes (Action), uploaded by SubspaceAudio](https://opengameart.org/content/5-chiptunes-action), by **Juhani Junkala**. Exact selected file: `Juhani Junkala [Retro Game Music Pack] Level 1.wav`. Author page says all five tracks seamlessly loop. | **CC0 1.0** both on submission and in archive **`INFO.txt`**, which identifies Juhani as author and explicitly releases the tracks under CC0. No attribution, royalty, or share-alike requirement. | Recommended action/chiptune candidate for bright arcade play. WAV is stereo, 44.1 kHz, 16-bit PCM; **74.25415 seconds**, **13,098,822 bytes**. Encode an OGG/WebAudio version as needed and verify the actual playback seam and mix in game. |
| 1 — impacts | [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds). Downloaded archive: **130 OGG files**, including `Audio/impactGeneric_light_000.ogg` and material-specific impacts. | **CC0 1.0**, archive `License.txt`; commercial use allowed, optional credit. | Useful for bumps, collisions, and landing. Contains footsteps too; choose by actual event and audition loudness. No engine-loop replacement established by this pack. |
| 1 — UI and result events | [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds): **100 OGG files**; e.g. `Audio/click_001.ogg`, `Audio/confirmation_001.ogg`, `Audio/error_001.ogg`. [Music Jingles](https://kenney.nl/assets/music-jingles): **85 OGG event jingles**, plus a preview. | Both archives’ `License.txt` confirm **CC0 1.0**, commercial use, optional credit. | Short stingers for menu, win, fail, and retry. Music Jingles is not a substitute for a continuous gameplay soundtrack. |

CC0 permits modification, copying, distribution, and commercial use without permission; it does not grant trademark or endorsement rights. See the [Creative Commons CC0 deed and legal-code link](https://creativecommons.org/publicdomain/zero/1.0/). Kenney’s [official support page](https://kenney.nl/support) additionally confirms commercial use, no required attribution, and reserves the studio logo. Preserve original license files in the project’s source asset records; optional credit can simply name Kenney and Juhani Junkala.

## Download manifest

**Music — durable direct download, fetched and inspected:**

- [5 Action Chiptunes By Juhani Junkala.zip](https://opengameart.org/sites/default/files/5%20Action%20Chiptunes%20By%20Juhani%20Junkala.zip) — 49,639,688 bytes.
- Includes `INFO.txt` plus `Ending.wav`, `Level 1.wav`, `Level 2.wav`, `Level 3.wav`, and `Title Screen.wav`, all with the full `Juhani Junkala [Retro Game Music Pack] ` filename prefix.
- Downloaded archive: `/tmp/drive-commercial-assets-research/5-chiptunes-action.zip`.
- Extracted selected WAV: `/tmp/drive-commercial-assets-research/juhani-junkala-level-1.wav`.
- Archive SHA-256: `ea189990c0fb9a700187ccc740eda72400341a082305a163867467d96346460d`.

**Kenney — use each official source page above and Download → Continue without donating.** Current official downloads are generated as expiring signed links; old `/media/pages/.../*.zip` URLs returned HTML rather than archives during this check. Do not hardcode an old static URL or an expiring signature. All following archives were successfully fetched through the official page’s current download flow, opened as ZIPs, and their included license files read:

| Local file under `/tmp/drive-commercial-assets-research/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `toy-car-kit.zip` | 5,245,353 | `26c11bbb77102b8dd00cdaf7b2c7ab692416d750dd064de886d809acec346782` |
| `nature-kit.zip` | 10,537,521 | `fa7974a0d342bfe63c38664ba9f8ec1a4aab8ea25f099bdc56870e33588c4d9d` |
| `car-kit.zip` | 4,814,237 | `fac7dacac5c7874348cf19729af3ef205f3d366493edaf0a827d93f4fdf3d0c4` |
| `racing-kit.zip` | 6,082,755 | `8a71ea16219315a01d00d5a90c4f6b5c090faddbc56d80ecf727e2b3b853c6c0` |
| `impact-sounds.zip` | 800,850 | `029d734af1582474edf3a694d1b0cebc97c1c152f2f39fa34d4c2bafc5de77f8` |
| `interface-sounds.zip` | 834,536 | `f2193d072726d6758a5f7871b2dcc54dcce0d5c35c6f0a62f92549b327c81232` |
| `music-jingles.zip` | 1,239,525 | `b729ba57959bd58793d2c5cafa348aaf2655d354f3da35ec4729e03ec77197b8` |

Per-archive inspection JSON files beside these ZIPs record the full included license text, model/audio extension counts, and sample filenames. Those files and official preview PNGs are research scratch files, not installed game assets.

## Verified alternatives and exclusions

- [Quaternius Cars Pack](https://quaternius.com/packs/cars.html): exact page lists **CC0**, 8 models, FBX/OBJ/Blend, commercial use; links to [this official download folder](https://drive.google.com/drive/folders/1fKlbDry77iY8KlEoxzUxIAZQL_XhzWlA?usp=sharing). [Ultimate Nature Pack](https://quaternius.com/packs/ultimatenature.html): exact page lists **CC0**, 150 models, FBX/OBJ/Blend; [official download folder](https://drive.google.com/drive/folders/1-Kl0L_Jg8awbh0S5T-z3zxh4mVlnxTpa?usp=sharing). Archive licenses not downloaded in this pass, so these are secondary candidates. Do not assume all newer Quaternius packs are CC0: the [current QAL](https://quaternius.com/license.html) permits commercial products and modification without credit but prohibits redistribution as standalone assets, including modified assets.
- [Abstraction / Tallbeard FREE Music Loop Bundle](https://tallbeard.itch.io/music-loop-bundle): creator page explicitly states CC0, commercial projects and modification allowed, optional credit, over 200 songs, with chiptune/upbeat/seamless tags. A strong future audition library; current page lists `music-loop-bundle-chiptune.zip` at 44 MB. Not chosen here because Juhani’s smaller fixed soundtrack has an inspected author license and exact measured track ready for use.
- [Kenney Voxel Pack](https://kenney.nl/assets/voxel-pack) is CC0, but its inspected archive contains PNG, SVG, SWF, XML and no `.vox`/3D meshes. It is unsuitable as a vehicle geometry donor despite its name.

## First concrete conversion candidates

Start with `Models/OBJ format/vehicle-monster-truck.obj` inside `toy-car-kit.zip` and its MTL/colormap, keeping body and wheels separate. Pair with `tree-pine`, `tree`, `gate-finish`, `item-cone`, plus Nature Kit `rock_largeA`, `plant_bush`, and `fence_simple`. Test one vehicle and one decorative object through the native voxel encoder before bulk conversion. Verify silhouette, wheel clearance, color quantization, and exported gameplay behavior at the game’s normal camera distance.
