// QA-only inventory tool. It uses a fresh browser profile and the real level menu.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const [entrypoint, output, startText = "0", endText = "100"] =
  process.argv.slice(2);
assert.ok(
  entrypoint && output,
  "Usage: capture-vehicles.mjs immutable-entrypoint output [start] [end]",
);
assert.ok(
  !process.env.AWS_SECRET_ACCESS_KEY && !process.env.CLOUDFLARE_API_TOKEN,
  "Capture without production credentials",
);
const platform = process.env.FG_PLATFORM_DIR || path.resolve(".platform");
const { chromium } = createRequire(path.join(platform, "package.json"))(
  "playwright",
);
const start = Number(startText),
  end = Number(endText);
assert.ok(
  Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end <= 100 &&
    start < end,
);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
});
const page = await context.newPage(),
  errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("response", (response) => {
  if (response.status() >= 400)
    errors.push(`HTTP ${response.status()}: ${response.url()}`);
});
const manifest = {
  entrypoint,
  viewport: [1280, 720],
  browser: browser.version(),
  qaOnly: true,
  qaUnlock:
    "Real menu presentation override in a disposable context; native level selection remains through menu clicks. Does not write production or user saves.",
  levels: [],
};
const manifestPath = path.join(output, `captures-${start}-${end}.json`);
async function frames(n) {
  const initial = await page.evaluate(
    () => Browser.mainLoop.currentFrameNumber,
  );
  await page.waitForFunction(
    ({ initial, n }) => Browser.mainLoop.currentFrameNumber >= initial + n,
    { initial, n },
  );
}
async function menu() {
  if (!(await page.evaluate(() => pokiStopped))) await page.mouse.click(60, 60);
  await frames(45);
  await page.mouse.click(322, 640);
  await page
    .locator("#webview_content iframe.webview")
    .waitFor({ state: "visible" });
  const child = page.frames().find((frame) => frame !== page.mainFrame());
  assert.ok(child);
  await child.waitForFunction(
    () => typeof numLevels === "number" && numLevels === 100 && loaded,
  );
  return child;
}
try {
  await page.goto(entrypoint, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () =>
      window.Module?.asm &&
      postRunDone &&
      Module._get_app_inited() === 1 &&
      gameStarted,
  );
  await page.locator("#canvas").click();
  await frames(20);
  for (let index = start; index < end; index++) {
    const child = await menu();
    const name = await child.evaluate((index) => levelNames[index], index);
    await child.evaluate(() => {
      setMaxUnlockedLevel(99);
      layout();
    });
    await child.locator(`#gradient_${index}`).click();
    await page.locator("#webview_content").waitFor({ state: "hidden" });
    await frames(10);
    const file = `level-${String(index + 1).padStart(3, "0")}.png`;
    await page.screenshot({ path: path.join(output, file) });
    const runtime = await page.evaluate(() => ({
      stopped: pokiStopped,
      frame: Browser.mainLoop.currentFrameNumber,
      lost: Module.ctx.isContextLost(),
      glError: Module.ctx.getError(),
      backing: [Module.canvas.width, Module.canvas.height],
    }));
    assert.equal(runtime.lost, false);
    assert.equal(runtime.glError, 0);
    manifest.levels.push({
      index,
      number: index + 1,
      name,
      file,
      runtime,
      errors: errors.slice(),
    });
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    console.log(`CAPTURE ${index + 1}: ${name}`);
    assert.deepEqual(errors, []);
  }
} finally {
  await context.close();
  await browser.close();
}
