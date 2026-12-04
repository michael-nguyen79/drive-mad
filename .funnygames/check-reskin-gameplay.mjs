// QA-only replay against two packaged releases served from one origin.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { cpus, release as osRelease } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync, inflateSync } from "node:zlib";

if (process.env.AWS_SECRET_ACCESS_KEY || process.env.CLOUDFLARE_API_TOKEN) {
  throw new Error("Browser checks must run without production credentials");
}
const args = process.argv.slice(2);
const [baselineText, candidateText, output, runsText = "2"] = args.filter((arg) => !arg.startsWith("--"));
const options = args.filter((arg) => arg.startsWith("--"));
const scenarioOption = options.find((arg) => arg.startsWith("--scenarios="));
const skipUpgrade = options.includes("--skip-upgrade");
const wallHold = options.includes("--wall-hold");
const saveScreenshots = !options.includes("--traces-only");
assert.ok(baselineText && candidateText && output,
  "Usage: check-reskin-gameplay.mjs BALANCED_URL CANDIDATE_URL OUTPUT [RUNS=2] [--scenarios=ID,ID] [--skip-upgrade] [--traces-only] [--wall-hold]");
const baseline = new URL(baselineText);
const candidate = new URL(candidateText);
const runs = Number(runsText);
assert.equal(baseline.origin, candidate.origin, "Upgrade must navigate within one save origin");
assert.notEqual(baseline.pathname, candidate.pathname, "Upgrade must change release paths");
assert.ok(Number.isInteger(runs) && runs > 0);
const viewport = { width: 1280, height: 720 };
const launchOptions = {
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
};
const root = fileURLToPath(new URL("../", import.meta.url));
const platform = process.env.FG_PLATFORM_DIR || path.join(root, ".platform");
const { chromium } = createRequire(path.join(platform, "package.json"))("playwright");
const gameId = "5F084A0BCE06B710";
const allScenarios = [
  { id: "brake-fail-retry", level: 1, name: "First Gear" },
  { id: "jump-land", level: 4, name: "Ramp Up" },
  { id: "square-wheels", level: 7, name: "Square Wheels", driveFrames: 130, driveMs: 3800 },
  { id: "articulated-trailer", level: 19, name: "Trailer", driveFrames: 165, driveMs: 6800 },
  { id: "rope-bridge", level: 3, name: "Rope Bridge", driveFrames: 205, driveMs: 8500 },
  { id: "tank-contact", level: 18, name: "Tank", driveFrames: 140, driveMs: 6400 },
  { id: "excavator-contact", level: 43, name: "Excavator", driveFrames: 155, driveMs: 6000 },
];
const scenarioIds = scenarioOption?.slice("--scenarios=".length).split(",");
if (scenarioIds) assert.ok(scenarioIds.every((id) => allScenarios.some((scenario) => scenario.id === id)),
  "Unknown scenario ID");
