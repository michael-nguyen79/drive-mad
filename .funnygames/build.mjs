import { execFileSync } from "node:child_process";
import {
  mkdir,
  readFile,
  writeFile,
  rm,
  copyFile,
  access,
  cp,
  readdir,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";
import {
  assets,
  webAssets,
  decodeRuntime,
  adaptHtml,
  releaseContext,
} from "./build-lib.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const sha = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const context = releaseContext(process.env, sha);
const cache =
  process.env.FG_RUNTIME_CACHE_DIR ||
  path.join(os.tmpdir(), "fg-drive-mad-pinned-runtime");
await mkdir(cache, { recursive: true });
const binaries = {};
for (const asset of [...assets, ...webAssets]) {
  const cached = path.join(cache, asset.sha256 + ".js");
  if (
    !(await access(cached).then(
      () => true,
      () => false,
    ))
  )
    execFileSync(
      "curl",
      [
        "--fail",
        "--location",
        "--silent",
        "--show-error",
        "--retry",
        "3",
        "--max-time",
        "120",
        asset.url,
        "--output",
        cached,
      ],
      { stdio: "inherit" },
    );
  const bytes = await readFile(cached);
  if (createHash("sha256").update(bytes).digest("hex") !== asset.sha256)
    throw Error("Asset checksum mismatch: " + asset.name);
  binaries[asset.name] = assets.includes(asset)
    ? decodeRuntime(asset.name, bytes)
    : bytes;
}
const source = await readFile(path.join(root, "index.html"), "utf8");
const font = source.match(
  /filename:\s*"\/assets\/views\/baloo2\.woff",\s*start:\s*(\d+),\s*end:\s*(\d+)/,
);
if (!font) throw Error("Pinned data font metadata missing");
const fontBytes = binaries["index.data"].subarray(
  Number(font[1]),
  Number(font[2]),
);
if (fontBytes.subarray(0, 4).toString() !== "wOFF")
  throw Error("Pinned font is not WOFF");
const out = path.join(root, "dist");
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, "runtime"), { recursive: true });
await mkdir(path.join(out, "licenses"), { recursive: true });
await mkdir(path.join(out, "vendor"), { recursive: true });
await mkdir(path.join(out, "webapp"), { recursive: true });
await writeFile(path.join(out, "index.html"), adaptHtml(source, context));
await writeFile(path.join(out, "runtime/index.wasm"), binaries["index.wasm"]);
await writeFile(path.join(out, "runtime/game.data"), binaries["index.data"]);
await writeFile(path.join(out, "baloo2.woff"), fontBytes);
await writeFile(path.join(out, "webapp/baloo2.woff"), fontBytes);
for (const [name, output] of [
  ["common.css", "view_common.css"],
  ["common.js", "view_common.js"],
]) {
  const entry = source.match(
    new RegExp(
      'filename:\\s*"/assets/views/' +
        name.replace(".", "\\.") +
        '",\\s*start:\\s*(\\d+),\\s*end:\\s*(\\d+)',
    ),
  );
  if (!entry) throw Error("Missing packed menu resource: " + name);
  await writeFile(
    path.join(out, "webapp", output),
    binaries["index.data"].subarray(Number(entry[1]), Number(entry[2])),
  );
}
for (const asset of webAssets)
  await writeFile(path.join(out, "vendor", asset.name), binaries[asset.name]);
await writeFile(
  path.join(out, "cover.svg"),
  '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="16" fill="#cfdaed"/><text x="64" y="60" text-anchor="middle" font-family="sans-serif" font-size="25" font-weight="bold" fill="#253252">Drive</text><text x="64" y="90" text-anchor="middle" font-family="sans-serif" font-size="25" font-weight="bold" fill="#253252">Mad</text></svg>',
);
await copyFile(
  path.join(root, "LICENSE"),
  path.join(out, "licenses/LICENSE.txt"),
);
await copyFile(
  path.join(root, "README.md"),
  path.join(out, "licenses/README.md"),
);
await cp(path.join(root, ".funnygames/licenses"), path.join(out, "licenses"), {
  recursive: true,
});
await writeFile(
  path.join(out, "licenses/RUNTIME-SOURCES.txt"),
  `Drive Mad browser wrapper and runtime\nWrapper source: https://github.com/michael-nguyen79/drive-mad/tree/${sha}\nOriginal in-game author attribution to Martin Magni remains in the HTML.\nBundled runtime assets referenced by this source, frozen by SHA256:\n${assets.map((a) => a.url + "\nSHA256 " + a.sha256).join("\n")}\nEmbedded Baloo2 font extracted without modification from the pinned data pack.\n`,
);
await writeFile(
  path.join(out, "licenses/WEB-ASSET-SOURCES.txt"),
  `Bootstrap 5.2.0, distributed unmodified; original HTML SRI hashes verified before freezing these SHA256 digests:\n${webAssets.map((a) => a.url + "\nSHA256 " + a.sha256).join("\n")}\nBaloo 2 font license source: https://github.com/EkType/Baloo2/blob/master/OFL.txt\nFont extracted unmodified from original pinned game.data.\nNeutral cover.svg supplied by the release adapter because the referenced source cover.jpg is absent.\n`,
);
const notices = (await readdir(path.join(out, "licenses"))).sort();
await writeFile(
  path.join(out, "licenses.html"),
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Drive Mad — notices</title><style>body{max-width:56rem;margin:3rem auto;padding:0 1rem;font:18px/1.5 system-ui}</style><h1>Drive Mad</h1><p>Original repository, runtime provenance and third-party notices.</p><ul>${notices.map((name) => `<li><a href="licenses/${name}">${name}</a></li>`).join("")}</ul><p><a href="index.html">Return to game</a></p></html>`,
);
console.log(
  "Built immutable Drive Mad " +
    context.releaseId +
    " with local pinned WASM/data and stable save database",
);
