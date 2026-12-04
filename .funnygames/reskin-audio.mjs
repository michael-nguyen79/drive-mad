import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const skin = new URL("./skin/audio/", import.meta.url);
const musicPath = "audio/level-1.mp3";

function provenance() {
  return JSON.parse(readFileSync(new URL("sources.json", skin), "utf8"));
}

function readRecording({ file, sha256 }) {
  const bytes = readFileSync(new URL(file, skin));
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
    throw new Error("Drive Mad audio checksum mismatch: " + file);
  }
  return bytes;
}

export function audioReplacements() {
  return new Map(provenance().sounds.map((sound) => [sound.virtualPath, readRecording(sound)]));
}

export function audioWebAssets() {
  return new Map([[musicPath, readRecording(provenance().music)]]);
}

// Serialized into the staged HTML. The shell reports the native gameplay
// boundary and this player alone owns the browser music and preference state.
function installMusic() {
  const player = document.getElementById("funnygames-music");
  const button = document.getElementById("funnygames-music-toggle");
  const canvas = document.getElementById("canvas");
  const presentation = document.getElementById("canvas_border");
  const preference = "funnygames.drive-mad.music-muted";
  const activationKeys = new Set();
  let active = false;
  let pageShown = true;
  let fullscreenWithoutControl = false;
  let needsGesture = true;
  let pending = false;
  let pauseRevision = 0;
  let muted = false;

  try {
    muted = localStorage.getItem(preference) === "true";
  } catch {}

  function syncPlayback() {
    if (!active || !pageShown || document.hidden || muted || fullscreenWithoutControl) {
      if (!player.paused) {
        pauseRevision++;
        player.pause();
      }
      return;
    }
    if (needsGesture || pending || !player.paused) return;

    const revision = pauseRevision;
    pending = true;
    player.play().catch(() => {
      // A play interrupted by our own pause can resume immediately. A
      // browser policy rejection waits for another trusted gesture.
      if (revision === pauseRevision) needsGesture = true;
    }).finally(() => {
      pending = false;
      if (revision !== pauseRevision) syncPlayback();
    });
  }

  function showPreference() {
    player.muted = muted;
    button.textContent = muted ? "Music off" : "Music on";
    button.setAttribute("aria-pressed", String(!muted));
  }

  function syncFullscreenControl() {
    const fullscreen = document.fullscreenElement || document.webkitFullscreenElement;
    fullscreenWithoutControl = Boolean(fullscreen && !fullscreen.contains(button));
    syncPlayback();
  }

  // Both direct requests and the Emscripten strategy call the canvas instance.
  // Present the existing container while the strategy still measures and
  // resizes the original canvas.
  for (const method of ["requestFullscreen", "webkitRequestFullscreen"]) {
    if (typeof presentation?.[method] === "function" && typeof canvas[method] === "function") {
      canvas[method] = presentation[method].bind(presentation);
    }
  }

  function observeGesture(event) {
    if (!event.isTrusted || button.contains(event.target)) return;
    needsGesture = false;
    syncPlayback();
  }

  function toggleMusic() {
    muted = !muted;
    needsGesture = false;
    try {
      localStorage.setItem(preference, String(muted));
    } catch {}
    showPreference();
    syncPlayback();
  }

  // GLFW listens on window in capture and SDL cancels key defaults on document.
  // Handle the control's keys before those listeners and let gameplay keep the rest.
  function handleControlKey(event) {
    if (!event.isTrusted) return;
    const { key, target, type } = event;
    if (activationKeys.has(key)) {
      if (type === "keyup") activationKeys.delete(key);
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (type !== "keydown" || event.altKey || event.ctrlKey || event.metaKey) return;
    if (key === "Tab" && [canvas, button, document.body].includes(target)) {
      event.stopImmediatePropagation();
      if (target === canvas && !event.shiftKey) {
        event.preventDefault();
        button.focus();
      } else if (target === button && event.shiftKey) {
        event.preventDefault();
        canvas.focus();
      }
      return;
    }
    if (target !== button || event.repeat || (key !== "Enter" && key !== " ")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    activationKeys.add(key);
    toggleMusic();
  }

  for (const type of ["keydown", "keypress", "keyup"]) {
    window.addEventListener(type, handleControlKey, true);
  }
  window.addEventListener("blur", () => activationKeys.clear());
  button.addEventListener("click", (event) => {
    if (event.isTrusted) toggleMusic();
  });
  document.addEventListener("pointerup", observeGesture, { capture: true, passive: true });
  document.addEventListener("keydown", (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key === "Escape") return;
    observeGesture(event);
  }, { capture: true, passive: true });
  document.addEventListener("funnygames-gameplay", (event) => {
    active = event.detail;
    syncPlayback();
  });
  document.addEventListener("visibilitychange", syncPlayback);
  document.addEventListener("fullscreenchange", syncFullscreenControl);
  document.addEventListener("webkitfullscreenchange", syncFullscreenControl);
  window.addEventListener("pagehide", () => {
    pageShown = false;
    syncPlayback();
  });
  window.addEventListener("pageshow", () => {
    pageShown = true;
    syncPlayback();
  });
  showPreference();
}

export function adaptAudioHtml(html) {
  const controller = '<script id="funnygames-music-controller">';
  if (html.includes(controller)) return html;

  for (const [event, stopped] of [["Stop", true], ["Start", false]]) {
    // Preserve the native transition guard and surface the state it reports.
    const state = `pokiStopped = ${stopped};`;
    const bridge = [
      `function pokiEnsure${event}() {`,
      `            if (${stopped ? "!" : ""}pokiStopped) {`,
      `              ${state}`,
      "            }",
      "          }",
    ].join("\n");
    if (html.indexOf(bridge) < 0 || html.indexOf(bridge) !== html.lastIndexOf(bridge)) {
      throw new Error("Drive Mad native gameplay signal changed: " + event);
    }
    html = html.replace(bridge, bridge.replace(
      state,
      state + `\n              document.dispatchEvent(new CustomEvent("funnygames-gameplay", { detail: ${!stopped} }));`,
    ));
  }
  const webview = '          <div id="webview_content"></div>\n';
  const shell = '        <script type="text/javascript">\n          var pokiDebug = false;';
  const anchor = webview + "        </div>\n" + shell;
  if (html.indexOf(anchor) < 0 || html.indexOf(anchor) !== html.lastIndexOf(anchor)) {
    throw new Error("Drive Mad audio control needs the gameplay shell");
  }
  return html.replace(anchor, webview + `
          <button id="funnygames-music-toggle" type="button" aria-label="Music" aria-pressed="true">Music on</button>
        </div>
    <style>
      #funnygames-music-toggle {
        position: fixed;
        left: 50%;
        bottom: max(8px, env(safe-area-inset-bottom));
        transform: translateX(-50%);
        z-index: 20;
        border: 1px solid #fff8;
        border-radius: 999px;
        background: #202936;
        color: #fff;
        padding: 8px 12px;
        font: 600 13px/1.2 system-ui, sans-serif;
        cursor: pointer;
      }
      #funnygames-music-toggle:focus-visible {
        outline: 2px solid #fff;
        outline-offset: 2px;
      }
    </style>
    <audio id="funnygames-music" src="${musicPath}" preload="none" loop hidden></audio>
    ${controller}(${installMusic.toString()})();</script>
` + shell);
}
