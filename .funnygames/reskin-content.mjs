import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { decodeGame, patchGameVoxels } from "./native-content.mjs";
import {
  voxelIndex,
  position,
  applyModel,
  assertPhysicalShape,
  surfaceRectangles,
} from "./voxel-art.mjs";

const campaign = "/assets/games/5F084A0BCE06B710";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const art = new URL("./skin/art/", import.meta.url);
function readPinnedArt(name, expected) {
  const bytes = readFileSync(new URL(name, art));
  if (digest(bytes) !== expected) throw Error("Art checksum mismatch: " + name);
  return bytes;
}
const sources = JSON.parse(
  readPinnedArt(
    "sources.json",
    "39a0f7a6ce8dcaae752ac00080e089356ec816e7a19afd434ee88a0252900c8f",
  ),
);
for (const pack of sources) {
  for (const [name, expected] of Object.entries(pack.files))
    readPinnedArt(name, expected);
}
const models = JSON.parse(
  readPinnedArt(
    "models.json",
    "0b6eb906b153c83b2f9918be9d5ecf8a5f2e32e8f37bfaeb502a094feed21b4e",
  ),
);
for (const model of Object.values(models))
  model.cells = Buffer.from(model.cells, "hex");
const retained =
  "Original Fancade / Drive Mad material under existing game terms; separate from CC0 donors.";
const bodySection = new Map([
  [723, 0],
  [697, 8],
  [709, 16],
]);

function vehicleColor(c) {
  return { 2: 25, 19: 16, 20: 17, 21: 18 }[c] ?? c;
}

function body(id, native) {
  const start = bodySection.get(id);
  return Array.from({ length: 512 }, (_, i) => {
    const [x, y, z] = position(i);
    // Slice a single 24-voxel-long donor across the modular rear, cab and hood.
    // The hood is a separate, five-voxel-tall Box. Fit down within its own envelope.
    if (id === 709 && y > 4) return 0;
    const sy = id === 709 ? Math.round((y * 7) / 4) : y;
    const stamp = models.body.cells[start + x + 24 * (sy + 8 * z)];
    if (y <= 1 && native[i]) return 3; // Continuous chassis and sill.
    if (id !== 709 && y >= 4 && y <= 6) {
      if (z === 1 || z === 6) {
        if (stamp && x !== 0 && x !== 7) return x + y === 9 ? 4 : 25;
      }
      if (stamp && z >= 2 && z <= 5) return stamp;
    }
    if (y === 7 && (z === 1 || z === 6)) return 3; // Fore/aft roof rails.
    return stamp;
  });
}

function wheel(native) {
  return Array.from({ length: 512 }, (_, i) => {
    const [x, y, z] = position(i);
    if (!(native[i] & 127)) return 0;
    const radius = Math.hypot(x - 3.5, y - 3.5);
    const stamp = models.wheel.cells[x + 8 * (y + 8 * (z === 3 ? 0 : 5))];
    // Cut four paired lug recesses inside the sidewalls. Keep the contact band,
    // axle center, sphere extent, and opposing wall around each pocket.
    const insideDonorRing = !sample(models.wheel, x, y, 3);
    if (
      insideDonorRing &&
      (z === 3 ? x === 2 : x === 5) &&
      (y === 2 || y === 5)
    )
      return 0;
    if (radius < 1) return 17;
    if (radius < 2.5) return stamp === 5 ? 5 : 3;
    return 2;
  });
}

const sculptedWheels = new Set([740, 743, 747, 748, 750]);
const treadIds = new Set([707, 710, 762, 763, 764]);
const cargoIds = new Set([716, 717, 745]);

function sample(model, x, y, z) {
  const [w, h, d] = model.shape;
  if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d) return 0;
  return model.cells[x + w * (y + h * z)];
}

function cargo(id, native) {
  const box = id === 717;
  const donor = box ? models.crate : id === 716 ? models.suv : models.flatbed;
  const cells = Array.from({ length: 512 }, (_, i) => {
    const [x, y, z] = position(i),
      old = native[i] & 127;
    if (box) {
      if (x > 0 && x < 7 && z > 0 && z < 7 && y > 0 && y <= 6) {
        const c = sample(donor, x - 1, y - 1, z - 1);
        return c ? (y === 1 || y === 6 || x === 1 || x === 6 ? 16 : 18) : 0;
      }
      return old ? 3 : 0;
    }
    if (y > 4) return 0;
    const stamp = sample(donor, x + 2, Math.round((y * 7) / 4), z);
    if (old && y <= 1) return 3;
    if (id === 745 && old && y >= 3) return 16; // Uprights and bed rails.
    if (id === 716 && y === 3 && old) return 4;
    return stamp ? (y === 4 ? 17 : 4) : 0;
  });
  return { donor, cells };
}