const scenarios = allScenarios.filter(({ id }) => !scenarioIds || scenarioIds.includes(id));
const builds = [["balanced", baseline], ["reskin", candidate]];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function artifact(url) {
  const releaseId = url.pathname.split("/").at(-2);
  const files = await Promise.all(["index.html", "runtime/index.wasm", "runtime/game.data"].map(async (name) => {
    const response = await fetch(new URL(name, url));
    assert.equal(response.status, 200, `${url} ${name}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (name === "index.html") {
      assert.ok(bytes.includes(`content="${releaseId}"`), `Release metadata does not match ${url}`);
    }
    return [name, { bytes: bytes.length, sha256: digest(bytes) }];
  }));
  return { url: url.href, releaseId, files: Object.fromEntries(files) };
}

function installRenderObserver() {
  if (window !== window.top) return;
  // Only observe real uniform uploads and time spent in the native main-loop callback.
  // Forward all WebGL calls unchanged, including the WebGL2 source offset argument.
  const locations = new WeakSet();
  let tick;
  for (const { prototype } of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const getUniformLocation = prototype.getUniformLocation;
    const uniformMatrix4fv = prototype.uniformMatrix4fv;
    prototype.getUniformLocation = function (program, name) {
      const location = getUniformLocation.call(this, program, name);
      if (location && name === "m_mat") locations.add(location);
      return location;
    };
    prototype.uniformMatrix4fv = function (location, transpose, data, offset = 0) {
      if (tick && locations.has(location)) {
        tick.uploads++;
        if (tick.models) {
          tick.models.push([
            data[offset], data[offset + 1], data[offset + 2],
            data[offset + 4], data[offset + 5], data[offset + 6],
            data[offset + 8], data[offset + 9], data[offset + 10],
            data[offset + 12], data[offset + 13], data[offset + 14],
          ]);
        }
      }
      return Reflect.apply(uniformMatrix4fv, this, arguments);
    };
  }
  const state = { frames: [], keys: [], segments: [], active: false, sampleEvery: 8 };
  window.driveQA = state;
  state.installCallbacks = () => {
    if (Module.preMainLoop || Module.postMainLoop) throw Error("Unexpected native loop callback");
    Module.preMainLoop = () => {
      if (!state.active) return;
      tick = {
        frame: Browser.mainLoop.currentFrameNumber,
        time: performance.now(),
        stopped: pokiStopped,
        segment: state.segments.at(-1),
        uploads: 0,
      };
      if (state.frames.length % state.sampleEvery === 0) tick.models = [];
    };
    Module.postMainLoop = () => {
      if (!tick) return;
      tick.callbackMs = performance.now() - tick.time;
      state.frames.push(tick);
      tick = undefined;
    };
  };
  for (const type of ["keydown", "keyup"]) {
    window.addEventListener(type, (event) => {
      if (state.active && ["ArrowLeft", "ArrowRight"].includes(event.code)) {
        state.keys.push({ type, code: event.code, trusted: event.isTrusted,
          frame: Browser.mainLoop.currentFrameNumber, time: performance.now() });
      }
    }, true);
  }
}

async function observePage(browser, instrument) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  if (instrument) await context.addInitScript(installRenderObserver);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`);
  });
  return { context, page, errors };
}

async function frames(page, count) {
  const start = await page.evaluate(() => Browser.mainLoop.currentFrameNumber);
  await page.waitForFunction((end) => Browser.mainLoop.currentFrameNumber >= end, start + count);
}

async function ready(page) {
  await page.waitForFunction(() => window.Module?.asm && window.postRunDone &&
    Module._get_app_inited() === 1 && window.gameStarted);
  await frames(page, 20);
}

async function openMenu(page) {
  if (!(await page.evaluate(() => pokiStopped))) await page.mouse.click(60, 60);
  await frames(page, 45);
  await page.mouse.click(322, 640);
  await page.locator("#webview_content iframe.webview").waitFor({ state: "visible" });
  const menu = page.frames().find((frame) => frame.parentFrame() === page.mainFrame());
  assert.ok(menu, "Native menu iframe is absent");
  await menu.waitForFunction(() => window.loaded && window.numLevels === 100);
  return menu;
}

async function chooseLevel(page, menu, index, expectedName) {
  const item = menu.locator(`#gradient_${index}`);
  assert.match(await item.getAttribute("class"), /\bunlocked\b/);
  assert.ok((await item.textContent()).includes(expectedName));
  await item.click();
  await page.locator("#webview_content").waitFor({ state: "hidden" });
  await page.waitForFunction(() => pokiStopped === false);
  await frames(page, 10);
}

async function activateCanvas(page) {
  await page.locator("#canvas").click();
  await page.waitForFunction(() => pokiStopped === false);
}

async function glHealth(page) {
  return page.evaluate(() => {
    const gl = Module.ctx;
    const extension = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      glError: gl.getError(),
      contextLost: gl.isContextLost(),
      aa: gl.getContextAttributes().antialias,
      renderer: gl.getParameter(extension.UNMASKED_RENDERER_WEBGL),
      backing: [Module.canvas.width, Module.canvas.height],
    };
  });
}

async function switchSegment(page, segment) {
  await page.evaluate((segment) => driveQA.segments.push(segment), segment);
}

async function hold(page, segment, key, count, elapsedMs) {
  await switchSegment(page, segment);
  await page.keyboard.down(key);
  try {
    if (elapsedMs) await page.waitForTimeout(elapsedMs);
    else await frames(page, count);
  } finally {
    await page.keyboard.up(key);
  }
}

