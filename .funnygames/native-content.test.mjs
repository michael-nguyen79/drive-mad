import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { deflateSync, inflateSync } from "node:zlib";

import {
  readPackIndex,
  unpackData,
  repackData,
  decodeGame,
  patchGameVoxels,
} from "./native-content.mjs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
// Exact /assets/games/5F084A0BCE06B710 from the checksum-verified game.data.
const game = readFileSync(new URL("./fixtures/drive-mad-v30.zlib", import.meta.url));
const gamePath = "/assets/games/5F084A0BCE06B710";
const firstFile = "/assets/a";
const audioFile = "/assets/sounds/b.wav";
const lastFile = "/bundle_games.txt";
const smallPack = `<script>loadPackage({
  files: [
    {filename: "${firstFile}", start: 0, end: 3},
    {filename: "${audioFile}", start: 3, end: 5, audio: 1},
    {filename: "${lastFile}", start: 5, end: 6},
  ],
  remote_package_size: 6,
});</script>`;
const smallData = Buffer.from("abcDEF");

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("reads all 249 contiguous source files including scientific notation offsets", () => {
  const index = readPackIndex(html);
  assert.equal(index.length, 249);
  assert.equal(index[0].start, 0);
  for (const [i, entry] of index.entries()) {
    assert.ok(entry.start < entry.end);
    if (i > 0) assert.equal(entry.start, index[i - 1].end);
  }
  assert.equal(index.at(-1).end, 717057);
  assert.deepEqual(index.find(({ filename }) => filename === gamePath), {
    filename: gamePath,
    start: 400941,
    end: 451559,
  });
  assert.equal(index.find(({ filename }) => filename.endsWith("QpF_LIST_ELEMENT_Qp")).end, 51000);
  assert.equal(index.find(({ filename }) => filename.endsWith("QQF_LERP_Q")).start, 51000);
  assert.equal(index.filter(({ audio }) => audio === 1).length, 15);
});

test("extracts the pinned game entry from the real resource table", () => {
  const data = Buffer.alloc(717057);
  game.copy(data, 400941);
  const files = unpackData(html, data);
  assert.equal(files.size, 249);
  assert.equal(hash(files.get(gamePath)), "430bdc701357b8f6d109e3b467e48d915ec1344f54898aa9ab67196816fa4f32");
});

test("repacks growing and shrinking files with new offsets and keeps loader metadata", () => {
  const { html: output, data, index } = repackData(smallPack, smallData, new Map([
    [firstFile, Buffer.from("01234")],
    [audioFile, Uint8Array.of(88)],
  ]));
  assert.equal(data.toString(), "01234XF");
  assert.equal(smallData.toString(), "abcDEF");
  assert.equal(output, smallPack
    .replace("start: 0, end: 3", "start: 0, end: 5")
    .replace("start: 3, end: 5", "start: 5, end: 6")
    .replace("start: 5, end: 6},", "start: 6, end: 7},")
    .replace("remote_package_size: 6", "remote_package_size: 7"));
  assert.deepEqual(index, [
    { filename: firstFile, start: 0, end: 5 },
    { filename: audioFile, start: 5, end: 6, audio: 1 },
    { filename: lastFile, start: 6, end: 7 },
  ]);
  assert.deepEqual(readPackIndex(output), index);
  assert.equal(unpackData(output, data).get(lastFile).toString(), "F");
});

test("leaves the loader HTML and data byte-identical for a no-op repack", () => {
  const data = Buffer.alloc(717057);
  game.copy(data, 400941);
  const result = repackData(html, data, new Map([[gamePath, game]]));
  assert.equal(result.html, html);
  assert.deepEqual(result.data, data);
});

test("rejects unsafe and duplicate virtual filenames", () => {
  for (const path of ["/assets/../a", "/assets/./a", "/assets//a", "../a", "/assets/%2e%2e/a", "/assets/..\\a", audioFile]) {
    assert.throws(() => readPackIndex(smallPack.replace(firstFile, () => path)), /filename/i);
  }
});

test("rejects overlaps, gaps, invalid ranges and invalid declared package sizes", () => {
  for (const start of ["2", "4", "3e-1", "9999999999999999", "-3", "03"]) {
    assert.throws(() => readPackIndex(smallPack.replace("start: 3", `start: ${start}`)), /range|table/i);
  }
  assert.throws(() => readPackIndex(smallPack.replace("end: 5", "end: 2")), /range/i);
  assert.throws(() => readPackIndex(smallPack.replace("remote_package_size: 6", "remote_package_size: 7")), /size/i);
  assert.throws(() => readPackIndex(`${smallPack}\n${smallPack}`), /table/i);
});

test("rejects a data length that differs from the declared package size", () => {
  for (const data of [smallData.subarray(0, 5), Buffer.alloc(7)]) {
    assert.throws(() => unpackData(smallPack, data), /length|size/i);
    assert.throws(() => repackData(smallPack, data, new Map()), /length|size/i);
  }
});