function variantWheel(id, native) {
  const center = id === 748 ? 3 : 3.5;
  const outer = id === 740 ? 3 : id === 748 ? 3.5 : 4;
  return Array.from({ length: 512 }, (_, i) => {
    const [x, y, z] = position(i);
    if (!(native[i] & 127)) return 0;
    const dx = x - center,
      dy = y - center,
      radius = Math.hypot(dx, dy);
    const face =
      id === 750 || id === 747 ? z === 1 || z === 6 : z === 3 || z === 4;
    // Cut sidewall pockets while leaving the contact perimeter, axle and capped
    // studs in place. The square wheel retains its original square outside.
    const donorX = Math.round(3.5 + (dx * 3.5) / outer),
      donorY = Math.round(3.5 + (dy * 3.5) / outer);
    const insideDonorRing = !sample(models.wheel, donorX, donorY, 3);
    if (
      insideDonorRing &&
      face &&
      x === Math.floor(center) &&
      (y === Math.floor(center) - 1 || y === Math.ceil(center) + 1)
    ) {
      if (
        id !== 743 ||
        ![2, 5].some((depth) => native[voxelIndex(x, y, depth)] & 127)
      ) {
        if (id === 750 || id === 747 || z === 3) return 0;
      }
    }
    const stamp = sample(models.wheel, donorX, donorY, z < 4 ? 0 : 5);
    if (radius < 1) return 17;
    if (radius < outer * 0.65) return stamp === 5 ? 5 : 3;
    return 2;
  });
}

function tread(id, native) {
  // These are individual repeated lugs rotated around a separate Sphere. A
  // whole wheel mesh in each instance would multiply its apparent radius.
  return Array.from({ length: 512 }, (_, i) => {
    const [x, y, z] = position(i);
    if (!(native[i] & 127)) return 0;
    if (id === 707 && ((z === 1 && x === 3) || (z === 5 && x === 4))) return 0;
    if (id === 710 && y === 1 && ((z === 0 && x === 3) || (z === 6 && x === 4)))
      return 0;
    if (id !== 707 && y > 0 && ((x === 2 && z < 2) || (x === 5 && z > 4)))
      return 0;
    const stamp = sample(
      models.wheel,
      Math.min(7, x),
      Math.min(7, y + 4),
      Math.min(5, z),
    );
    if (id === 763 && (native[i] & 127) >= 4) return 5; // Metal ice studs.
    return stamp === 5 && y > 0 ? 3 : 2;
  });
}

function cloud() {
  // Keep native height for the stretched cloud instances. A wide shelf and
  // offset crown read as a cloud even after anisotropic scaling.
  return Array.from({ length: 512 }, (_, i) => {
    const [x, y, z] = position(i);
    return y === 0 && ((z >= 2 && z <= 5) || (x >= 2 && x <= 5)) ? 6 : 0;
  });
}

function stockShape(name, native) {
  const flower = name.endsWith("/FLOWERS");
  const donor = flower ? models.flower : models.shrub;
  const cells = Array.from({ length: 512 }, (_, i) => {
    const [x, y, z] = position(i);
    const stamp = sample(donor, x - 1, y, z - 1);
    if (flower) return stamp;
    if (!(native[i] & 127)) return 0;
    // Keep the existing bush's anchored base and fit the donor leaves above.
    return y < 2 ? 22 : stamp ? 23 : 0;
  });
  return { donor, cells };
}

const stockDigests = new Map([
  [
    "/assets/blocks/FLOWERS",
    "a64b46df1f24216549f47d21b1c6a731ccc24542400ed3b75fdb2004416cd1db",
  ],
  [
    "/assets/blocks/SHRUB",
    "73da2bd348549189852698c092da7b6a8fb5259af5b6d136bfe31722364d48c4",
  ],
]);

function stockResources(files, replacements, parts) {
  const records = [];
  for (const [name, originalFile] of files) {
    if (!name.startsWith("/assets/blocks/")) continue;
    if (!stockDigests.has(name)) {
      records.push({
        file: name,
        action: "retain",
        reason: name.endsWith("/SFX_Fp")
          ? "Opaque older native wrapper"
          : "Native stock material, mechanics, or editor block outside selected scenery",
        license: retained,
      });
      continue;
    }
    if (digest(originalFile) !== stockDigests.get(name))
      throw Error("Stock art checksum mismatch " + name);
    const { raw, prefabs } = decodeGame(originalFile);
    const [p] = prefabs.filter((p) => p.voxelSpan);
    const original = raw.subarray(p.voxelSpan.start, p.voxelSpan.end);
    const { donor, cells } = stockShape(name, original);
    const patch = applyModel(original, cells, p.collider);
    const report = assertPhysicalShape(original, patch, p.collider);
    if (!report.added && !report.removed)
      throw Error("Stock replacement did not change shape: " + name);
    parts.push({
      file: name,
      id: p.id,
      ...report,
      surfaceBefore: surfaceRectangles(original),
      surfaceAfter: surfaceRectangles(patch),
    });
    const file = patchGameVoxels(originalFile, new Map([[p.id, patch]]));
    replacements.set(name, file);
    records.push({
      file: name,
      action: "replace",
      id: p.id,
      donor: donor.file,
      group: donor.group,
      license: "CC0-1.0 donor fitted to original native prefab",
      added: report.added,
      removed: report.removed,
      originalSha256: digest(originalFile),
      outputSha256: digest(file),
    });
  }
  return records;
}

