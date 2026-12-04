import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { stageGameAssets } from "./stage-assets.mjs";
import { decodeGame, patchGameVoxels, unpackData } from "./native-content.mjs";
import { audioReplacements } from "./reskin-audio.mjs";
import { adaptHtml } from "./build-lib.mjs";

const source = await readFile(
  new URL("../index.html", import.meta.url),
  "utf8",
);
const originalData = await readFile(
  new URL("./fixtures/drive-mad-original.data", import.meta.url),
);
const originalFiles = unpackData(source, originalData);
const gamePath = "/assets/games/5F084A0BCE06B710";
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function candidateArt() {
  const original = originalFiles.get(gamePath);
  const game = decodeGame(original);
  const prefab = game.prefabs.find((row) => row.id === 697);
  const voxels = Buffer.from(
    game.raw.subarray(prefab.voxelSpan.start, prefab.voxelSpan.end),
  );
  const at = voxels.findIndex((value) => (value & 127) === 20);
  assert.ok(at >= 0);
  voxels[at] = (voxels[at] & 128) | 26;
  return {
    replacements: new Map([
      [gamePath, patchGameVoxels(original, new Map([[697, voxels]]))],
    ]),
    coverage: [
      {
        resource: gamePath,
        status: "replace",
        reason: "Integration fixture voxel patch",
      },
    ],
    physicsReport: { fixture: true, scriptBytesUnchanged: true },
  };
}

test("staging repacks variable-length native content and exact audio replacements without touching other resources", () => {
  assert.equal(
    sha256(originalData),
    "a47bc6d455d2d1997dd1093a73a046f1353a965eba3e2436baa4e338644d8c63",
  );
  const art = candidateArt();
  const staged = stageGameAssets(source, originalData, art);
  const files = unpackData(staged.html, staged.data);
  assert.equal(files.size, 249);
  assert.deepEqual(files.get(gamePath), art.replacements.get(gamePath));
  for (const [name, bytes] of originalFiles) {
    if (name === gamePath || name.startsWith("/assets/sounds/")) continue;
    assert.deepEqual(files.get(name), bytes, name);
  }
  for (const [name, bytes] of audioReplacements())
    assert.deepEqual(files.get(name), bytes, name);
  assert.equal(staged.files.size, 249);
  assert.deepEqual(
    staged.files.get("/assets/views/baloo2.woff"),
    originalFiles.get("/assets/views/baloo2.woff"),
  );
  assert.ok(staged.webAssets.get("audio/level-1.mp3").length > 0);
  assert.ok(staged.html.includes("funnygames-music-toggle"));
  assert.deepEqual(staged.coverage, art.coverage);
  assert.deepEqual(staged.physicsReport, art.physicsReport);
});

test("staging preserves all native non-voxel bytes, game identity, save mount and Balanced rendering", () => {
  const staged = stageGameAssets(source, originalData, candidateArt());
  const before = decodeGame(originalFiles.get(gamePath));
  const after = decodeGame(staged.files.get(gamePath));
  assert.equal(after.version, 30);
  assert.equal(after.title, before.title);
  assert.equal(after.idOffset, before.idOffset);
  assert.equal(after.prefabs.length, 169);
  let cursor = 0;
  for (const row of before.prefabs) {
    if (!row.voxelSpan) continue;
    assert.deepEqual(
      after.raw.subarray(cursor, row.voxelSpan.start),
      before.raw.subarray(cursor, row.voxelSpan.start),
    );
    cursor = row.voxelSpan.end;
  }
  assert.deepEqual(after.raw.subarray(cursor), before.raw.subarray(cursor));
  const releaseId = "a".repeat(40) + "-123-1";
  const html = adaptHtml(staged.html, {
    releaseId,
    basePath: `/releases/${releaseId}/`,
  });
  assert.match(html, /Math\.min\(dpr, 1\.5\)/);
  assert.match(html, /FS\.mount\(IDBFS, \{\}, "\/sandbox"\)/);
  assert.match(html, /DB_VERSION: 21/);
  assert.doesNotMatch(html, /deckard\.openprocessing\.org/);
  assert.ok(html.includes("audio/level-1.mp3"));
});

test("staging rejects missing art, colliding replacement ownership and unresolved package names", () => {
  assert.throws(() => stageGameAssets(source, originalData), /art/i);
  const candidate = candidateArt();
  candidate.replacements.set(
    "/assets/sounds/error1.wav",
    Buffer.from("not an art resource"),
  );
  assert.throws(
    () => stageGameAssets(source, originalData, candidate),
    /collision|duplicate|audio/i,
  );
  const unknown = candidateArt();
  unknown.replacements.set("/assets/not-present", Buffer.from("x"));
  assert.throws(
    () => stageGameAssets(source, originalData, unknown),
    /unknown/i,
  );
});
