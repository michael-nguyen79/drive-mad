// Fancade stores six 8x8x8 color planes. The high bit disables the face's glue.
export const voxelIndex = (x, y, z) => x + 8 * y + 64 * z;
export const position = (i) => [i % 8, (i >> 3) % 8, i >> 6];
const steps = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const solid = (bytes, i) => Boolean(bytes[i] & 127);
const boundary = (point) => point.some((a) => a === 0 || a === 7);

function validate(bytes) {
  if (bytes.length !== 3072) throw Error("Invalid native voxel length");
  for (let i = 0; i < 512; i++) {
    for (let side = 0; side < 6; side++) {
      const c = bytes[i + 512 * side] & 127;
      if (c > 33 || Boolean(c) !== solid(bytes, i))
        throw Error("Invalid face occupancy or palette");
    }
  }
}

function components(bytes) {
  const seen = new Set(),
    boxes = [];
  for (let seed = 0; seed < 512; seed++) {
    if (!solid(bytes, seed) || seen.has(seed)) continue;
    const min = [7, 7, 7],
      max = [0, 0, 0],
      queue = [seed];
    seen.add(seed);
    while (queue.length) {
      const i = queue.pop(),
        point = position(i);
      point.forEach((a, k) => {
        min[k] = Math.min(min[k], a);
        max[k] = Math.max(max[k], a);
      });
      for (const [side, step] of steps.entries()) {
        const next = point.map((a, k) => a + step[k]);
        if (next.some((a) => a < 0 || a > 7)) continue;
        const j = voxelIndex(...next);
        if (seen.has(j) || !solid(bytes, j)) continue;
        if ((bytes[512 * side + i] | bytes[512 * (side ^ 1) + j]) & 128)
          continue;
        seen.add(j);
        queue.push(j);
      }
    }
    boxes.push([...min, ...max]);
  }
  return boxes.sort((a, b) => a.join(",").localeCompare(b.join(",")));
}

export function assertPhysicalShape(before, after, collider) {
  validate(before);
  validate(after);
  let added = 0,
    removed = 0;
  for (let i = 0; i < 512; i++) {
    const was = solid(before, i),
      now = solid(after, i);
    for (let s = 0; s < 6; s++) {
      if ((before[i + s * 512] ^ after[i + s * 512]) & 128)
        throw Error("Changed face glue flag");
      if (collider && was !== now && before[i + s * 512] & 128)
        throw Error("Changed flagged attachment occupancy");
    }
    if (was === now) continue;
    if (collider && boundary(position(i)))
      throw Error("Changed exterior attachment occupancy");
    if (now) added++;
    else removed++;
  }
  const boxes = components(after);
  if (collider && JSON.stringify(components(before)) !== JSON.stringify(boxes))
    throw Error("Changed glue component bounds");
  return { added, removed, collider, boxes };
}

export function applyModel(before, model, collider, retainedColor = (c) => c) {
  if (model.length !== 512) throw Error("Expected an 8x8x8 model");
  const after = Buffer.from(before);
  for (let i = 0; i < 512; i++) {
    const keep = collider && boundary(position(i));
    for (let s = 0; s < 6; s++) {
      const offset = i + s * 512,
        old = before[offset] & 127;
      let color = model[i];
      if (keep && !solid(before, i)) color = 0;
      else if (keep && !color) color = retainedColor(old, i, s);
      after[offset] = (before[offset] & 128) | color;
    }
  }
  return after;
}

// Count greedy coplanar material rectangles. This is a geometry regression
// metric. The engine's exact mesh builder and total scene limit live in WASM.
export function surfaceRectangles(bytes) {
  let count = 0;
  for (const [side, step] of steps.entries()) {
    const axis = side >> 1,
      u = (axis + 1) % 3,
      v = (axis + 2) % 3;
    for (let depth = 0; depth < 8; depth++) {
      const plane = new Uint8Array(64);
      for (let i = 0; i < 64; i++) {
        const p = [0, 0, 0];
        p[axis] = depth;
        p[u] = i % 8;
        p[v] = i >> 3;
        const index = voxelIndex(...p);
        const nextDepth = depth + step[axis];
        p[axis] = nextDepth;
        if (nextDepth < 0 || nextDepth > 7 || !solid(bytes, voxelIndex(...p))) {
          plane[i] = bytes[index + 512 * side] & 127;
        }
      }
      for (let i = 0; i < 64; i++) {
        const material = plane[i];
        if (!material) continue;
        let width = 1;
        while ((i % 8) + width < 8 && plane[i + width] === material) width++;
        for (let row = i; row < 64; row += 8) {
          if (!plane.subarray(row, row + width).every((c) => c === material))
            break;
          plane.fill(0, row, row + width);
        }
        count++;
      }
    }
  }
  return count;
}
