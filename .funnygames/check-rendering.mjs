import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";

if (process.env.AWS_SECRET_ACCESS_KEY || process.env.CLOUDFLARE_API_TOKEN)
  throw new Error("Browser checks must run without production credentials");
const repo = fileURLToPath(new URL("../", import.meta.url));
const platform = path.resolve(
  process.env.FG_PLATFORM_DIR || path.join(repo, ".platform"),
);
const { chromium } = createRequire(path.join(platform, "package.json"))(
  "playwright",
);
const { readBundle } = await import(
  pathToFileURL(path.join(platform, "tools/release.mjs"))
);
const { chromiumLaunchOptions } = await import(
  pathToFileURL(path.join(platform, "tools/game-checks.mjs"))
);
const { checkDriveMad } = await import(
  pathToFileURL(path.join(platform, "tools/game-checks-drive.mjs"))
);
const { manifest, root } = await readBundle(process.argv[2]);
assert.equal(manifest.id, "drive-mad");
const objects = new Map(
  manifest.files.map((file) => [manifest.basePath + file.path, file]),
);
const errors = [];
const server = createServer(async (req, res) => {
  try {
    const file = objects.get(new URL(req.url, "http://localhost").pathname);
    assert.ok(file, `Missing artifact object: ${req.url}`);
    res.writeHead(200, {
      "content-type": file.contentType,
      "cache-control": file.cacheControl,
    });
    res.end(await readFile(path.join(root, "files", file.path)));
  } catch (error) {
    errors.push(error.message);
    res.writeHead(404);
    res.end("Missing artifact object");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const entrypoint = process.argv.includes("--public")
  ? manifest.entrypoint
  : `http://127.0.0.1:${server.address().port}${manifest.basePath}index.html`;
const expectedOrigin = new URL(entrypoint).origin;
const parent = "https://funnygames.dpdns.org/__drive_rendering_check__";
let browser;

async function openGame() {
  const context = await browser.newContext({
    viewport: { width: 960, height: 540 },
    screen: { width: 960, height: 540 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  context.setDefaultTimeout(45000);
  if (!process.argv.includes("--public"))
    await context.grantPermissions(["local-network-access"], {
      origin: new URL(parent).origin,
    });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url === parent)
      return route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;overflow:hidden}</style><iframe sandbox="allow-scripts allow-same-origin" allow="fullscreen;autoplay;gamepad" src="${entrypoint}"></iframe>`,
      });
    const runtime = new URL(url);
    if (["blob:", "data:"].includes(runtime.protocol)) return route.continue();
    if (
      runtime.origin === expectedOrigin &&
      runtime.pathname.startsWith(manifest.basePath)
    )
      return route.continue();
    errors.push(`Unexpected runtime URL: ${url}`);
    return route.abort();
  });
  context.on("page", (page) => {
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (
        new URL(response.url()).origin === expectedOrigin &&
        response.status() >= 400
      )
        errors.push(`HTTP ${response.status()}: ${response.url()}`);
    });
  });
  const page = await context.newPage();
  await page.goto(parent, { waitUntil: "domcontentloaded" });
  const frame = page.frameLocator("iframe");
  await frame.locator("#canvas").waitFor({ state: "attached" });
  const game = page
    .frames()
    .find((candidate) => candidate.url().startsWith(entrypoint));
  assert.ok(game);
  await game.waitForFunction(
    () =>
      window.Module?.asm &&
      window.postRunDone &&
      Module._get_app_inited() === 1 &&
      window.gameStarted,
  );
  return { context, page, frame, game };
}

async function checkSize(game) {
  assert.equal(
    await game.evaluate(() => get_device_pixel_ratio()),
    1.5,
    "native render DPR must be capped",
  );
  await game.waitForFunction(() => {
    const canvas = Module.canvas;
    return (
      canvas.width === Math.floor(innerWidth * 1.5) &&
      canvas.height === Math.floor(innerHeight * 1.5)
    );
  });
  const state = await game.evaluate(() => ({
    dpr: devicePixelRatio,
    nativeDpr: get_device_pixel_ratio(),
    canvas: [Module.canvas.width, Module.canvas.height],
    attributes: Module.ctx.getContextAttributes(),
    lost: Module.ctx.isContextLost(),
  }));
  assert.equal(state.dpr, 3, "the browser's native DPR must remain unchanged");
  assert.equal(state.nativeDpr, 1.5);
  assert.equal(
    state.attributes.antialias,
    true,
    "Balanced retains antialiasing",
  );
  assert.equal(state.lost, false);
  return state;
}

try {
  browser = await chromium.launch(chromiumLaunchOptions());
  const { context, page, frame, game } = await openGame();
  await checkSize(game);
  console.log("PASS high-DPR initialization and antialiasing");
  const writes = await game.evaluate(() => {
    const canvas = Module.canvas,
      counts = { width: 0, height: 0 };
    for (const name of ["width", "height"]) {
      const descriptor = Object.getOwnPropertyDescriptor(
        HTMLCanvasElement.prototype,
        name,
      );
      Object.defineProperty(canvas, name, {
        configurable: true,
        get: () => descriptor.get.call(canvas),
        set: (value) => {
          counts[name]++;
          descriptor.set.call(canvas, value);
        },
      });
    }
    resizeCanvas(false);
    resizeCanvas(false);
    const restore = JSEvents_resizeCanvasForFullscreen(canvas, {
      scaleMode: 0,
      canvasResolutionScaleMode: 2,
      filteringMode: 0,
      softFullscreen: false,
    });
    restore();
    delete canvas.width;
    delete canvas.height;
    return counts;
  });
  assert.deepEqual(
    writes,
    { width: 0, height: 0 },
    "unchanged backing dimensions must not be reassigned",
  );
  console.log("PASS unchanged-size canvas guard");
  await game.evaluate(() => {
    window.__renderCalls = [];
    const original = Module.ccall;
    Module.ccall = function (...args) {
      if (args[0] === "update_screen_size")
        window.__renderCalls.push({
          args: args[3],
          fullscreen: !!document.fullscreenElement,
        });
      return original.apply(this, args);
    };
    document.addEventListener("keydown", (event) => {
      if (event.key === "F8") Module.canvas.requestFullscreen();
      if (event.key === "F9")
        JSEvents_requestFullscreen(Module.canvas, {
          scaleMode: 0,
          canvasResolutionScaleMode: 2,
          filteringMode: 0,
          softFullscreen: false,
          canvasResizedCallback: 0,
          canvasResizedCallbackUserData: 0,
        });
    });
  });
  for (const viewport of [
    { width: 430, height: 742 },
    { width: 932, height: 430 },
    { width: 960, height: 540 },
  ]) {
    await page.setViewportSize(viewport);
    await checkSize(game);
  }
  for (const key of ["F8", "F9"]) {
    await frame.locator("#canvas").click();
    await game.evaluate(() => {
      window.__renderCalls = [];
    });
    await page.keyboard.press(key);
    await game.waitForFunction(
      () =>
        document.fullscreenElement &&
        window.__renderCalls.some((call) => call.fullscreen),
    );
    await checkSize(game);
    assert.ok(
      (await game.evaluate(() => window.__renderCalls)).every(
        (call) => call.args[2] === 1.5,
      ),
    );
    await game.evaluate(() => {
      window.__renderCalls = [];
      return document.exitFullscreen();
    });
    await game.waitForFunction(
      () =>
        !document.fullscreenElement &&
        window.__renderCalls.some((call) => !call.fullscreen),
    );
    await checkSize(game);
    assert.ok(
      (await game.evaluate(() => window.__renderCalls)).every(
        (call) => call.args[2] === 1.5,
      ),
      "fullscreen exit notifications retain capped DPR",
    );
    console.log(
      `PASS fullscreen enter/exit: ${key === "F8" ? "DOM" : "Emscripten strategy"}`,
    );
  }
  // Verify real menu hit targets and persisted progress after the sizing transitions.
  await checkDriveMad({ page, frame, child: async () => game });
  console.log(
    "PASS post-fullscreen gameplay, menu hit targets and persisted save reload",
  );
  await context.close();

  // A new isolated save store proves touch acceleration, not keyboard emulation.
  const touch = await openGame();
  await checkSize(touch.game);
  const bounds = await touch.frame.locator("#canvas").boundingBox();
  assert.ok(bounds);
  await touch.page.touchscreen.tap(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  const cdp = await touch.context.newCDPSession(touch.page);
  let won = false;
  try {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        {
          x: bounds.x + bounds.width * 0.85,
          y: bounds.y + bounds.height * 0.75,
          id: 1,
        },
      ],
    });
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      const bytes = await touch.game.evaluate(() => {
        try {
          return Array.from(FS.readFile("/sandbox/db"));
        } catch {
          return null;
        }
      });
      if (
        bytes &&
        JSON.parse(inflateSync(Uint8Array.from(bytes)).toString()).gc?.[
          "5F084A0BCE06B710"
        ]?.s?.["0"] === -1
      ) {
        won = true;
        break;
      }
      await touch.page.waitForTimeout(100);
    }
  } finally {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  assert.ok(won, "trusted touch input must complete level 1");
  await touch.context.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS Drive Mad Balanced: DPR3 capped1.5, AA, resize guard, rotation, DOM/native fullscreen, gameplay/save reload and touch win",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
