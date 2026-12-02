import { deflateSync, inflateSync } from "node:zlib";

const numericLiteral = String.raw`(?:0|[1-9]\d*)(?:[Ee][+-]?\d+)?`;

// Parse the static metadata literally. The loader HTML is never executed during a build.
function parsePack(html) {
  const openings = [...html.matchAll(/\bloadPackage\s*\(\s*\{\s*files\s*:\s*\[/g)];
  if (openings.length !== 1) throw new Error("Expected one resource file table");

  const filePattern = new RegExp(
    String.raw`\s*\{\s*filename\s*:\s*"([^"\r\n]*)"\s*,\s*start\s*:\s*(${numericLiteral})\s*,\s*end\s*:\s*(${numericLiteral})(?:\s*,\s*audio\s*:\s*(1))?\s*,?\s*\}`,
    "dy",
  );
  const footerPattern = new RegExp(
    String.raw`\s*\]\s*,\s*remote_package_size\s*:\s*(${numericLiteral})\s*,?\s*\}\s*\)`,
    "dy",
  );
  const comma = /\s*,/y;
  const files = [];
  const names = new Set();
  let position = openings[0].index + openings[0][0].length;
  let previousEnd = 0;
  while (true) {
    filePattern.lastIndex = position;
    const match = filePattern.exec(html);
    if (!match) break;

    const [, filename, startText, endText, audio] = match;
    if (
      !/^\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+$/.test(filename) ||
      filename.split("/").some((part) => part === "." || part === "..") ||
      names.has(filename)
    ) {
      throw new Error(`Invalid or duplicate resource filename: ${filename}`);
    }
    const start = Number(startText);
    const end = Number(endText);
    if (start !== previousEnd || !Number.isSafeInteger(end) || end < start) {
      throw new Error(`Invalid resource range for ${filename}: ${startText}–${endText}`);
    }
    const entry = { filename, start, end };
    if (audio) entry.audio = 1;
    files.push({ entry, startSpan: match.indices[2], endSpan: match.indices[3] });
    names.add(filename);
    previousEnd = end;

    position = filePattern.lastIndex;
    comma.lastIndex = position;
    if (!comma.test(html)) break;
    position = comma.lastIndex;
  }

  footerPattern.lastIndex = position;
  const footer = footerPattern.exec(html);
  if (!footer || !files.length) throw new Error("Invalid resource file table");
  if (Number(footer[1]) !== previousEnd) {
    throw new Error("Declared resource package size does not match its file ranges");
  }
  return { files, names, size: previousEnd, sizeSpan: footer.indices[1] };
}

function asBuffer(bytes, label) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`${label} must be a Uint8Array`);
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function readPackData(data, size) {
  const buffer = asBuffer(data, "Resource package data");
  if (buffer.length !== size) throw new Error(`Resource package data length differs from declared size ${size}`);
  return buffer;
}

export function readPackIndex(html) {
  return parsePack(html).files.map(({ entry }) => entry);
}

export function unpackData(html, data) {
  const { files, size } = parsePack(html);
  const buffer = readPackData(data, size);
  return new Map(files.map(({ entry: { filename, start, end } }) => [filename, buffer.subarray(start, end)]));
}

export function repackData(html, data, replacements) {
  const { files, names, size, sizeSpan } = parsePack(html);
  const buffer = readPackData(data, size);
  for (const filename of replacements.keys()) {
    if (!names.has(filename)) throw new Error(`Unknown resource file: ${filename}`);
  }

  const chunks = [];
  const htmlParts = [];
  let sizeOut = 0;
  let htmlPosition = 0;
  function replaceNumber([start, end], oldValue, newValue) {
    if (oldValue === newValue) return;
    htmlParts.push(html.slice(htmlPosition, start), String(newValue));
    htmlPosition = end;
  }

  const index = files.map(({ entry, startSpan, endSpan }) => {
    const { filename, start, end } = entry;
    const bytes = replacements.has(filename)
      ? asBuffer(replacements.get(filename), `Replacement for ${filename}`)
      : buffer.subarray(start, end);
    const newStart = sizeOut;
    sizeOut += bytes.length;
    chunks.push(bytes);
    replaceNumber(startSpan, start, newStart);
    replaceNumber(endSpan, end, sizeOut);
    return { ...entry, start: newStart, end: sizeOut };
  });
  replaceNumber(sizeSpan, size, sizeOut);
  htmlParts.push(html.slice(htmlPosition));
  return { html: htmlParts.join(""), data: Buffer.concat(chunks, sizeOut), index };
}

const voxelSize = 8 * 8 * 8 * 6;
const maxGameSize = 64 * 1024 * 1024;
const settingSizes = [0, 1, 2, 4, 4, 12];
const defaultCollider = 1; // Box

class GameReader {
  constructor(raw) {
    this.raw = raw;
    this.position = 0;
  }

  require(length, label) {
    if (length > this.raw.length - this.position) {
      throw new Error(`Truncated game ${label} at byte ${this.position}`);
    }
  }

  consume(length, label) {
    this.require(length, label);
    const start = this.position;
    this.position += length;
    return start;
  }

  span(length, label) {
    const start = this.consume(length, label);
    return { start, end: this.position };
  }

  u8() {
    return this.raw[this.consume(1, "field")];
  }

  u16() {
    return this.raw.readUInt16LE(this.consume(2, "field"));
  }

  u32() {
    return this.raw.readUInt32LE(this.consume(4, "field"));
  }

  vec3() {
    return [this.u16(), this.u16(), this.u16()];
  }

  string() {
    const { start, end } = this.span(this.u8(), "string");
    return this.raw.toString("latin1", start, end);
  }
}

function readGrid(reader) {
  const start = reader.position;
  const dimensions = reader.vec3();
  const [width, height, depth] = dimensions;
  const count = width * height * depth;
  const idsSpan = reader.span(count * 2, "grid IDs");
  const ids = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    ids[i] = reader.raw.readUInt16LE(idsSpan.start + 2 * i);
  }
  return { dimensions, ids, idsSpan, span: { start, end: reader.position } };
}

function readSetting(reader) {
  const start = reader.position;
  const index = reader.u8();
  const type = reader.u8();
  const position = reader.vec3();
  const valueStart = reader.position;
  // Numeric types have fixed lengths. String values and terminal names carry a length byte.
  const length = settingSizes[type] || reader.u8();
  reader.consume(length, "setting value");
  const end = reader.position;
  return { index, type, position, span: { start, end }, valueSpan: { start: valueStart, end } };
}

function readConnection(reader) {
  const start = reader.position;
  const from = reader.vec3();
  const to = reader.vec3();
  const fromVoxel = reader.vec3();
  const toVoxel = reader.vec3();
  return { from, to, fromVoxel, toVoxel, span: { start, end: reader.position } };
}

function readRecordList(reader, label, minimumRecordSize, readRecord) {
  const start = reader.position;
  const count = reader.u16();
  reader.require(count * minimumRecordSize, label);
  const items = Array.from({ length: count }, () => readRecord(reader));
  return { items, span: { start, end: reader.position } };
}

function readPrefab(reader, id) {
  const start = reader.position;
  const structureFlags = reader.u8();
  const metadataFlags = reader.u8();
  const type = metadataFlags & 16 ? reader.u8() : 0;
  const name = metadataFlags & 8 ? reader.string() : "New Block";
  const data1 = metadataFlags & 4 ? reader.u8() : null;
  const data2 = metadataFlags & 2 ? reader.u32() : null;
  const backgroundColor = metadataFlags & 1 ? reader.u8() : null;
  const colliderByte = structureFlags & 32 ? reader.u8() : null;
  const groupId = structureFlags & 16 ? reader.u16() : null;
  const groupPosition = groupId === null ? null : [reader.u8(), reader.u8(), reader.u8()];
  const voxelSpan = structureFlags & 8 ? reader.span(voxelSize, "voxel data") : null;
  const grid = structureFlags & 4 ? readGrid(reader) : null;
  const settings = structureFlags & 2 ? readRecordList(reader, "settings", 9, readSetting) : null;
  const connections = structureFlags & 1 ? readRecordList(reader, "connections", 24, readConnection) : null;
  return {
    id, name, type, data1, data2, backgroundColor, colliderByte,
    collider: colliderByte ?? defaultCollider,
    groupId, groupPosition,
    header: [structureFlags, metadataFlags],
    span: { start, end: reader.position },
    voxelSpan, grid,
    settings: settings?.items ?? [], settingsSpan: settings?.span ?? null,
    connections: connections?.items ?? [], connectionsSpan: connections?.span ?? null,
  };
}

// Versions 27–30 share this layout, cross-checked against Fancade_Loader_Lib at
// 28e0ab01099a49c68a6070f9621c2666c9defebb and the source campaign/stock pack.
// All spans are half-open byte ranges into raw. Grid IDs and group IDs are stored IDs.
export function decodeGame(compressed) {
  const input = asBuffer(compressed, "Compressed game data");
  let inflated;
  try {
    inflated = inflateSync(input, { info: true, maxOutputLength: maxGameSize });
  } catch (cause) {
    throw new Error("Invalid compressed game data", { cause });
  }
  if (inflated.engine.bytesWritten !== input.length) {
    throw new Error("Trailing bytes after compressed game stream");
  }
  const raw = inflated.buffer;
  const reader = new GameReader(raw);
  const version = reader.u16();
  if (version < 27 || version > 30) throw new Error(`Unsupported game version ${version}`);
  const title = reader.string();
  const author = reader.string();
  const description = reader.string();
  const idOffset = reader.u16();
  const count = reader.u16();
  if (idOffset + count > 65536) throw new Error("Game prefab IDs exceed the 16-bit range");
  reader.require(count * 2, "prefabs");
  const prefabs = Array.from({ length: count }, (_, i) => readPrefab(reader, idOffset + i));
  if (reader.position !== raw.length) throw new Error(`Trailing game data at byte ${reader.position}`);
  return { raw, version, title, author, description, idOffset, prefabs };
}

export function patchGameVoxels(compressed, replacements) {
  const { raw, idOffset, prefabs } = decodeGame(compressed);
  let changed = false;
  for (const [id, replacement] of replacements) {
    const prefab = Number.isInteger(id) ? prefabs[id - idOffset] : undefined;
    if (!prefab) throw new Error(`Unknown game prefab ID: ${id}`);
    if (!prefab.voxelSpan) throw new Error(`Game prefab ${id} has no voxel data`);
    const bytes = asBuffer(replacement, `Voxel replacement for ${id}`);
    if (bytes.length !== voxelSize) throw new Error(`Game prefab ${id} requires ${voxelSize} voxel bytes`);
    const { start, end } = prefab.voxelSpan;
    if (!raw.subarray(start, end).equals(bytes)) {
      bytes.copy(raw, start);
      changed = true;
    }
  }
  return changed ? deflateSync(raw, { level: 9 }) : Buffer.from(compressed);
}