test("rejects a replacement for a file outside the package table", () => {
  assert.throws(() => repackData(smallPack, smallData, new Map([["/assets/unknown", Buffer.alloc(1)]])), /unknown.*file/i);
});

test("decodes the pinned version-30 asset as 169 raw records including 100 levels", () => {
  const { raw, version, idOffset, title, prefabs } = decodeGame(game);
  assert.equal(version, 30);
  assert.equal(idOffset, 596);
  assert.equal(title, "Drive Mad");
  assert.equal(raw.length, 969173);
  assert.equal(hash(raw), "f9b3fc67a9066254fee6d64e9cdc45edf6373aa42fde1ad13b7cf00cb324ccb9");
  assert.equal(prefabs.length, 169);
  assert.equal(prefabs.filter(({ type }) => type === 3).length, 100);
  assert.equal(prefabs.filter(({ voxelSpan }) => voxelSpan).length, 69);
  assert.equal(prefabs.reduce((sum, { connections }) => sum + connections.length, 0), 1211);
  assert.equal(prefabs[0].span.start, 119);
  assert.equal(prefabs.at(-1).span.end, raw.length);
  for (const [i, prefab] of prefabs.entries()) {
    assert.equal(prefab.id, i + 596);
    if (i > 0) assert.equal(prefab.span.start, prefabs[i - 1].span.end);
  }
});

test("exposes native grid IDs, script spans, collider defaults and group membership", () => {
  const { prefabs } = decodeGame(game);
  const first = prefabs[0];
  assert.deepEqual(first.grid.dimensions, [28, 7, 6]);
  assert.deepEqual(first.grid.span, { start: 134, end: 2492 });
  assert.deepEqual(first.grid.idsSpan, { start: 140, end: 2492 });
  assert.deepEqual(Array.from(first.grid.ids.subarray(0, 8)), [0, 0, 0, 0, 0, 38, 39, 0]);
  assert.deepEqual(first.settingsSpan, { start: 2492, end: 2514 });
  assert.deepEqual(first.settings[0], {
    index: 0, type: 5, position: [5, 0, 0],
    span: { start: 2494, end: 2514 }, valueSpan: { start: 2502, end: 2514 },
  });
  assert.deepEqual(first.connectionsSpan, { start: 2514, end: 2540 });
  assert.deepEqual(first.connections[0], {
    from: [5, 0, 0], to: [7, 4, 5], fromVoxel: [14, 1, 11], toVoxel: [0, 3, 3],
    span: { start: 2516, end: 2540 },
  });
  const car = prefabs.find(({ id }) => id === 697);
  assert.deepEqual([car.name, car.colliderByte, car.collider, car.type], ["Car Middle", null, 1, 0]);
  const wheel = prefabs.find(({ id }) => id === 699);
  assert.deepEqual([wheel.name, wheel.colliderByte, wheel.collider], ["Wheel 8x8", 2, 2]);
  const cloud = prefabs.find(({ id }) => id === 739);
  assert.deepEqual([cloud.name, cloud.colliderByte, cloud.collider], ["Cloud", 0, 0]);
  const pedalSegment = prefabs.find(({ id }) => id === 702);
  assert.deepEqual([pedalSegment.groupId, pedalSegment.groupPosition], [701, [0, 1, 0]]);
});

test("keeps the exact compressed bytes for empty and unchanged voxel edits", () => {
  const { raw } = decodeGame(game);
  assert.deepEqual(patchGameVoxels(game, new Map()), game);
  const voxels = Uint8Array.from(raw.subarray(578299, 581371));
  const result = patchGameVoxels(game, new Map([[697, voxels]]));
  assert.deepEqual(result, game);
  assert.deepEqual(inflateSync(result), raw);
});

test("patches only the requested existing 3072-byte span", () => {
  const original = inflateSync(game);
  const start = 578299;
  const end = 581371;
  const voxels = Uint8Array.from(original.subarray(start, end), (byte) => byte ^ 1);
  const result = patchGameVoxels(game, new Map([[697, voxels]]));
  const { raw, version, prefabs } = decodeGame(result);
  assert.equal(version, 30);
  assert.equal(raw.length, original.length);
  assert.deepEqual(prefabs.find(({ id }) => id === 697).voxelSpan, { start, end });
  assert.deepEqual(raw.subarray(0, start), original.subarray(0, start));
  assert.deepEqual(raw.subarray(start, end), Buffer.from(voxels));
  assert.deepEqual(raw.subarray(end), original.subarray(end));
  assert.deepEqual(inflateSync(game), original);
});

