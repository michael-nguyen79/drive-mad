import test from "node:test";
import assert from "node:assert/strict";
import { voxelIndex, applyModel, assertPhysicalShape } from "./voxel-art.mjs";

function cube() {
  return Buffer.alloc(3072, 20);
}

test("x is fastest and each of the six faces occupies its own plane", () => {
  assert.equal(voxelIndex(3, 5, 7), 491);
  const original = cube();
  original[3 * 512 + 491] |= 128;
  const model = Array(512).fill(14);
  const art = applyModel(original, model, 1);
  assert.equal(art[491], 14);
  assert.equal(art[3 * 512 + 491], 142);
  assert.equal(original[491], 20);
});

test("a connected shape can change inside its original box while preserving attachments", () => {
  const model = Array(512).fill(17);
  model[voxelIndex(3, 4, 4)] = 0;
  const original = cube();
  const art = applyModel(original, model, 1);
  assert.equal(assertPhysicalShape(original, art, 1).removed, 1);
  const bad = Buffer.from(art);
  bad[voxelIndex(0, 4, 4)] = 0;
  assert.throws(
    () => assertPhysicalShape(original, bad, 1),
    /attachment|occupancy/,
  );
  const split = Buffer.from(art);
  for (let x = 2; x <= 4; x++)
    for (let y = 2; y <= 4; y++)
      for (let z = 2; z <= 4; z++) {
        if (x === 3 && y === 3 && z === 3) continue;
        for (let side = 0; side < 6; side++)
          split[voxelIndex(x, y, z) + side * 512] = 0;
      }
  assert.throws(() => assertPhysicalShape(original, split, 1), /component/);
});

test("surface rectangle estimate counts greedy material patches on exposed planes", async () => {
  const { surfaceRectangles } = await import("./voxel-art.mjs");
  const plain = cube();
  assert.equal(surfaceRectangles(plain), 6);
  const marked = Buffer.from(plain);
  marked[voxelIndex(7, 3, 3)] = 14;
  assert.equal(surfaceRectangles(marked), 10);
});

test("a flagged interior attachment face keeps its solid cell even with unchanged outer envelope", () => {
  const before = cube(),
    i = voxelIndex(2, 3, 4);
  before[i] |= 128;
  const after = Buffer.from(before);
  for (let side = 0; side < 6; side++) after[i + 512 * side] &= 128;
  assert.throws(
    () => assertPhysicalShape(before, after, 1),
    /flagged attachment/,
  );
});
