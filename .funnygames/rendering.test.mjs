import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { adaptHtml } from "./build-lib.mjs";

const source = await readFile(
  new URL("../index.html", import.meta.url),
  "utf8",
);
const releaseId = "a".repeat(40) + "-123-1";
const identity = { releaseId, basePath: `/releases/${releaseId}/` };

// Execute the staged functions, rather than a second copy of the render policy.
function fixture({ dpr = 3, width = 430, height = 742 } = {}) {
  const html = adaptHtml(source, identity);
  const writes = { width: 0, height: 0 },
    sizes = { width: 300, height: 150 };
  const canvas = { style: {} };
  for (const name of ["width", "height"])
    Object.defineProperty(canvas, name, {
      get: () => sizes[name],
      set: (value) => {
        writes[name]++;
        sizes[name] = Math.trunc(value);
      },
    });
  const nodes = Object.fromEntries(
    ["canvas_border", "gradient", "webview_content"].map((id) => [
      id,
      { style: {} },
    ]),
  );
  const notifications = [],
    timers = [];
  const context = vm.createContext({
    window: { devicePixelRatio: dpr, innerWidth: width, innerHeight: height },
    devicePixelRatio: dpr,
    innerWidth: width,
    innerHeight: height,
    screen: { width: 932, height: 430 },
    document: {
      body: { style: {} },
      documentElement: { style: {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      getElementById: (id) => (id === "canvas" ? canvas : nodes[id]),
    },
    gameStarted: true,
    requestedCanvas: true,
    updatedScreenSize: false,
    Module: {
      ccall: (name, _result, _types, args) =>
        notifications.push({ name, args: Array.from(args) }),
    },
    setTimeout: (fn) => timers.push(fn),
    currentFullscreenStrategy: {},
    getBoundingClientRect: () => ({ width: 430, height: 742 }),
    getCanvasElementSize: (target) => [target.width, target.height],
  });
  const helper =
    html.match(/function getRenderPixelRatio\(\) \{[\s\S]*?\n\s*\}/)?.[0] || "";
  const resize = html.match(
    /function resizeCanvas\(informC\) \{[\s\S]*?(?=\n\s*function stopContextMenu)/,
  )?.[0];
  const lookup = html.match(
    /function get_device_pixel_ratio\(\) \{[\s\S]*?\n\s*\}/,
  )?.[0];
  const fullscreen = html.match(
    /document\.onfullscreenchange = function \(\) \{[\s\S]*?(?=\n\s*window.addEventListener)/,
  )?.[0];
  const strategy = html.match(
    /function JSEvents_resizeCanvasForFullscreen\(target, strategy\) \{[\s\S]*?(?=\n\s*function JSEvents_requestFullscreen)/,
  )?.[0];
  const setter = html.match(
    /function setCanvasElementSize\(target, width, height\) \{[\s\S]*?(?=\n\s*function registerRestoreOldStyle)/,
  )?.[0];
  const restore = html.match(
    /function registerRestoreOldStyle\(canvas\) \{[\s\S]*?(?=\n\s*function getBoundingClientRect)/,
  )?.[0];
  assert.ok(
    resize && lookup && fullscreen && strategy,
    "staged runtime entry points exist",
  );
  vm.runInContext(
    [helper, resize, lookup, fullscreen, setter, restore, strategy].join("\n"),
    context,
  );
  return { context, canvas, writes, notifications, timers };
}

test("high-DPR render and native resize agree on capped dimensions and DPR", () => {
  const f = fixture();
  f.context.resizeCanvas(true);
  assert.deepEqual([f.canvas.width, f.canvas.height], [645, 1113]);
  assert.equal(f.context.get_device_pixel_ratio(), 1.5);
  assert.deepEqual(f.notifications, [
    { name: "update_screen_size", args: [645, 1113, 1.5] },
  ]);
  assert.deepEqual(
    [f.canvas.style.width, f.canvas.style.height],
    ["430px", "742px"],
  );
});

test("native DPR below the cap is retained and fractional dimensions settle", () => {
  for (const [dpr, expected] of [
    [1, [853, 393]],
    [1.25, [1066, 491]],
    [0.75, [639, 294]],
  ]) {
    const f = fixture({ dpr, width: 853, height: 393 });
    f.context.resizeCanvas(true);
    f.context.resizeCanvas(true);
    assert.deepEqual([f.canvas.width, f.canvas.height], expected);
    assert.equal(f.context.get_device_pixel_ratio(), dpr);
    assert.deepEqual(
      f.writes,
      { width: 1, height: 1 },
      "same integer size is not reassigned",
    );
    assert.equal(
      f.notifications.length,
      2,
      "explicit native synchronization is retained",
    );
  }
});

test("resize guards each dimension independently without suppressing initialization", () => {
  const f = fixture({ dpr: 1, width: 300, height: 150 });
  f.context.resizeCanvas(true);
  assert.deepEqual(f.writes, { width: 0, height: 0 });
  assert.deepEqual(f.notifications[0].args, [300, 150, 1]);
  assert.equal(f.context.updatedScreenSize, true);
  f.context.window.innerHeight = 200;
  f.context.resizeCanvas(true);
  assert.deepEqual(f.writes, { width: 0, height: 1 });
});

test("pre-init resize sizes the playfield without calling uninitialized native code", () => {
  const f = fixture();
  f.context.gameStarted = false;
  f.context.resizeCanvas(true);
  assert.deepEqual([f.canvas.width, f.canvas.height], [645, 1113]);
  assert.deepEqual(f.notifications, []);
  f.context.gameStarted = true;
  f.context.resizeCanvas(true);
  assert.deepEqual(f.notifications[0].args, [645, 1113, 1.5]);
});

test("rotation and DPR changes update backing size and native coordinates together", () => {
  const f = fixture();
  f.context.resizeCanvas(true);
  f.context.window.innerWidth = 932;
  f.context.window.innerHeight = 430;
  f.context.window.devicePixelRatio = 1.25;
  f.context.resizeCanvas(true);
  assert.deepEqual([f.canvas.width, f.canvas.height], [1165, 537]);
  assert.deepEqual(f.notifications.at(-1).args, [1165, 537, 1.25]);
  assert.equal(f.context.get_device_pixel_ratio(), 1.25);
});

test("fullscreen enter and exit never overwrite native DPR with a hardcoded 1", () => {
  const f = fixture();
  f.context.document.fullscreenElement = f.canvas;
  f.context.document.onfullscreenchange();
  f.timers.shift()();
  f.context.document.fullscreenElement = null;
  f.context.document.onfullscreenchange();
  f.timers.shift()();
  assert.deepEqual(
    f.notifications.map((call) => call.args),
    [
      [645, 1113, 1.5],
      [645, 1113, 1.5],
    ],
  );
});

test("native high-DPI fullscreen strategy respects the same cap before its callback", () => {
  const f = fixture();
  f.context.JSEvents_resizeCanvasForFullscreen(f.canvas, {
    scaleMode: 0,
    filteringMode: 0,
    canvasResolutionScaleMode: 2,
  });
  assert.deepEqual([f.canvas.width, f.canvas.height], [1398, 645]);
  f.context.JSEvents_resizeCanvasForFullscreen(f.canvas, {
    scaleMode: 0,
    filteringMode: 0,
    canvasResolutionScaleMode: 1,
  });
  assert.deepEqual(
    [f.canvas.width, f.canvas.height],
    [932, 430],
    "explicit CSS-resolution mode stays unchanged",
  );
});

test("native fullscreen entry and restore do not rewrite unchanged backing dimensions", () => {
  const f = fixture({ width: 960, height: 540 });
  f.context.screen.width = 960;
  f.context.screen.height = 540;
  f.context.resizeCanvas(false);
  assert.deepEqual([f.canvas.width, f.canvas.height], [1440, 810]);
  f.writes.width = f.writes.height = 0;
  f.context.document.fullscreenElement = f.canvas;
  const restore = f.context.JSEvents_resizeCanvasForFullscreen(f.canvas, {
    scaleMode: 0,
    filteringMode: 0,
    canvasResolutionScaleMode: 2,
  });
  f.context.document.fullscreenElement = null;
  restore();
  assert.deepEqual([f.canvas.width, f.canvas.height], [1440, 810]);
  assert.deepEqual(f.writes, { width: 0, height: 0 });
});

test("source drift fails the adapter instead of silently replacing new rendering behavior", () => {
  for (const changed of [
    source.replace(
      "canvas.width = iw * window.devicePixelRatio;",
      "canvas.width = iw * 4;",
    ),
    source.replace(
      "function get_device_pixel_ratio()",
      "function renamed_pixel_ratio()",
    ),
    source.replace(
      "[canvas.width, canvas.height, 1]",
      "[canvas.width, canvas.height, 2]",
    ),
    source.replace("? devicePixelRatio : 1", "? devicePixelRatio * 2 : 1"),
    source.replace("target.width = width;", "target.width = width + 1;"),
  ])
    assert.throws(
      () => adaptHtml(changed, identity),
      /rendering.*source|source.*rendering/i,
    );
});
