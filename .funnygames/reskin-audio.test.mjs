import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { adaptAudioHtml, audioReplacements, audioWebAssets } from "./reskin-audio.mjs";

const sourceHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const skin = new URL("./skin/audio/", import.meta.url);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const originalEvents = {
  "36837_engine_no_click.wav": [1, 5997],
  "188204_scrape.wav": [1, 15996],
  "78937_squeek.wav": [1, 5033],
  "257357_button.wav": [1, 660],
  "249929_splash1.wav": [1, 5830],
  "315935_bang.wav": [1, 26233],
  "floor6.wav": [2, 7745],
  "399095_jump.wav": [1, 2667],
  "521481_camera.wav": [1, 7694],
  "194795_ui_button.wav": [1, 1029],
  "146721_ui_beep.wav": [1, 2229],
  "chaching.wav": [1, 24618],
  "363090_coin.wav": [1, 2357],
  "coin02_band.wav": [1, 5970],
  "error1.wav": [2, 5304],
};

test("every native event is replaced by a distinct, compatible PCM WAV", () => {
  const replacements = audioReplacements();
  assert.ok(replacements instanceof Map);
  const expected = Object.keys(originalEvents).map((filename) => "/assets/sounds/" + filename);
  assert.deepEqual([...replacements.keys()].sort(), expected.sort());

  const digests = new Set();
  for (const [path, wav] of replacements) {
    const [channels, frames] = originalEvents[path.split("/").at(-1)];
    assert.ok(Buffer.isBuffer(wav), path);
    assert.equal(wav.toString("ascii", 0, 4), "RIFF", path);
    assert.equal(wav.readUInt32LE(4) + 8, wav.length, path);
    assert.equal(wav.toString("ascii", 8, 12), "WAVE", path);
    const chunks = new Map();
    for (let offset = 12; offset + 8 <= wav.length;) {
      const length = wav.readUInt32LE(offset + 4);
      assert.ok(offset + 8 + length <= wav.length, path);
      chunks.set(wav.toString("ascii", offset, offset + 4), wav.subarray(offset + 8, offset + 8 + length));
      offset += 8 + length + (length % 2);
    }
    const format = chunks.get("fmt ");
    assert.equal(format.readUInt16LE(0), 1, path);
    assert.equal(format.readUInt16LE(2), channels, path);
    assert.equal(format.readUInt32LE(4), 24_000, path);
    assert.equal(format.readUInt16LE(14), 16, path);
    const data = chunks.get("data");
    assert.equal(data.length, frames * channels * 2, path);
    let peak = 0;
    for (let offset = 0; offset < data.length; offset += 2) {
      peak = Math.max(peak, Math.abs(data.readInt16LE(offset)));
    }
    assert.ok(peak > 500 && peak < 30_000, `${path}: audible with headroom`);
    digests.add(sha256(wav));
  }
  assert.equal(digests.size, 15);
});

