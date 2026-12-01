import { test } from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
const lib = new URL("./build-lib.mjs", import.meta.url);
const exists = await access(lib).then(
  () => true,
  () => false,
);
test("release adapter exists", () => assert.ok(exists));
if (exists) {
  const { releaseContext, adaptHtml, decodeRuntime } = await import(lib);
  const sha = "a".repeat(40),
    id = sha + "-123-1",
    base = "/releases/" + id + "/";
  test("rejects partial, mutable, wrong-source and mismatched release identities", () => {
    assert.deepEqual(
      releaseContext({ GAME_RELEASE_ID: id, GAME_BASE_PATH: base }, sha),
      { releaseId: id, basePath: base },
    );
    for (const env of [
      {},
      { GAME_RELEASE_ID: id },
      { GAME_BASE_PATH: base },
      { GAME_RELEASE_ID: "latest", GAME_BASE_PATH: "/releases/latest/" },
      { GAME_RELEASE_ID: id, GAME_BASE_PATH: "/different/" },
      {
        GAME_RELEASE_ID: "b".repeat(40) + "-123-1",
        GAME_BASE_PATH: "/releases/" + "b".repeat(40) + "-123-1/",
      },
    ])
      assert.throws(() => releaseContext(env, sha));
  });
  test("localizes both runtime downloads and keeps a save database across release paths", async () => {
    const html = adaptHtml(
      await readFile(new URL("../index.html", import.meta.url), "utf8"),
      { releaseId: id, basePath: base },
    );
    assert.ok(html.includes('<base href="' + base + '">'));
    assert.doesNotMatch(html, /deckard\.openprocessing\.org/);
    assert.match(html, /runtime\/index\.wasm/);
    assert.match(html, /runtime\/game\.data/);
    assert.match(html, /FS\.mount\(IDBFS, \{\}, "\/sandbox"\)/);
    assert.match(html, /DB_VERSION: 21/);
    assert.match(html, /return "EM_FS_" \+ window\.location\.pathname;/);
    assert.doesNotMatch(html, /src="webapp\/cover\.jpg"/);
  });
  test("rejects modified runtime bytes before extracting the public binary", () => {
    assert.throws(
      () => decodeRuntime("index.wasm", Buffer.from("tampered")),
      /checksum/,
    );
  });
  test("localizes the real level menu dependencies inside each release", async () => {
    const { adaptWebViewHtml } = await import(lib);
    assert.equal(typeof adaptWebViewHtml, "function");
    const source =
      '<head><link href="https://cdn.jsdelivr.net/npm/bootstrap@5.2.0/dist/css/bootstrap.min.css"><script src="https://cdn.jsdelivr.net/npm/bootstrap@5.2.0/dist/js/bootstrap.bundle.min.js"></script><style>a{src:url("/webapp/baloo2.woff")}b{src:url("webapp/baloo2.woff")}</style></head>';
    const result = adaptWebViewHtml(source, base);
    assert.match(result, new RegExp('<base href="' + base + '">'));
    assert.doesNotMatch(result, /https?:|\/webapp\//);
    assert.match(result, /href="vendor\/bootstrap.min.css"/);
    assert.match(result, /src="vendor\/bootstrap.bundle.min.js"/);
    assert.equal((result.match(/url\("baloo2.woff"\)/g) || []).length, 2);
  });
}