function percentile(values, fraction) {
  assert.ok(values.length > 0, "Expected trace samples");
  const sorted = [...values].sort((left, right) => left - right);
  return Math.round(1000 * sorted[Math.ceil(fraction * sorted.length) - 1]) / 1000;
}

function summarizeTrace(trace) {
  const rendered = trace.frames.filter(({ uploads, stopped }) => uploads > 0 && !stopped);
  const intervals = [];
  for (const [index, frame] of rendered.entries()) {
    const previous = rendered[index - 1];
    if (previous && previous.segment === frame.segment && previous.frame + 1 === frame.frame) {
      intervals.push(frame.time - previous.time);
    }
  }
  assert.ok(rendered.length >= 40, "Expected at least 40 active frames with native model matrices");
  assert.ok(rendered.some(({ models }) => models?.length > 0), "No sampled native model transforms");
  assert.ok(rendered.every(({ models }) => !models ||
    models.every((values) => values.length === 12 && values.every(Number.isFinite))), "Non-finite model transform");
  const samples = rendered.filter(({ models }) => models?.length > 0);
  assert.ok(samples.some(({ models }) => JSON.stringify(models) !== JSON.stringify(samples[0].models)),
    "Rendered model transforms never moved during driving input");
  const callbacks = rendered.map(({ callbackMs }) => callbackMs);
  return {
    renderedFrames: rendered.length,
    cadenceSamples: intervals.length,
    cadenceMs: { median: percentile(intervals, 0.5), p95: percentile(intervals, 0.95) },
    mainLoopMs: { median: percentile(callbacks, 0.5), p95: percentile(callbacks, 0.95) },
    matricesPerFrame: { min: Math.min(...rendered.map(({ uploads }) => uploads)),
      max: Math.max(...rendered.map(({ uploads }) => uploads)) },
    trustedInputs: trace.keys.map(({ type, code, trusted, frame, time }) => ({
      type, code, trusted, frame, elapsedMs: Math.round(100 * (time - trace.keys[0].time)) / 100,
    })),
  };
}

function trailingModelCenters(trace) {
  // The vehicle camera draws wheel details after the scene. Compare the
  // translation centroid of the 16 trailing uploads while gameplay is active.
  // This rendering proxy has no rigid-body identity or contact information.
  return trace.frames.filter(({ stopped, models }) => !stopped && models?.length >= 32)
    .map(({ frame, time, segment, models }) => {
      const tail = models.slice(-16);
      const [x, y, z] = [9, 10, 11].map((axis) => tail.reduce((sum, matrix) => sum + matrix[axis], 0) / tail.length);
      return { frame, time, segment, x, y, z };
    });
}