test("release audio matches its provenance and the music stays compact", () => {
  const manifest = JSON.parse(readFileSync(new URL("sources.json", skin), "utf8"));
  const approved = JSON.parse(readFileSync(
    new URL("../docs/superpowers/specs/2026-12-02-drive-mad-reskin-assets/sources.json", import.meta.url),
    "utf8",
  ));
  const packs = new Map(approved.packs.map((pack) => [pack.id, pack]));
  const music = audioWebAssets();
  assert.deepEqual([...music.keys()], ["audio/level-1.mp3"]);
  const track = music.get("audio/level-1.mp3");
  assert.ok(track.length >= 200_000 && track.length <= 800_000);
  assert.equal(track.toString("ascii", 0, 3), "ID3");
  assert.equal(manifest.music.releasePath, "audio/level-1.mp3");
  assert.equal(manifest.music.source.pack, "5-chiptunes-action");
  assert.equal(manifest.music.source.member, "Juhani Junkala [Retro Game Music Pack] Level 1.wav");
  assert.equal(manifest.music.source.sha256, "6f79ae4c6f2b59baa62c46bcd264c9d157f5dca2c30845fabc3c5be4e2b64a43");
  assert.equal(manifest.music.sha256, sha256(track));

  const native = audioReplacements();
  assert.deepEqual(manifest.sounds.map(({ virtualPath }) => virtualPath).sort(), [...native.keys()].sort());
  for (const { virtualPath, sha256: expected } of manifest.sounds) {
    assert.equal(sha256(native.get(virtualPath)), expected, virtualPath);
  }
  for (const { source } of [...manifest.sounds, manifest.music]) {
    if (source.recipe) {
      assert.match(source.sha256, /^[a-f0-9]{64}$/);
      assert.equal(sha256(readFileSync(new URL(source.recipe, skin))), source.sha256);
      continue;
    }
    const pack = packs.get(source.pack);
    assert.equal(pack?.license, "CC0-1.0");
    assert.equal(source.archiveSha256, pack.archiveSha256);
    assert.match(source.member, /\.(ogg|wav)$/);
    assert.match(source.sha256, /^[a-f0-9]{64}$/);
    assert.equal(
      sha256(readFileSync(new URL(`licenses/${pack.licenseFile}`, skin))),
      pack.licenseSha256,
    );
  }
});

function fire(target, type, properties = {}) {
  const event = new Event(type, { cancelable: true });
  for (const [key, value] of Object.entries(properties)) {
    Object.defineProperty(event, key, { value });
  }
  target.dispatchEvent(event);
  return event;
}

class Playback extends EventTarget {
  paused = true;
  muted = false;
  starts = 0;
  deferred = null;
  rejectNext = false;

  play() {
    this.starts++;
    this.paused = false;
    if (this.rejectNext) {
      this.rejectNext = false;
      this.paused = true;
      return Promise.reject(new DOMException("Playback blocked", "NotAllowedError"));
    }
    return this.deferred?.promise ?? Promise.resolve();
  }

  pause() {
    this.paused = true;
  }
}

function page(storage = new Map(), presentation) {
  const html = adaptAudioHtml(sourceHtml);
  const button = Object.assign(new EventTarget(), {
    textContent: "",
    attributes: new Map(),
    setAttribute(name, value) { this.attributes.set(name, value); },
    contains(target) { return target === this; },
  });
  const playback = new Playback();
  const canvas = new EventTarget();
  if (presentation) {
    Object.assign(canvas, {
      requestFullscreen: presentation.requestFullscreen,
      webkitRequestFullscreen: presentation.webkitRequestFullscreen,
    });
  }
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    activeElement: canvas,
    getElementById(id) {
      if (id === "canvas") return canvas;
      if (id === "canvas_border") return presentation;
      if (id === "funnygames-music" && html.match(/<audio\b[^>]+id="funnygames-music"/)) return playback;
      if (id === "funnygames-music-toggle" && html.match(/<button\b[^>]+id="funnygames-music-toggle"/)) return button;
      return null;
    },
  });
  button.focus = () => { document.activeElement = button; };
  canvas.focus = () => { document.activeElement = canvas; };
  const window = new EventTarget();
  const context = {
    document, window, Event, CustomEvent,
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
    },
  };
  const script = html.match(/<script id="funnygames-music-controller">([\s\S]*?)<\/script>/);
  assert.ok(script, "a single independent script installs the music controller");
  runInNewContext(script[1], context);
  const nativeState = html.match(/var pokiStopped = true;[\s\S]*?(?=var startGameAttempts)/);
  const imports = html.match(/function poki_gameplay_start\(\) \{[\s\S]*?function poki_gameplay_stop\(\) \{[^}]+\}/);
  assert.ok(nativeState && imports, "the native gameplay imports remain in the app");
  runInNewContext(nativeState[0] + imports[0], context);
  // Native GLFW installs capture handlers on window after the controller.
  // SDL's document handler also cancels activation for focused controls.
  const nativeKeys = [];
  for (const type of ["keydown", "keyup"]) {
    window.addEventListener(type, (event) => {
      nativeKeys.push(event.key);
      if (["Tab", "Enter", " "].includes(event.key)) event.preventDefault();
    }, true);
  }

  return {
    html, button, canvas, playback, document, window, nativeKeys,
    keyboard(key, properties = {}, type = "keydown") {
      return fire(window, type, {
        isTrusted: true,
        target: document.activeElement,
        key,
        ...properties,
      });
    },
    gameplay: (running) => running ? context.poki_gameplay_start() : context.poki_gameplay_stop(),
    pointer: (isTrusted = true) => fire(document, "pointerup", { isTrusted }),
    key: () => fire(document, "keydown", { isTrusted: true, key: "ArrowRight" }),
    toggle: () => fire(button, "click", { isTrusted: true }),
    hide(hidden) {
      document.hidden = hidden;
      fire(document, "visibilitychange");
    },
  };
}

