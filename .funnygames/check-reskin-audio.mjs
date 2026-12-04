import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

if (process.env.AWS_SECRET_ACCESS_KEY || process.env.CLOUDFLARE_API_TOKEN)
  throw new Error("Browser checks must run without production credentials");

const [bundle, engine] = process.argv.slice(2);
assert.ok(
  bundle && (!engine || engine === "--webkit"),
  "Usage: check-reskin-audio.mjs PACKAGED_RELEASE [--webkit]",
);
const repo = fileURLToPath(new URL("../", import.meta.url));
const platform = path.resolve(
  process.env.FG_PLATFORM_DIR || path.join(repo, ".platform"),
);
const { chromium, webkit } = createRequire(path.join(platform, "package.json"))(
  "playwright",
);
const { readBundle } = await import(
  pathToFileURL(path.join(platform, "tools/release.mjs"))
);
const { chromiumLaunchOptions } = await import(
  pathToFileURL(path.join(platform, "tools/game-checks.mjs"))
);
const { manifest, root } = await readBundle(bundle);
assert.equal(manifest.id, "drive-mad");

const musicPath = manifest.basePath + "audio/level-1.mp3";
const objects = new Map(
  manifest.files.map((file) => [manifest.basePath + file.path, file]),
);
assert.equal(objects.get(musicPath)?.contentType, "audio/mpeg");