async function replay(browser, label, url, scenario, run) {
  const { context, page, errors } = await observePage(browser, true);
  const base = `${label}-${scenario.id}-run${run}`;
  const files = [];
  async function screenshot(stage) {
    if (run !== 1 || !saveScreenshots) return;
    const file = `${base}-${stage}.png`;
    await page.screenshot({ path: path.join(output, file) });
    files.push(file);
  }
  try {
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await ready(page);
    await activateCanvas(page);
    const menu = await openMenu(page);
    // Unlock only this disposable menu's presentation. Native selection and controls are real.
    await menu.evaluate(() => { setMaxUnlockedLevel(99); layout(); });
    await chooseLevel(page, menu, scenario.level - 1, scenario.name);
    await screenshot("start");
    await page.evaluate(() => { driveQA.installCallbacks(); driveQA.active = true; });
    const outcome = {};
    if (scenario.id === "brake-fail-retry") {
      await hold(page, "accelerate", "ArrowRight", 20);
      await hold(page, "brake-and-reverse", "ArrowLeft", 195);
      await page.waitForFunction(() => pokiStopped === true);
      assert.notEqual(await levelProgress(page, false), -1, "Expected a failed attempt, not a win");
      outcome.nativeFailure = true;
      await switchSegment(page, "retry");
      await frames(page, 30);
      await screenshot("failed");
      await page.mouse.click(680, 640);
      await page.waitForFunction(() => pokiStopped === false);
      await hold(page, "accelerate-after-retry", "ArrowRight", 40);
      assert.equal(await page.evaluate(() => pokiStopped), false);
      outcome.nativeRetryResumed = true;
    } else if (scenario.id === "jump-land") {
      await switchSegment(page, "launch-and-land");
      await page.keyboard.down("ArrowRight");
      try {
        await frames(page, 150);
        await screenshot("midcourse");
        await frames(page, 92);
      } finally {
        await page.keyboard.up("ArrowRight");
      }
    } else {
      await hold(page, "drive", "ArrowRight", scenario.driveFrames, wallHold ? scenario.driveMs : undefined);
    }
    const trace = await page.evaluate(() => {
      driveQA.active = false;
      return { frames: driveQA.frames, keys: driveQA.keys };
    });
    assert.ok(trace.keys.length >= 2 && trace.keys.every(({ trusted }) => trusted), "Untrusted or missing replay input");
    const modelCenters = trailingModelCenters(trace);
    if (scenario.id === "brake-fail-retry") {
      const reverse = modelCenters.filter(({ segment }) => segment === "brake-and-reverse");
      const furthest = Math.max(...reverse.map(({ x }) => x));
      const retreat = furthest - reverse.at(-1).x;
      assert.ok(retreat > 0.5, "First Gear reverse input must move back after forward acceleration");
      outcome.reversal = { furthest, finalX: reverse.at(-1).x, retreat };
    }
    if (scenario.id === "jump-land") {
      const heights = modelCenters;
      const peak = heights.reduce((highest, sample) => sample.y > highest.y ? sample : highest);
      const lowBefore = Math.min(...heights.filter(({ frame }) => frame < peak.frame).map(({ y }) => y));
      const lowAfter = Math.min(...heights.filter(({ frame }) => frame > peak.frame).map(({ y }) => y));
      assert.ok(peak.y - lowBefore > 3 && peak.y - lowAfter > 3,
        "Ramp Up must produce a wheel ascent and descent in native transforms");
      outcome.wheelRenderHeights = { lowBefore, peak, lowAfter };
    }
    const health = await glHealth(page);
    outcome.gameplayStopped = await page.evaluate(() => pokiStopped);
    outcome.completed = await levelProgress(page, false, scenario.level - 1) === -1;
    assert.match(health.renderer, /SwiftShader/);
    assert.equal(health.glError, 0);
    assert.equal(health.contextLost, false);
    assert.equal(health.aa, true);
    assert.deepEqual(health.backing, [1280, 720]);
    await screenshot("end");
    assert.deepEqual(errors, []);
    const traceFile = `${base}.json.gz`;
    await writeFile(path.join(output, traceFile), gzipSync(JSON.stringify(trace)));
    return { label, scenario, run, health, outcome, ...summarizeTrace(trace), modelCenters, traceFile, screenshots: files };
  } finally {
    await context.close();
  }
}

async function levelProgress(page, persisted, levelIndex = 0) {
  const bytes = await page.evaluate(async (persisted) => {
    if (!persisted) {
      try { return Array.from(FS.readFile("/sandbox/db")); } catch { return null; }
    }
    const database = "/sandbox";
    if (!(await indexedDB.databases()).some(({ name, version }) => name === database && version === 21)) return null;
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(database, 21);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction("FILE_DATA", "readonly");
        const row = transaction.objectStore("FILE_DATA").get("/sandbox/db");
        row.onsuccess = () => resolve(row.result?.contents ? Array.from(row.result.contents) : null);
        row.onerror = () => reject(row.error);
        transaction.oncomplete = () => db.close();
      };
    });
  }, persisted);
  if (!bytes) return null;
  return JSON.parse(inflateSync(Uint8Array.from(bytes)).toString("utf8")).gc?.[gameId]?.s?.[String(levelIndex)] ?? null;
}

async function waitForEarnedProgress(page, persisted) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (await levelProgress(page, persisted) === -1) return;
    await frames(page, 10);
  }
  assert.fail(`Level 1 completion did not reach ${persisted ? "IndexedDB" : "the native filesystem"}`);
}

