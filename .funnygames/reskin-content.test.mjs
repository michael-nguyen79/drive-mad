import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decodeGame } from "./native-content.mjs";
import { reskinContent } from "./reskin-content.mjs";
const path = "/assets/games/5F084A0BCE06B710";
const source = fs.readFileSync(
  new URL("./fixtures/drive-mad-v30.zlib", import.meta.url),
);

test("vehicle and cloud change shape, while untouched spans remain identical", () => {
  const other = "/assets/blocks/UNRECOGNIZED";
  const { replacements, coverage, physicsReport } = reskinContent(
    new Map([
      [path, source],
      [other, source],
    ]),
  );
  assert.equal(replacements.has(other), false);
  const before = decodeGame(source),
    after = decodeGame(replacements.get(path));
  const restored = Buffer.from(after.raw);
  for (const record of coverage.prefabs.filter(
    (record) => record.action === "replace",
  )) {
    const { start, end } =
      before.prefabs[record.id - before.idOffset].voxelSpan;
    assert.ok(record.added + record.removed > 0);
    before.raw.copy(restored, start, start, end);
  }
  assert.deepEqual(restored, before.raw);
  for (const id of [697, 709, 723, 699, 739])
    assert.ok(
      coverage.prefabs.some((p) => p.id === id && p.action === "replace"),
    );
  assert.ok(physicsReport.parts.length >= 4);
});

test("instanced mountain stays within the original six solid monochrome rectangles", () => {
  const { replacements } = reskinContent(new Map([[path, source]]));
  const { raw, prefabs, idOffset } = decodeGame(replacements.get(path));
  const { start, end } = prefabs[724 - idOffset].voxelSpan;
  const voxels = raw.subarray(start, end);
  const cells = [...voxels.subarray(0, 512)]
    .map((c, i) => (c ? [i % 8, (i >> 3) % 8, i >> 6] : null))
    .filter(Boolean);
  const extents = [0, 1, 2].map(
    (axis) =>
      Math.max(...cells.map((p) => p[axis])) -
      Math.min(...cells.map((p) => p[axis])) +
      1,
  );
  assert.equal(
    cells.length,
    extents.reduce((a, b) => a * b),
    "cost of one solid cuboid",
  );
  assert.equal(
    new Set([...voxels].filter(Boolean)).size,
    1,
    "one material across each face",
  );
  assert.equal(extents[0], 8);
  assert.equal(extents[2], 8);
  const old = decodeGame(source);
  const span = old.prefabs[724 - old.idOffset].voxelSpan;
  assert.deepEqual(
    voxels,
    old.raw.subarray(span.start, span.end),
    "retain original sky-filling mountain",
  );
});

test("each of the 100 native starting grids references fitted vehicle geometry", () => {
  const { coverage } = reskinContent(new Map([[path, source]]));
  assert.equal(coverage.levels.length, 100);
  for (const level of coverage.levels)
    assert.ok(level.changedVehicleIds.length, level.name);
  for (const id of [
    707, 710, 716, 717, 740, 743, 745, 747, 748, 750, 762, 763, 764,
  ]) {
    assert.ok(
      coverage.prefabs.some(
        (record) => record.id === id && record.action === "replace",
      ),
      String(id),
    );
  }
});

test("known stock art is selected by its virtual path and checksum, even with repeated local IDs", () => {
  const name = "/assets/blocks/FLOWERS";
  const flower = Buffer.from(
    "eAHt0bEORTAYBeDqvXENNyaJiKVMXsPCxDv8oREJlSDx+kjEKNHanHZsT0/zfyFzSrmInHr5L2icWyUKalTrpiIjVVEtRbOdRZyzb/A571oW23fME+eXdcMix4k9u2zNnH/EPdusUiPu6f75ovLuk775GIz64Q9/+MMf/vCHP/zh/xr/FTUQFz4=",
    "base64",
  );
  const impostor = "/assets/blocks/UNRECOGNIZED";
  const { replacements } = reskinContent(
    new Map([
      [path, source],
      [name, flower],
      [impostor, flower],
    ]),
  );
  assert.ok(replacements.has(name));
  assert.equal(replacements.has(impostor), false);
  assert.throws(
    () =>
      reskinContent(
        new Map([
          [path, source],
          [name, source],
        ]),
      ),
    /stock.*checksum/i,
  );
});

test("rubber lugs show raised highlights, retaining the accepted geometry, glue and orange hubs", () => {
  const { replacements } = reskinContent(new Map([[path, source]]));
  const { raw, prefabs, idOffset } = decodeGame(replacements.get(path));
  const mask = createHash("sha256");
  for (const id of [699, 707, 710, 740, 743, 747, 748, 750, 762, 763, 764]) {
    const { start, end } = prefabs[id - idOffset].voxelSpan;
    const bytes = raw.subarray(start, end);
    mask.update(bytes.map((v) => (v & 128) | Number(Boolean(v & 127))));
    if ([707, 710, 762, 763, 764].includes(id)) {
      const top = bytes.subarray(1024, 1536);
      assert.ok(
        top.some((v) => (v & 127) === 3),
        "charcoal tread highlight " + id,
      );
      assert.ok(
        bytes.some((v) => (v & 127) === 2),
        "dark sidewall " + id,
      );
    } else {
      assert.ok(
        bytes.some((v) => (v & 127) === 17),
        "orange hub " + id,
      );
    }
  }
  assert.equal(
    mask.digest("hex"),
    "d9574e8264ed3171123348e70553d86bd09d4e9bf8b02e1735ef039e9af0901c",
  );
});
