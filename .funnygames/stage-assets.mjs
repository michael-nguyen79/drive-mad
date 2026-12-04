import { repackData, unpackData } from "./native-content.mjs";
import {
  audioReplacements,
  audioWebAssets,
  adaptAudioHtml,
} from "./reskin-audio.mjs";

/** Combine independently reviewed art and audio before emitting loader offsets. */
export function stageGameAssets(source, originalData, art) {
  if (!(art?.replacements instanceof Map))
    throw new Error("Reviewed art replacements are required");
  const replacements = new Map(art.replacements);
  for (const [name, bytes] of audioReplacements()) {
    if (replacements.has(name))
      throw new Error(`Duplicate art/audio replacement ownership: ${name}`);
    replacements.set(name, bytes);
  }
  const packed = repackData(source, originalData, replacements);
  const html = adaptAudioHtml(packed.html);
  return {
    ...packed,
    html,
    files: unpackData(html, packed.data),
    webAssets: audioWebAssets(),
    coverage: art.coverage,
    physicsReport: art.physicsReport,
  };
}