test("preserves raw flags and opaque optional fields during a voxel edit", () => {
  const header = Buffer.from([30, 0, 0, 0, 0, 17, 0, 1, 0]);
  const metadata = Buffer.from([0xf8, 0xf7, 0xfe, 0xd1, 0x11, 0x22, 0x33, 0x44, 0xa7, 0xf3, 17, 0, 0x80, 0, 0xff]);
  const compressed = deflateSync(Buffer.concat([header, metadata, Buffer.alloc(3072)]));
  const result = patchGameVoxels(compressed, new Map([[17, Uint8Array.from({ length: 3072 }, () => 61)]]));
  const { raw, prefabs: [prefab] } = decodeGame(result);
  assert.deepEqual(raw.subarray(0, 24), Buffer.concat([header, metadata]));
  assert.deepEqual(prefab.header, [0xf8, 0xf7]);
  assert.equal(prefab.type, 0xfe);
  assert.equal(prefab.data1, 0xd1);
  assert.equal(prefab.data2, 0x44332211);
  assert.equal(prefab.backgroundColor, 0xa7);
  assert.equal(prefab.colliderByte, 0xf3);
  assert.deepEqual(prefab.groupPosition, [0x80, 0, 0xff]);
});

test("rejects unknown or voxel-free prefab IDs and incorrectly sized replacements", () => {
  assert.throws(() => patchGameVoxels(game, new Map([[9999, Buffer.alloc(3072)]])), /unknown.*prefab/i);
  assert.throws(() => patchGameVoxels(game, new Map([[596, Buffer.alloc(3072)]])), /no voxel/i);
  assert.throws(() => patchGameVoxels(game, new Map([[697, Buffer.alloc(3071)]])), /3072/);
  assert.throws(() => patchGameVoxels(game, new Map([["697", Buffer.alloc(3072)]])), /unknown.*prefab/i);
});

test("rejects invalid, truncated, unsupported and overlong game streams", () => {
  const raw = inflateSync(game);
  assert.throws(() => decodeGame(Buffer.from("corrupt")), /zlib|compress/i);
  assert.throws(() => decodeGame(game.subarray(0, -1)), /zlib|compress/i);
  assert.throws(() => decodeGame(Buffer.concat([game, Buffer.of(0)])), /trailing.*compress/i);
  assert.throws(() => decodeGame(deflateSync(raw.subarray(0, -1))), /truncated/i);
  assert.throws(() => decodeGame(deflateSync(Buffer.concat([raw, Buffer.of(0)]))), /trailing|extra/i);
  for (const version of [26, 31]) {
    raw.writeUInt16LE(version);
    assert.throws(() => decodeGame(deflateSync(raw)), new RegExp(`version.*${version}`, "i"));
  }
});

test("keeps an empty replacement in the table at its new offset", () => {
  const packed = repackData(smallPack, smallData, new Map([[audioFile, Buffer.alloc(0)]]));
  assert.equal(packed.data.toString(), "abcF");
  assert.deepEqual(readPackIndex(packed.html)[1], {
    filename: audioFile, start: 3, end: 3, audio: 1,
  });
  assert.equal(unpackData(packed.html, packed.data).get(audioFile).length, 0);
});

test("rejects a prefab grid that cannot fit in the remaining data", () => {
  const header = Buffer.from([30, 0, 0, 0, 0, 17, 0, 1, 0]);
  const grid = Buffer.from([4, 0, 255, 255, 255, 255, 255, 255]);
  assert.throws(() => decodeGame(deflateSync(Buffer.concat([header, grid]))), /truncated.*grid/i);
});

// Exact /assets/blocks/{BRICKS,FRAME_F,E_JOY_SENSOR_VE} entries from game.data.
const stockFixtures = [
  ["stock-bricks-v27", 27, 493, 2, "400c5a5a7dde9b04f3bc3eea2cd41c25128d9c4f4c86e2bbe9f895aa9e9d40e1"],
  ["stock-frame-v28", 28, 566, 3, "9665ad9d4000b0acd202fef7dc10e332ef55d37d6febd805e61b36580896e953"],
  ["stock-joystick-v29", 29, 596, 5, "435e69c2d70ede0e0049b1ab7c5f819906cfcc7d12962b06f710aee2d9bdc4b0"],
];
const readStockFixture = (name) => readFileSync(new URL(`./fixtures/${name}.zlib`, import.meta.url));

for (const [name, version, idOffset, prefabCount, digest] of stockFixtures) {
  test(`reads every byte of the pinned ${name} asset`, () => {
    const stock = readStockFixture(name);
    const decoded = decodeGame(stock);
    assert.equal(decoded.version, version);
    assert.equal(decoded.idOffset, idOffset);
    assert.equal(decoded.prefabs.length, prefabCount);
    assert.equal(decoded.prefabs.at(-1).span.end, decoded.raw.length);
    assert.equal(hash(decoded.raw), digest);
  });
}

test("edits a stock voxel span without upgrading the source version", () => {
  const stock = readStockFixture("stock-bricks-v27");
  const raw = inflateSync(stock);
  const voxels = Buffer.from(raw.subarray(87, 3159));
  voxels[0] ^= 1;
  const result = patchGameVoxels(stock, new Map([[494, voxels]]));
  const decoded = decodeGame(result);
  assert.equal(decoded.version, 27);
  assert.deepEqual(decoded.raw.subarray(0, 87), raw.subarray(0, 87));
  assert.deepEqual(decoded.raw.subarray(87), voxels);
});
