import { createHash } from "node:crypto";

// Runs in the staged browser wrapper, shared by native and DOM resize paths.
function getRenderPixelRatio() {
  const dpr = window.devicePixelRatio;
  return Number.isFinite(dpr) && dpr > 0 ? Math.min(dpr, 1.5) : 1;
}

function rewrite(source, pattern, digest, replacement) {
  const matches = [...source.matchAll(pattern)];
  if (
    matches.length !== 1 ||
    createHash("sha256").update(matches[0][0]).digest("hex") !== digest
  ) {
    throw new Error(
      "Drive Mad rendering source changed; review the staging transform",
    );
  }
  return source.replace(pattern, replacement);
}

/** Apply Balanced rendering only to the reviewed source snapshot. */
export function adaptRendering(source) {
  let html = rewrite(
    source,
    /function resizeCanvas\(informC\) \{[\s\S]*?(?=\n          function stopContextMenu)/g,
    "a462e80db3827729ba6e6d8ba95a98910d6a323caf607106d6aae893515d5613",
    (resize) =>
      getRenderPixelRatio.toString() +
      "\n\n          " +
      resize
        .replace(
          "canvas.width = iw * window.devicePixelRatio;\n            canvas.height = ih * window.devicePixelRatio;",
          "const dpr = getRenderPixelRatio();\n            const width = Math.floor(iw * dpr);\n            const height = Math.floor(ih * dpr);\n            if (canvas.width !== width) canvas.width = width;\n            if (canvas.height !== height) canvas.height = height;",
        )
        .replace(
          "[canvas.width, canvas.height, window.devicePixelRatio]",
          "[canvas.width, canvas.height, dpr]",
        ),
  );
  html = rewrite(
    html,
    /function get_device_pixel_ratio\(\) \{[\s\S]*?\n          \}/g,
    "25e627cb94895a68f1dffd2ad47dff730be0fe5b8554435b2383e8ce1e487d0a",
    (lookup) =>
      lookup.replace(
        "return window.devicePixelRatio;",
        "return getRenderPixelRatio();",
      ),
  );
  html = rewrite(
    html,
    /document\.onfullscreenchange = function \(\) \{[\s\S]*?(?=\n                window.addEventListener)/g,
    "27844450f8aba0b08a92fbfb8d2ac6d9b7e58e2987e40860545a96b09b2b3b4f",
    "document.onfullscreenchange = function () {\n                  setTimeout(function () {\n                    resizeCanvas(true);\n                  }, 500);\n                };",
  );
  html = rewrite(
    html,
    /strategy.canvasResolutionScaleMode == 2 \? devicePixelRatio : 1/g,
    "d6479968884e06a88543822a12dda3110a9dd74b3b5aea30ecbef4762a20da03",
    "strategy.canvasResolutionScaleMode == 2 ? getRenderPixelRatio() : 1",
  );
  return rewrite(
    html,
    /function setCanvasElementSize\(target, width, height\) \{[\s\S]*?(?=\n          function registerRestoreOldStyle)/g,
    "a410858705d00e32c9a85afd005ef4adcbb3e0d7465f68131b1eda157b64c71b",
    (setter) =>
      setter
        .replace(
          "target.width = width;",
          "if (target.width !== width) target.width = width;",
        )
        .replace(
          "target.height = height;",
          "if (target.height !== height) target.height = height;",
        ),
  );
}