async function upgradeSave(browser) {
  const { context, page, errors } = await observePage(browser, false);
  const evidence = [];
  try {
    await page.goto(baseline.href, { waitUntil: "domcontentloaded" });
    await ready(page);
    await activateCanvas(page);
    let menu = await openMenu(page);
    assert.match(await menu.locator("#gradient_1").getAttribute("class"), /\blocked\b/);
    assert.notEqual(await levelProgress(page, true), -1, "Upgrade context already contains a win");
    await chooseLevel(page, menu, 0, "First Gear");
    await page.keyboard.down("ArrowRight");
    try { await waitForEarnedProgress(page, false); } finally { await page.keyboard.up("ArrowRight"); }
    await waitForEarnedProgress(page, true);
    evidence.push({ step: "balanced-earned", path: new URL(page.url()).pathname, completion: -1 });
    await page.screenshot({ path: path.join(output, "save-balanced-earned.png") });

    for (const step of ["candidate-upgrade", "candidate-reload"]) {
      if (step === "candidate-upgrade") await page.goto(candidate.href, { waitUntil: "domcontentloaded" });
      else await page.reload({ waitUntil: "domcontentloaded" });
      await ready(page);
      assert.equal(await page.evaluate(() => FS.lookupPath("/sandbox").node.mount.mountpoint), "/sandbox");
      assert.equal(await levelProgress(page, true), -1);
      assert.equal(await levelProgress(page, false), -1);
      await activateCanvas(page);
      menu = await openMenu(page);
      assert.match(await menu.locator("#gradient_1").getAttribute("class"), /\bunlocked\b/);
      await page.screenshot({ path: path.join(output, `save-${step}-menu.png`) });
      await chooseLevel(page, menu, 1, "Back Up");
      await page.screenshot({ path: path.join(output, `save-${step}-level2.png`) });
      menu = await openMenu(page);
      assert.equal(await menu.evaluate(() => selectedLevel), 1);
      evidence.push({ step, path: new URL(page.url()).pathname, completion: -1, selectedLevel: "Back Up" });
    }
    assert.deepEqual(errors, []);
    return { sameOrigin: baseline.origin, oneContext: true, qaMenuUnlock: false,
      mount: "/sandbox", databaseVersion: 21, evidence };
  } finally {
    await context.close();
  }
}

await mkdir(output, { recursive: true });
const [balancedBuild, reskinBuild] = await Promise.all([artifact(baseline), artifact(candidate)]);
assert.deepEqual(balancedBuild.files["runtime/index.wasm"], reskinBuild.files["runtime/index.wasm"]);
assert.notEqual(balancedBuild.files["runtime/game.data"].sha256, reskinBuild.files["runtime/game.data"].sha256);
const browser = await chromium.launch(launchOptions);
const summary = { created: new Date().toISOString(), host: { platform: process.platform,
  arch: process.arch, release: osRelease(), cpu: cpus()[0]?.model }, browser: browser.version(),
  viewport, deviceScaleFactor: 1, launchOptions, wallHold, runsPerBuildAndScenario: runs,
  builds: { balanced: balancedBuild, reskin: reskinBuild }, results: [] };
async function saveSummary() {
  await writeFile(path.join(output, "gameplay-summary.json"), JSON.stringify(summary, null, 2) + "\n");
}
try {
  if (!skipUpgrade) {
    summary.saveUpgrade = await upgradeSave(browser);
    await saveSummary();
    console.log("PASS same-origin Balanced-to-reskin save upgrade, native menu selection and reload");
  }
  for (let run = 1; run <= runs; run++) {
    for (const scenario of scenarios) {
      const orderedBuilds = run % 2 === 1 ? builds : [...builds].reverse();
      for (const [label, url] of orderedBuilds) {
        const result = await replay(browser, label, url, scenario, run);
        summary.results.push(result);
        await saveSummary();
        console.log(`PASS ${label} ${scenario.id} run ${run}: ${result.renderedFrames} native render frames, cadence median/p95 ${result.cadenceMs.median}/${result.cadenceMs.p95} ms`);
      }
    }
  }
} finally {
  await browser.close();
}