export function reskinContent(files) {
  const source = files.get(campaign);
  if (
    !source ||
    digest(source) !==
      "430bdc701357b8f6d109e3b467e48d915ec1344f54898aa9ab67196816fa4f32"
  )
    throw Error("Expected pinned Drive Mad campaign");
  const { raw, prefabs } = decodeGame(source);
  const patches = new Map(),
    records = [],
    parts = [];
  for (const p of prefabs.filter((p) => p.voxelSpan)) {
    const { start, end } = p.voxelSpan,
      original = raw.subarray(start, end);
    const record = { id: p.id, name: p.name, collider: p.collider };
    let model, donor;
    if (bodySection.has(p.id)) {
      model = body(p.id, original);
      donor = models.body;
    }
    if (p.id === 699) {
      model = wheel(original);
      donor = models.wheel;
    }
    if (sculptedWheels.has(p.id)) {
      model = variantWheel(p.id, original);
      donor = models.wheel;
    }
    if (treadIds.has(p.id)) {
      model = tread(p.id, original);
      donor = models.wheel;
    }
    if (cargoIds.has(p.id)) {
      const cargoPart = cargo(p.id, original);
      model = cargoPart.cells;
      donor = cargoPart.donor;
    }
    if (p.id === 739) {
      model = cloud();
      donor = { file: "Original voxel cloud shelf", group: "cloud" };
    }
    if (!model) {
      records.push({
        ...record,
        action: "retain",
        reason:
          p.id === 724
            ? "The instanced rock exceeded the native geometry limit; its single cuboid approximation produced floating bars."
            : "Native mechanism, course, script, or auxiliary material preserved",
        license: retained,
      });
      continue;
    }
    const patch = applyModel(original, model, p.collider, vehicleColor);
    if (treadIds.has(p.id)) {
      // Each lug is turned around the wheel. The native +Y face points out
      // along the tread, so its molded ridges remain visible through rotation.
      for (let i = 2 * 512; i < 3 * 512; i++) {
        if ((patch[i] & 127) === 2 && (original[i] & 127) >= 2)
          patch[i] = (patch[i] & 128) | 3;
      }
    }
    const report = assertPhysicalShape(original, patch, p.collider);
    if (!report.added && !report.removed)
      throw Error("Expected native shape change in " + p.name);
    patches.set(p.id, patch);
    const surfaceBefore = surfaceRectangles(original),
      surfaceAfter = surfaceRectangles(patch);
    if (p.id === 739 && surfaceAfter > 20)
      throw Error("Cloud exceeds its scenery geometry budget");
    parts.push({ ...record, ...report, surfaceBefore, surfaceAfter });
    records.push({
      ...record,
      action: "replace",
      added: report.added,
      removed: report.removed,
      donor: donor.file,
      group: donor.group,
      license:
        p.id === 739
          ? "Original project-authored cloud on a retained native prefab"
          : "CC0-1.0 donor fitted to retained native assembly",
      originalSha256: digest(original),
      outputSha256: digest(patch),
    });
  }
  const replacements = new Map([[campaign, patchGameVoxels(source, patches)]]);
  const stock = stockResources(files, replacements, parts);
  const levels = prefabs
    .filter((p) => p.type === 3 && p.grid)
    .map((p, index) => ({
      number: index + 1,
      name: p.name,
      changedVehicleIds: [...new Set(p.grid.ids)].filter(
        (id) => patches.has(id) && id !== 739,
      ),
    }));
  const auxiliary = [...files.keys()]
    .filter(
      (name) =>
        !name.startsWith("/assets/blocks/") &&
        !name.startsWith("/assets/sounds/") &&
        name !== campaign,
    )
    .map((file) => ({
      file,
      action: "retain",
      license: retained,
      reason:
        file === "/assets/atlas.png"
          ? "All UI atlas regions retained together with their original UV layout"
          : file.startsWith("/assets/views/")
            ? "Native menu, interface, or licensed font resource"
            : "Native save data, game identity, or menu content",
    }));
  return {
    replacements,
    coverage: { prefabs: records, levels, stock, auxiliary },
    physicsReport: {
      parts,
      limits:
        "Static collider and glued-component bounds and complete exterior attachment masks. Mass, inertia, dynamic contacts and script execution require runtime checks.",
    },
  };
}
