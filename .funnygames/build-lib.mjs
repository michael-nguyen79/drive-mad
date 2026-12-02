import { createHash } from "node:crypto";
import { adaptRendering } from "./rendering.mjs";
export const assets = [
  {
    name: "index.wasm",
    url: "https://deckard.openprocessing.org/user485717/visual2458132/hf42bec4b58ab09712c0f3bedb92cada1/index.wasm.js",
    sha256: "79da5a0e571749b22ee7bab5afca1573b9deb171d824120e2f4346056be6dd30",
  },
  {
    name: "index.data",
    url: "https://deckard.openprocessing.org/user485717/visual2458132/hf42bec4b58ab09712c0f3bedb92cada1/index.data.js",
    sha256: "5f502faf1bbd82dde95bf46c96f8b57f7f3a09a68b9e8a30cd7af7acb9efa021",
  },
];
export const webAssets = [
  {
    name: "bootstrap.min.css",
    url: "https://cdn.jsdelivr.net/npm/bootstrap@5.2.0/dist/css/bootstrap.min.css",
    sha256: "ed959b654022f7bae48ab9380dc129e065833e45a944c70d684c971ac3578cb8",
  },
  {
    name: "bootstrap.bundle.min.js",
    url: "https://cdn.jsdelivr.net/npm/bootstrap@5.2.0/dist/js/bootstrap.bundle.min.js",
    sha256: "c0c09020adb6f602b16d48374166b9e38ca92383a81650b6a9097c43cc43f31f",
  },
];
export function adaptWebViewHtml(html, basePath) {
  return html
    .replace("<head>", `<head><base href="${basePath}">`)
    .replaceAll(
      "https://cdn.jsdelivr.net/npm/bootstrap@5.2.0/dist/css/bootstrap.min.css",
      "vendor/bootstrap.min.css",
    )
    .replaceAll(
      "https://cdn.jsdelivr.net/npm/bootstrap@5.2.0/dist/js/bootstrap.bundle.min.js",
      "vendor/bootstrap.bundle.min.js",
    )
    .replaceAll("/webapp/baloo2.woff", "baloo2.woff")
    .replaceAll("webapp/baloo2.woff", "baloo2.woff");
}
export function releaseContext(env, sha) {
  const releaseId = env.GAME_RELEASE_ID,
    basePath = env.GAME_BASE_PATH;
  if (
    !/^[a-f0-9]{40}-[1-9][0-9]*-[1-9][0-9]*$/.test(releaseId ?? "") ||
    basePath !== `/releases/${releaseId}/` ||
    !releaseId.startsWith(sha + "-")
  )
    throw Error(
      "GAME_RELEASE_ID and GAME_BASE_PATH must match the checked-out SHA and immutable /releases/id/",
    );
  return { releaseId, basePath };
}
export function decodeRuntime(name, bytes) {
  const asset = assets.find((a) => a.name === name);
  if (
    !asset ||
    createHash("sha256").update(bytes).digest("hex") !== asset.sha256
  )
    throw Error("Runtime checksum mismatch: " + name);
  const encoded = bytes
    .toString("utf8")
    .match(/data:application\/[a-z-]+;base64,([A-Za-z0-9+/=]+)/);
  if (!encoded) throw Error("Unexpected pinned runtime wrapper: " + name);
  const raw = Buffer.from(encoded[1], "base64");
  if (
    name === "index.wasm" &&
    !raw.subarray(0, 4).equals(Buffer.from([0, 97, 115, 109]))
  )
    throw Error("Invalid WebAssembly binary");
  return raw;
}
export function adaptHtml(source, { releaseId, basePath }) {
  let html = adaptRendering(source).replace(
    "<head>",
    `<head>\n<base href="${basePath}">\n<meta name="funnygames-release" content="${releaseId}">`,
  );
  for (const [i, asset] of assets.entries()) {
    const tag = `<script src="${asset.url}"></script>`;
    if (!html.includes(tag))
      throw Error("Expected runtime script missing: " + asset.name);
    html = html.replace(
      tag,
      i === 0
        ? '<script>window["index.wasm"]="runtime/index.wasm";window["index.data"]="runtime/game.data";</script>'
        : "",
    );
  }
  const write = "webViewIframe.contentWindow.document.write(html);";
  if (!html.includes(write))
    throw Error("Expected embedded menu writer missing");
  return (
    html
      // This source snapshot contains no optional per-level hint GIFs. The native
      // engine treats no hint_file_exists callback as unavailable, as before.
      .replace(
        /function checkHintFileExist\(src, li\) \{[\s\S]*?\n          \}/,
        "function checkHintFileExist(src, li) { /* Optional hint GIFs are absent in this static source snapshot. */ }",
      )
      .replace('src="webapp/cover.jpg"', 'src="cover.svg"')
      .replace(
        write,
        `html = (${adaptWebViewHtml.toString()})(html, ${JSON.stringify(basePath)});\n${write}`,
      )
  );
}
