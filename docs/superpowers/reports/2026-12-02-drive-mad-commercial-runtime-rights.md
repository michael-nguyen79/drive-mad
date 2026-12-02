# Drive Mad commercial runtime and reskin rights

Researched 2026-12-02 against current first-party pages and the public repository. Scope: replacing art/music while continuing to ship the mirrored Drive Mad/Fancade WebAssembly runtime and campaign. This note records evidence and open questions; it does not determine infringement or grant legal clearance.

## Finding

**Commercial standalone rights are not established by the evidence reviewed.** The repository's MIT file is useful evidence for its maintainer's licensing statement, but it does not establish that the maintainer can license every Fancade/Drive Mad component loaded by the page. Replacing art and music would leave that runtime/content rights question unresolved. This is an inference from the distinct repository and first-party evidence below, not a finding that no separate agreement exists.

| Layer or workflow | Verified evidence | What it establishes |
| --- | --- | --- |
| Repository license | The fork's license says MIT, copyright 2025 Md Abu Kayser, and includes modification, distribution and sale permissions subject to retaining notices. [Repository LICENSE](https://github.com/michael-nguyen79/drive-mad/blob/main/LICENSE) | A broad repository licensing statement. Its author's authority over the separately sourced engine/game still needs evidence. |
| Loaded game | Public `main/index.html` loads `index.wasm.js` and `index.data.js` from an OpenProcessing host and displays Martin Magni as author. [Repository index.html](https://github.com/michael-nguyen79/drive-mad/blob/main/index.html) The official Drive Mad site identifies Drive Mad as Martin Magni's Fancade game. [Drive Mad](https://www.drivemad.com/) | The wrapper's name and MIT label should not be treated as proof of authorship or licensing provenance for the loaded runtime/campaign. The exact deployed build and hashes need matching to its license. |
| General Fancade terms | Terms updated 2025-11-18 reserve service/game IP (8.2), grant limited personal noncommercial game use (8.3), and list copying/adapting, redistribution and service derivatives as prohibited (4.2.6–8). Article 2 permits user-content derivatives subject to the terms. [Fancade ToS](https://www.fancade.com/terms/) | These general public terms do not supply the commercial self-hosting grant needed here. They do not prove which contract governs the exact mirrored binary or exclude a separate negotiated license. |
| Editable kit | The Martin Magni Drive Mad Kit page invites editing; the official-hosted wiki describes kits as editable games for creating games. [Drive Mad Kit](https://play.fancade.com/5D12154239F9DCE1), [Kit documentation](https://www.fancade.com/wiki/Kit) | A supported editing/remixing workflow; no standalone engine redistribution grant is stated on those pages. |
| Platform versus standalone publishing | Fancade describes direct publication on its platform and its Poki partnership. It states: “Standalone publishing is currently only available for internal titles.” [Fancade Publishing](https://www.fancade.com/#publishing) | A public self-service route for arbitrary third-party standalone reskins is not established. |
| Embedding | Documentation supplies an iframe whose source remains `play.fancade.com`. [Fancade Web: Embedding](https://www.fancade.com/wiki/Fancade_Web#Embedding) | Remote embedding and copying the runtime/data onto one's own host are different delivery arrangements. Embed documentation does not establish the latter's rights. |

## Monetization is a separate question

The reviewed terms describe Gems as having no real monetary value, prohibit exchanging them for money, and say submission of user content creates no compensation obligation (2.5, 4.4–7). Gameplay streaming has a distinct limited permission (8.4). [Fancade ToS](https://www.fancade.com/terms/) None of these is evidence of a commercial standalone binary license. A payout, advertising or portal agreement would need its own scope checked; the reviewed sources do not establish a cash payout program for this project.

## Evidence that would resolve the gap

Obtain an existing license or written authorization from the relevant rights holder/authorized licensor identifying the exact runtime and game content/build, the licensee, and permissions for commercial self-hosting/distribution, modification/reskinning, campaign/level use, branding changes and intended platforms. Confirm notice, SDK, territory, duration and monetization conditions, and the licensor's authority for bundled components. A repository-wide MIT assertion, editable kit, embed snippet, or permission to monetize gameplay videos does not answer all of those questions.

## Practical alternative

Author a separate driving/physics game using a permissively licensed engine, new code, new levels and original or properly licensed assets/music/branding. Godot explicitly allows commercial engine redistribution under MIT with required notices and permits creators to choose their game's license. [Godot licensing](https://godotengine.org/license/) Keep the generic driving/balance/obstacle-course idea while independently designing its expression. The U.S. Copyright Office distinguishes unprotected ideas/systems from protected expression, including software and art; that principle is not a clearance opinion for a particular clone or every jurisdiction. [Copyright Office FAQ](https://www.copyright.gov/help/faq/faq-protect.html)