const htmlPath = manifest.basePath + "index.html";
const errors = [];
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(`<!doctype html>
<html lang="en">
<title>Drive Mad audio verification</title>
<link rel="icon" href="data:,">
<style>
  html, body, iframe { margin: 0; width: 100%; height: 100%; border: 0; overflow: hidden; }
  iframe { display: block; }
  #after-game { position: fixed; left: 0; bottom: 0; }
</style>
<iframe title="Drive Mad" sandbox="allow-scripts allow-same-origin" allow="fullscreen; autoplay; gamepad" src="${htmlPath}"></iframe>
<button id="after-game">After game</button>
</html>`);
      return;
    }
    const file = objects.get(pathname);
    assert.ok(file, `Missing artifact object: ${req.url}`);
    const bytes = await readFile(path.join(root, "files", file.path));
    const headers = {
      "content-type": file.contentType,
      "cache-control": file.cacheControl,
      "content-length": bytes.length,
    };
    if (pathname === musicPath) {
      headers["accept-ranges"] = "bytes";
      const match = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
        if (start > end) {
          res.writeHead(416, { "content-range": `bytes */${bytes.length}` });
          res.end();
          return;
        }
        headers["content-range"] = `bytes ${start}-${end}/${bytes.length}`;
        headers["content-length"] = end - start + 1;
        res.writeHead(206, headers);
        res.end(bytes.subarray(start, end + 1));
        return;
      }
    }
    res.writeHead(200, headers);
    res.end(bytes);
  } catch (error) {
    errors.push(error.message);
    if (!res.headersSent) res.writeHead(404);
    res.end("Missing artifact object");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;

try {
  browser = engine === "--webkit"
    ? await webkit.launch()
    : await chromium.launch(chromiumLaunchOptions());
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
  });
  context.setDefaultTimeout(45_000);
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:" || url.origin === origin)
      return route.continue();
    errors.push(`Unexpected runtime URL: ${url.href}`);
    return route.abort();
  });

  const page = await context.newPage();
  let audioRequests = 0;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    if (request.url() === origin + musicPath) audioRequests++;
  });

  await page.goto(origin, { waitUntil: "load" });
  const game = page.frames().find((frame) => frame.url() === origin + htmlPath);
  assert.ok(game, "The packaged game iframe must load");
  const canvas = game.locator("#canvas");
  const music = game.locator("#funnygames-music");
  const toggle = game.locator("#funnygames-music-toggle");
  const ready = () => game.waitForFunction(() =>
    window.Module?.asm && window.postRunDone &&
    Module._get_app_inited() === 1 && window.gameStarted,
  );
  const renderedFrames = async (count) => {
    const previous = await game.evaluate(() => Browser.mainLoop.currentFrameNumber);
    await game.waitForFunction(
      (target) => Browser.mainLoop.currentFrameNumber >= target,
      previous + count,
    );
  };
  const focusedId = () => game.evaluate(() => document.activeElement.id);
  const pressed = () => toggle.getAttribute("aria-pressed");
  const playCount = () => game.evaluate(() => window.audioCheck.playCount);

  await ready();
  await renderedFrames(20);
  await music.evaluate((player) => {
    const play = player.play;
    window.audioCheck = { player, playCount: 0, renderCalls: [] };
    player.play = function () {
      window.audioCheck.playCount++;
      return play.call(this);
    };
  });
  await game.evaluate(() => document.dispatchEvent(new PointerEvent("pointerup")));
  assert.equal(audioRequests, 0, "No music loads before a trusted gesture");
  assert.equal(await music.evaluate((player) => player.paused), true);
  await canvas.click();
  await game.waitForFunction(() => !pokiStopped && window.audioCheck.player.currentTime > 0.15);
  assert.equal(await playCount(), 1);
  assert.equal(await music.count(), 1);
  assert.equal(await music.evaluate((player) => player.currentSrc), origin + musicPath);
  console.log("PASS trusted gesture and a single packaged music player");

  await canvas.focus();
  await page.keyboard.press("Tab");
  assert.equal(await focusedId(), "funnygames-music-toggle");
  await page.keyboard.press("Enter");
  assert.equal(await pressed(), "false");
  assert.equal(await music.evaluate((player) => player.muted && player.paused), true);
  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  assert.equal(await pressed(), "true", "Holding Space toggles music once");
  assert.equal(await focusedId(), "funnygames-music-toggle");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await focusedId(), "canvas");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.notEqual(await focusedId(), "funnygames-music-toggle", "Forward Tab leaves the control");

  await canvas.focus();
  await page.keyboard.down("ArrowRight");
  assert.equal(await game.evaluate(() => GLFW.active.domKeys[39]), 1);
  await page.keyboard.up("ArrowRight");
  assert.equal(await game.evaluate(() => GLFW.active.domKeys[39]), 0);
  await page.keyboard.down("Space");
  assert.equal(await game.evaluate(() => GLFW.active.domKeys[32]), 1);
  await page.keyboard.press("Tab");
  await page.keyboard.up("Space");
  assert.equal(await game.evaluate(() => GLFW.active.domKeys[32]), 0);
  assert.equal(await pressed(), "true");
  await page.keyboard.press("Shift+Tab");
  console.log("PASS keyboard focus, activation and native control input");

  await game.evaluate(() => {
    const ccall = Module.ccall;
    Module.ccall = function (...args) {
      if (args[0] === "update_screen_size") {
        window.audioCheck.renderCalls.push({
          fullscreen: Boolean(document.fullscreenElement),
          dpr: args[3][2],
        });
      }
      return ccall.apply(this, args);
    };
    document.addEventListener("keydown", (event) => {
      if (event.key === "F8") Module.canvas.requestFullscreen();
      if (event.key === "F9") {
        JSEvents_requestFullscreen(Module.canvas, {
          scaleMode: 0,
          canvasResolutionScaleMode: 2,
          filteringMode: 0,
          softFullscreen: false,
          canvasResizedCallback: 0,
          canvasResizedCallbackUserData: 0,
        });
      }
    });
  });
  const hitToggle = () => toggle.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.id;
  });
  const correctBackingSize = () => {
    const canvas = Module.canvas;
    return canvas.width === Math.floor(innerWidth * 1.5) &&
      canvas.height === Math.floor(innerHeight * 1.5);
  };
  const renderedWithCappedDpr = () => game.evaluate(() =>
    window.audioCheck.renderCalls.every((call) => call.dpr === 1.5),
  );
  assert.equal(await hitToggle(), "funnygames-music-toggle");
  for (const [key, mode] of [["F8", "DOM fullscreen"], ["F9", "Emscripten fullscreen"]]) {
    await canvas.focus();
    await page.keyboard.press(key);
    await game.waitForFunction(() =>
      document.fullscreenElement === document.getElementById("canvas_border") &&
      window.audioCheck.renderCalls.some((call) => call.fullscreen),
    );
    await game.waitForFunction(correctBackingSize);
    assert.equal(await renderedWithCappedDpr(), true);
    assert.equal(await hitToggle(), "funnygames-music-toggle", mode + " hit target");

    await toggle.click();
    assert.equal(await pressed(), "false");
    assert.equal(await music.evaluate((player) => player.muted && player.paused), true);
    await canvas.focus();
    await page.keyboard.press("Tab");
    assert.equal(await focusedId(), "funnygames-music-toggle");
    await page.keyboard.press("Space");
    assert.equal(await pressed(), "true");
    await game.waitForFunction(() => !window.audioCheck.player.paused);
    await page.keyboard.press("Shift+Tab");
    assert.equal(await focusedId(), "canvas");

    await game.evaluate(() => document.exitFullscreen());
    await game.waitForFunction(() =>
      !document.fullscreenElement && window.audioCheck.renderCalls.some((call) => !call.fullscreen),
    );
    await game.waitForFunction(correctBackingSize);
    assert.equal(await renderedWithCappedDpr(), true);
    assert.equal(await hitToggle(), "funnygames-music-toggle");
    await game.evaluate(() => { window.audioCheck.renderCalls.length = 0; });
    console.log(`PASS ${mode} hit target, mouse mute, keyboard unmute and capped DPR`);
  }

  const startsBeforeMenu = await playCount();
  await canvas.click({ position: { x: 60, y: 60 } });
  await game.waitForFunction(() => pokiStopped && window.audioCheck.player.paused);
  await renderedFrames(45);
  await canvas.click({ position: { x: 322, y: 640 } });
  const menu = game.frameLocator("#webview_content iframe.webview");
  await menu.locator("#gradient_0").waitFor();
  assert.equal(await music.evaluate((player) => player.paused), true);
  await menu.locator("#gradient_0").click();
  await game.locator("#webview_content").waitFor({ state: "hidden" });
  await game.waitForFunction(() => !pokiStopped && !window.audioCheck.player.paused);
  assert.equal(await playCount(), startsBeforeMenu + 1);
  console.log("PASS native pause, menu and one resume");

  // Drive the visibility event deterministically in headless browsers.
  await game.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.equal(await music.evaluate((player) => player.paused), true);
  await game.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await game.waitForFunction(() => !window.audioCheck.player.paused);
  await music.evaluate((player) => { player.currentTime = player.duration - 0.3; });
  await game.waitForFunction(() => {
    const { paused, seeking, currentTime } = window.audioCheck.player;
    return !paused && !seeking && currentTime > 0.01 && currentTime < 0.6;
  });
  await toggle.click();
  assert.equal(await pressed(), "false");
  await game.goto(game.url(), { waitUntil: "load" });
  await ready();
  assert.equal(await pressed(), "false");
  assert.equal(await music.evaluate((player) => player.muted && player.paused), true);
  console.log("PASS visibility, loop rollover and mute persistence after reload");
  assert.deepEqual(errors, []);
  console.log(`PASS ${manifest.releaseId} in ${browser.browserType().name()}`);
} finally {
  try {
    await browser?.close();
  } finally {
    server.close();
  }
}
