# HyperFrames

HyperFrames (HeyGen, `heygen-com/hyperframes`) renders video from HTML. A composition is an HTML page whose DOM declares timing with `data-*` attributes and whose motion is a seekable GSAP timeline. The user's fork is `4Buckscodes/hyperframes`; they intend to build on it. Here we use the published CLI, pinned to **0.10.39** in `motion/hyperframes/package.json`. The fork was last synced at CLI 0.8.58, so check with the user before relying on a newer feature that matters.

Working demo to copy: `motion/hyperframes/brand-demo/`, the opening of "Lagos, verified" timed to the `filmBrand` voice. It goes headline word by word, then a flood of listing cards, then "Which ones are real?", then one home stamped VISITED.

## Contents
1. Setup
2. A HAMLET project
3. The composition contract (the parts that bite)
4. Check, render, finish, QA
5. HyperFrames' own skills and tools

## 1. Setup

```bash
cd /home/user/hamletshortlets/motion/hyperframes && npm install --loglevel=error
export DO_NOT_TRACK=1 HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_SKIP_SKILLS=1 \
  HYPERFRAMES_BROWSER_PATH=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell
```

Set those variables for every `npx hyperframes` command:
- **`HYPERFRAMES_SKIP_SKILLS`** stops `init` from installing its skills globally into `~/.claude/skills`. That's the user's call, not ours.
- **The telemetry variables** keep usage reporting off.
- **`HYPERFRAMES_BROWSER_PATH`** points at the pre-installed Chrome headless shell.

## 2. A HAMLET project

```bash
cd /home/user/hamletshortlets/motion/hyperframes && npx hyperframes init <name> --example blank --resolution portrait --non-interactive --skip-skills
node scripts/setup.mjs <name> <timingId>      # copies GSAP + brand fonts into <name>/assets/, writes assets/timings.js
```

**Why `setup.mjs` exists:**
- The template loads GSAP from a CDN, which isn't reachable here and shouldn't be relied on at render time. Load `assets/gsap.min.js` instead.
- It writes `window.HAMLET_TIMINGS[<timingId>] = {total, lines:[{text,start,dur,words}]}`.
- Re-run it after every re-voice. `assets/` is generated and gitignored.

Copy the `<head>` and timing helpers from `brand-demo/index.html`:
- the `@font-face` rules for `Newsreader` and `Hanken`;
- the palette as CSS variables;
- the timing helpers:

```js
const L = window.HAMLET_TIMINGS.filmBrand.lines;
const beat = (i, d = 0) => L[i].start - 0.12 + d;
const word = (i, w) => { const x = (L[i].words || []).find((x) => x.w.toLowerCase().replace(/[^\w']/g, "").startsWith(w)); return L[i].start + (x ? x.s : 0); };
tl.fromTo("#l0 span:nth-child(1)", {opacity: 0, filter: "blur(14px)"}, {opacity: 1, filter: "blur(0px)", duration: 0.7}, word(0, "lagos") - 0.08);
```

Set the root's `data-duration` to the timing's `total`, or to your stop time for a test. Keep content above y ≈ 1560, because the captions are burned in later.

## 3. The composition contract (the parts that bite)

The full contract lives in HyperFrames' own `hyperframes-core` skill; see section 5. The essentials:

- **The root:** `<div id="root" data-composition-id="main" data-start="0" data-duration="…" data-width="1080" data-height="1920">` sits directly in `<body>` for a standalone `index.html`, with no `<template>`. Size it with CSS `100%`, not hard-coded pixels.
- **Timed elements** have `data-start` and a duration, plus `class="clip"`. The demo uses one full-length `#stage` clip and animates its children with GSAP.
- **One paused timeline:** exactly one `gsap.timeline({paused: true})`, registered as `window.__timelines["main"]`, with the key matching the composition id.
- **Determinism:** no `Math.random()` (use a seeded generator, as the demo does), no `Date.now()`, no network.
- **Transforms:** don't give an element a CSS `transform` that GSAP also tweens. Set the start state in `fromTo`.
- **Headline weight:** `h1` defaults to bold. Set `font-weight: 400` on serif headlines, because Newsreader at 700 isn't the house look.

## 4. Check, render, finish, QA

```bash
cd /home/user/hamletshortlets/motion/hyperframes/<name> && npx hyperframes check          # lint + runtime + layout + contrast + craft
npx hyperframes snapshot --at 1.4,4.2,6.9                                                  # PNGs + contact-sheet.jpg in .hyperframes/artifacts/snapshots/<id>/
npx hyperframes render --quality looks --output ../renders/<name>.mp4                       # silent; ~real time
cd /home/user/hamletshortlets/motion/remotion && python3 scripts/finish.py <timingId> ../hyperframes/renders/<name>.mp4 ../hyperframes/renders/<name>-final.mp4
bash /home/user/hamletshortlets/.claude/skills/hamlet-video/scripts/qa.sh ../hyperframes/renders/<name>-final.mp4 <scratchpad>/qa
```

**`check` warnings worth acting on:**
- `outside_safe_zone`: text under TikTok, Reels or Shorts UI. Shrink the text or move it in.
- `first_frame_empty`: the first frame is the thumbnail, so put something on screen at 0 s.
- `line_unread`: a closing line isn't held long enough.

Use `--quality draft` while iterating and `delivery` for final masters. The render summary's second line should say `beginframe capture`.

## 5. HyperFrames' own skills and tools

- **Its skills are in the fork's `skills/` folder:** `hyperframes`, `hyperframes-core`, `hyperframes-cli`, `hyperframes-animation`, `hyperframes-audio`, `hyperframes-registry`, `media-use`, `embedded-captions`, `talking-head-recut` and more. Clone the fork read-only to read them (`add_repo` for `4Buckscodes/hyperframes`, then a shallow clone to `/home/user/4buckscodes/hyperframes`). They aren't installed as skills here, so read the relevant `SKILL.md` and references directly.
- **The catalog:** `npx hyperframes catalog --query "<the move, in plain English>"` searches ready-made blocks locally; `npx hyperframes add <name>` installs one as editable source. Look there before hand-building a named effect.
- **Editing work:** HyperFrames also edits existing footage (overlays, captions, recuts). That belongs to the user's separate video editing skill, not this one.
- **The HeyGen MCP:** in this coding environment, its `compose`/`render` tools are disabled and point back to the local CLI. Its `video_edits_*` tools are for effects on the user's own clip; use them only when the user asks for that.
