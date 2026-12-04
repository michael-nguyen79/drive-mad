# Task 3 review fix

The native GLFW capture listener canceled Tab at window level. The native SDL document handlers canceled the browser defaults that normally activate a focused button with Enter or Space.

The controller now installs before the native listeners and handles Tab between the canvas and music button. Forward Tab from the music button uses the browser's normal focus navigation. Enter and Space activate the music button once per press. The controller tracks keys pressed on the button so a gameplay key released after focus moves still reaches the game.

- Before the fix, `node --test --test-name-pattern='Tab reaches|focused music control' .funnygames/reskin-audio.test.mjs` recorded two assertion failures. Tab left focus on the canvas, and Enter left music enabled.
- A local Chromium check against the Balanced native game reproduced Tab leaving focus on the canvas. After the fix, `node /tmp/drive-mad-audio-keyboard-check.mjs` passed with trusted Tab, Enter, repeated Space, Shift+Tab and focus moving forward to the containing page. GLFW state confirmed ArrowRight keydown and keyup as well as Space release after focus moved. The same run passed native pause and menu resume, visibility handling, loop rollover, pointer mute and preference persistence.
- `node --test .funnygames/{build,native-content,rendering,reskin-audio,stage-assets}.test.mjs` passed all 48 tests. The full glob run on the shared worktree included two art tests in development whose production modules were still absent.

## Fullscreen follow-up

The Chromium regression reproduced the issue. The windowed button received a hit at its center, while the fullscreen canvas received the same hit. The popover experiment did not resolve hit testing on the fullscreen canvas, and a control placed inside the canvas fallback subtree had no render box.

The music button now sits inside the existing canvas container. Standard and prefixed fullscreen requests made through the canvas present that container. The Emscripten strategy continues to measure and resize the original canvas. Playback pauses when a fullscreen element excludes the control and resumes after that state ends.

- Before the fix, the actual Chromium fullscreen probe failed its hit-target assertion. The unit regressions failed when a fullscreen target excluded the control and when native request methods still targeted the canvas.
- All 59 tests passed with `node --test .funnygames/*.test.mjs`.
- The Balanced native browser harness passed with both `node /tmp/drive-mad-audio-fullscreen-check.mjs` and `node /tmp/drive-mad-audio-fullscreen-check.mjs --webkit`. Both the direct browser request and the Emscripten strategy passed hit testing, mouse and keyboard mute and unmute, focus return to canvas, and rendering diagnostics on entry and exit. The canvas retained its capped 1.5 pixel ratio and correct backing dimensions. Pause and resume through the native menu, loop rollover, visibility handling and mute persistence also passed.