const flush = () => new Promise(setImmediate);

test("music starts only after a trusted player action during native gameplay", async () => {
  const { html, gameplay, pointer, playback } = page();
  assert.match(html, /<audio\b[^>]*preload="none"/);
  assert.match(html, /<audio\b[^>]*\bloop\b/);
  assert.match(html, /<audio\b[^>]*src="audio\/level-1\.mp3"/);
  gameplay(true);
  pointer(false);
  assert.equal(playback.starts, 0);
  gameplay(false);
  assert.equal(pointer().defaultPrevented, false);
  assert.equal(playback.starts, 0);
  gameplay(true);
  await flush();
  assert.equal(playback.starts, 1);
  assert.equal(playback.paused, false);
});

test("native stop and page lifecycle pause and resume the same player", async () => {
  const { gameplay, playback, key, hide, window } = page();
  assert.equal(key().defaultPrevented, false);
  gameplay(true);
  await flush();
  gameplay(false);
  assert.equal(playback.paused, true);
  gameplay(true);
  await flush();
  hide(true);
  assert.equal(playback.paused, true);
  gameplay(false);
  gameplay(true);
  assert.equal(playback.starts, 2);
  hide(false);
  await flush();
  assert.equal(playback.paused, false);
  fire(window, "pagehide");
  assert.equal(playback.paused, true);
  gameplay(false);
  gameplay(true);
  assert.equal(playback.starts, 3);
  fire(window, "pageshow");
  await flush();
  assert.equal(playback.starts, 4);
  assert.equal(playback.paused, false);
});

test("fast pause and retry never stack pending play requests", async () => {
  const { gameplay, playback, key } = page();
  playback.deferred = Promise.withResolvers();
  key();
  gameplay(true);
  gameplay(false);
  gameplay(true);
  gameplay(true);
  key();
  assert.equal(playback.starts, 1);
  playback.deferred.reject(new DOMException("Interrupted by pause", "AbortError"));
  playback.deferred = null;
  await flush();
  assert.equal(playback.starts, 2);
  assert.equal(playback.paused, false);
});

test("blocked autoplay stays silent until a fresh trusted input", async () => {
  const { gameplay, playback, key, pointer, hide } = page();
  playback.rejectNext = true;
  gameplay(true);
  key();
  await flush();
  assert.equal(playback.paused, true);
  hide(true);
  hide(false);
  gameplay(false);
  gameplay(true);
  pointer(false);
  assert.equal(playback.starts, 1);
  key();
  await flush();
  assert.equal(playback.starts, 2);
  assert.equal(playback.paused, false);
});

