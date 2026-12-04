# Drive Mad reskin: official editor research

Checked: 2026-12-02. Scope: Fancade-hosted documentation and official game pages; no implementation, publication, or contact with the publisher.

## Finding

A substantial voxel-art reskin is supported at the **editable Fancade game-project layer**: repaint blocks, change voxel geometry, arrange objects, and edit logic. These operations run inside Fancade, so rebuilding its native engine is unnecessary for supported content changes (**technical inference**). The docs do not establish drop-in replacement of content in the existing standalone browser bundle. [Editor](https://www.fancade.com/wiki/Editor)

## Verified capabilities and limits

| Area | What the official documentation establishes |
| --- | --- |
| Colors | Custom-block surfaces use 11 base colors with three variants each, totaling 33. This establishes repainting with the supplied palette; it does not establish an arbitrary-RGB palette editor. [Color palette](https://www.fancade.com/wiki/Color_palette) |
| Geometry | The editor can add/remove voxels and expand a custom block up to four blocks along each axis. It can also modify glue and collision properties. Therefore a reskin may change silhouettes and decorative details; geometry/glue changes can affect behavior and need playtesting (**inference**). [Editor](https://www.fancade.com/wiki/Editor#Custom_blocks) |
| Scene and presentation | Blocks can be placed, moved, and removed; level logic can be modified. Camera position, angle, range, and orthographic/perspective mode are scriptable. Light direction is also scriptable. [Editor](https://www.fancade.com/wiki/Editor), [Set Camera](https://www.fancade.com/wiki/Set_Camera), [Set Light](https://www.fancade.com/wiki/Set_Light) |
| Project metadata | Editable Projects expose title, description, and cover art. Editing permissions are distinct: `None` disables editing; `Levels` allows level editing but prevents opening custom blocks; `All` allows the full game to be edited. Reskinning internal vehicle/block art therefore requires the relevant block-editing access. [Build](https://www.fancade.com/wiki/Build#Projects) |
| Transfer | Fancade Web documents downloading a selected Project with Ctrl/Cmd+S from the top menu; Ctrl/Cmd+Shift+S downloads while editing. Local files can be dragged into the top menu and become Projects. Import is constrained by editability/authorship and duplicate files. Mobile Build export produces a ZIP of Projects. [Fancade Web](https://www.fancade.com/wiki/Fancade_Web#Top_Menu), [Build](https://www.fancade.com/wiki/Build#Create) |

## Drive Mad Kit versus the shipped game

- The official [Drive Mad Kit page](https://play.fancade.com/5D12154239F9DCE1) identifies Martin Magni and explicitly invites users to “Tap Edit to make your own driving games!”
- The official [Drive Mad page](https://play.fancade.com/5F084A0BCE06B710) uses a different game GUID, `5F084A0BCE06B710`. The Kit is therefore a separately identified project, not evidence of an identical copy of that game's complete content.
- The [Kit documentation](https://www.fancade.com/wiki/Kit) describes kits as editable game versions and recommends adding **example levels** demonstrating their features. It does not promise that every kit includes every level from its original game.
- **Unverified:** whether the current Drive Mad Kit includes all levels, vehicles, scripts, and latest mechanics of the particular standalone/browser distribution in this repository. No official parity statement or complete Kit level inventory was found in the consulted pages. Do not promise a one-click reskin of the exact shipped campaign on this evidence.
- **Unverified:** the current editing-permission mode of the exact shipped game. The Kit's invitation to edit is verified; the docs alone do not prove that the separate shipped game exposes `All` access.

## Content project/FCG versus engine source

The documented import/export workflow transfers **editable game projects**. It is a route to game content and visual scripting. It is not documented as an export of the native renderer, physics implementation, compiler, or the original source used to build the browser WASM runtime. If local inspection identifies an `.fcg` game payload, describe it as game-content data rather than native-engine source. The consulted official documentation does not provide an FCG binary-format specification or promise drop-in compatibility with a standalone `game.data` package. [Build](https://www.fancade.com/wiki/Build), [Fancade Web](https://www.fancade.com/wiki/Fancade_Web)

## Distribution boundary

Fancade documents iframe embedding of linked games. That is not evidence of permission to rehost or rebrand standalone engine/assets; this note makes no redistribution-license conclusion. [Fancade Web: Embedding](https://www.fancade.com/wiki/Fancade_Web#Embedding)

## Source qualification

All cited pages are on Fancade's own domains. The [official Help page](https://www.fancade.com/help/) directs users to its Fancade Wiki. The wiki is editable documentation, so game-specific facts above are grounded in the official game pages where possible; no third-party editor or reverse-engineering tool is relied on here.
