# Motion Canvas

Motion Canvas (motion-canvas.io, `motion-canvas/motion-canvas`, version 3.17.2) is a TypeScript library for procedural animation. It has generator-based choreography (`all`, `sequence`, `chain`, `waitFor`) and a flexbox layout engine for nodes. Its editor runs in the browser, and we drive that editor headlessly to render.

Working demo to copy: `motion/canvas/src/scenes/mythsDemo.tsx`, the opening of "Five myths" (a myth card that flips to a fact, with a step flow) timed to the `filmMyths` voice.

## Contents
1. Setup
2. Project layout and helpers
3. Writing a scene
4. Render, finish, QA
5. Gotchas

## 1. Setup

```bash
cd /home/user/hamletshortlets/motion/canvas && npm install --loglevel=error
```

The source for reference, docs and examples is at `/home/user/motion-canvas/motion-canvas`. If it's missing, use `add_repo` for `motion-canvas/motion-canvas` (read access), then do a shallow clone there.

## 2. Project layout and helpers

| Path | What it is |
|---|---|
| `src/projects/<name>.ts` | One project per video: `makeProject({scenes: [scene]})` |
| `src/projects/<name>.meta` | Render settings. **Copy `myths-demo.meta`**: it holds 1080×1920, 30 fps, the night background, and the ffmpeg exporter with audio off. A missing meta is created with defaults, which are the wrong size |
| `src/scenes/<scene>.tsx` | `makeScene2D(function* (view) {…})` |
| `src/hamlet.ts` | Palette `C`, fonts `SERIF` ('Newsreader') and `SANS` ('Hanken'), and timing helpers. Importing it also loads the brand fonts |
| `scripts/render.mjs` | Headless render |
| `output/<name>.mp4` | Renders (gitignored) |

**Timing helpers in `hamlet.ts`:**
- `beat(vid, i, d)`: when beat *i* starts.
- `word(vid, i, 'word')`: the absolute time a word is spoken.
- `until(t)`: a generator that waits until absolute scene time `t`; use it as `yield* until(word(VID, 2, 'request'))`.
- `lines(vid)` and `total(vid)`.

These read `../remotion/src/vo/timings.ts` directly (Vite is allowed to serve `..`). Keep one scene per video, so scene time equals video time.

**Coordinates:** the canvas is 1080×1920 with (0,0) at the centre and **y pointing down**. Captions are burned around y = 650–800, so keep content above y ≈ 560.

## 3. Writing a scene

```tsx
import {Rect, Txt, makeScene2D} from '@motion-canvas/2d';
import {all, createRef, easeOutCubic} from '@motion-canvas/core';
import {C, SANS, SERIF, beat, until, word} from '../hamlet';
const VID = 'filmMyths';

export default makeScene2D(function* (view) {
  view.fill(C.night);
  const title = createRef<Txt>();
  view.add(<Txt ref={title} text="5" fontFamily={SERIF} fontSize={420} fill={C.gold} opacity={0} />);
  yield* until(word(VID, 0, 'five') - 0.1);
  yield* all(title().opacity(1, 0.5), title().y(-400, 0.7, easeOutCubic));
  // … one block per voice line …
  yield* until(total(VID));   // the scene's length is where the generator ends
});
```

- **Layout:** use `layout`, `direction`, `gap` and `padding` on `Rect`/`Layout` for cards and lists, rather than placing everything by hand. `createRefArray` handles repeated items, such as steps in a flow.
- **Order of events:** follow what's said, but keep the flow truthful. In the demo, "pay" is spoken before "host says yes", yet the Pay step lights after "yes", because that's the real order.

## 4. Render, finish, QA

```bash
cd /home/user/hamletshortlets/motion/canvas && node scripts/render.mjs <name>          # → output/<name>.mp4, silent
cd /home/user/hamletshortlets/motion/remotion && python3 scripts/finish.py <timingId> ../canvas/output/<name>.mp4 ../canvas/output/<name>-final.mp4
bash /home/user/hamletshortlets/.claude/skills/hamlet-video/scripts/qa.sh ../canvas/output/<name>-final.mp4 <scratchpad>/qa
```

**What `render.mjs` does:**
1. Starts the Vite dev server.
2. Opens the editor at `/src/projects/<name>` in the pre-installed Chromium.
3. Waits for the brand fonts to load.
4. Clicks **Render** and waits for it to finish.

A 12.6 s demo takes about 10 s. Typecheck with `npx tsc --noEmit -p .`.

To preview a frame, there's no stills script; render with a short `STOP`, or check frames of the render with `qa.sh`.

## 5. Gotchas (each one cost a failed run)

- **`motionCanvas is not a function`:** the vite plugin and the ffmpeg plugin are CommonJS, so under `"type": "module"` the function is on `.default`. `vite.config.ts` already unwraps it.
- **`Cannot find module '@tailwindcss/postcss'`:** Vite walked up to the website's `postcss.config.mjs` at the repo root. `css: {postcss: {}}` in the config stops it.
- **404 at `/<name>`:** the editor serves projects at their path without the extension, `/src/projects/<name>`. The output file is `output/<name>.mp4`, or `output/src/projects/<name>.mp4` if the meta has no `name`; `render.mjs` checks both.
- **`#render` never becomes visible:** the Video Settings panel collapses in small windows. `render.mjs` uses a 1400×900 viewport.
- **Blocked requests are harmless:** the editor's requests to `registry.npmjs.org` (a version check) and `unpkg.com` (a code-highlight stylesheet) are blocked here, and nothing depends on them.
- **Audio:** the exporter runs with `includeAudio: false`, because sound comes from `finish.py`. If you ever attach audio to the project instead, turn on include audio in the meta.