test("the music control pauses music, remembers mute on reload and can unmute", async () => {
  const storage = new Map();
  const first = page(storage);
  first.key();
  first.gameplay(true);
  await flush();
  first.toggle();
  assert.equal(first.playback.paused, true);
  assert.equal(first.playback.muted, true);
  assert.equal(first.button.attributes.get("aria-pressed"), "false");
  const fresh = page(storage);
  fresh.key();
  fresh.gameplay(true);
  assert.equal(fresh.playback.starts, 0);
  assert.equal(fresh.button.attributes.get("aria-pressed"), "false");
  fresh.toggle();
  await flush();
  assert.equal(fresh.playback.paused, false);
  assert.equal(fresh.playback.muted, false);
  assert.equal(fresh.button.attributes.get("aria-pressed"), "true");
});

test("adapting twice leaves one music control and a stale native bridge fails the build", () => {
  const html = adaptAudioHtml(sourceHtml);
  assert.equal(adaptAudioHtml(html), html);
  assert.throws(() => adaptAudioHtml(sourceHtml.replace("if (!pokiStopped) {", "if (pokiStopped === false) {")));
});

test("Tab reaches the music control and Shift+Tab restores the playfield", () => {
  const { keyboard, document, canvas, button, nativeKeys } = page();
  assert.equal(keyboard("Tab").defaultPrevented, true);
  assert.equal(document.activeElement, button);
  assert.equal(keyboard("Tab").defaultPrevented, false, "forward Tab can leave the game controls");
  assert.equal(keyboard("Tab", { shiftKey: true }).defaultPrevented, true);
  assert.equal(document.activeElement, canvas);
  assert.deepEqual(nativeKeys, []);
});

test("focused music control handles Enter and Space while movement stays with the game", () => {
  const { keyboard, button, canvas, playback, nativeKeys } = page();
  button.focus();
  keyboard("Enter");
  assert.equal(playback.muted, true);
  keyboard("Enter", { repeat: true });
  keyboard("Enter", {}, "keyup");
  assert.equal(playback.muted, true, "holding a key must not flip the setting twice");
  keyboard(" ");
  keyboard(" ", {}, "keyup");
  assert.equal(playback.muted, false);
  assert.deepEqual(nativeKeys, []);
  canvas.focus();
  assert.equal(keyboard("ArrowRight").defaultPrevented, false);
  assert.deepEqual(nativeKeys, ["ArrowRight"]);
  keyboard(" ");
  button.focus();
  keyboard(" ", {}, "keyup");
  assert.equal(playback.muted, false);
  assert.deepEqual(nativeKeys, ["ArrowRight", " ", " "], "a gameplay key release still reaches the game after focus moves");
});

test("fullscreen without a music control pauses playback until controls are available", async () => {
  const { button, document, gameplay, key, playback } = page();
  key();
  gameplay(true);
  await flush();
  assert.equal(playback.paused, false);

  document.webkitFullscreenElement = { contains: () => false };
  fire(document, "webkitfullscreenchange");
  assert.equal(playback.paused, true);
  key();
  assert.equal(playback.starts, 1);

  document.webkitFullscreenElement = null;
  fire(document, "webkitfullscreenchange");
  await flush();
  assert.equal(playback.paused, false);
  assert.equal(playback.starts, 2);

  document.fullscreenElement = { contains: (element) => element === button };
  fire(document, "fullscreenchange");
  assert.equal(playback.paused, false);
  assert.equal(playback.starts, 2);
});


test("fullscreen requested on the native canvas presents the canvas and music control together", async () => {
  const requests = [];
  const presentation = {
    requestFullscreen(options) {
      requests.push({ target: this, options });
      return Promise.resolve();
    },
    webkitRequestFullscreen(keyboard) {
      requests.push({ target: this, keyboard });
    },
  };
  const { canvas } = page(new Map(), presentation);
  const options = { navigationUI: "hide" };
  await canvas.requestFullscreen(options);
  canvas.webkitRequestFullscreen(1);
  assert.deepEqual(requests, [
    { target: presentation, options },
    { target: presentation, keyboard: 1 },
  ]);
});
