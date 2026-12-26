# Pipeline reference: commands, setup, quirks

All paths are relative to `motion/remotion/` unless they start with `/`. Shell `cd` doesn't persist between calls in this environment, so prefix commands with `cd /home/user/hamletshortlets/motion/remotion &&`. Put scratch output (stills, contact sheets) in the session scratchpad, not the repo.

## Contents
1. Environment
2. Files that matter
3. Voice: Spitch
4. Voice: Kokoro (offline fallback)
5. Score and sound effects
6. Stills and contact sheets
7. Rendering
8. Captions files
8b. Finishing a render from another engine
9. Stills-only outputs (Instagram, flyers, carousels)
10. Troubleshooting

## 1. Environment

- **Chrome:** use the pre-installed headless shell at `/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`. Pass it with `REMOTION_BROWSER=…` (read by `render.sh`, `stills.mjs` and `splice-head.sh`) or `--browser-executable=…` for `npx remotion still`. If that exact folder isn't there, `ls /opt/pw-browsers` and use the matching `chrome-headless-shell`.
- **WebGL:** 3D needs `--gl=angle`. `render.sh` and `stills.mjs` already set it.
- **Harmless noise:** "Detected differing memory amounts", `THREE.Clock … deprecated`, `PCFSoftShadowMap has been removed`.
- **Render times:**
  - 2D films and explainers take several minutes.
  - A 50 s 3D film (the Hero film's lagoon world) takes about 40 minutes.
  - Always run renders in the background (`run_in_background: true`, timeout up to 7 200 000 ms) and wait for the notification instead of polling.
- **Disk:** renders write about 45 MB per minute of video. If you hit "no space left", delete scratch stills and stale `*.raw.mp4` files.
- **Git:** `out/` is gitignored, so add deliverables with `git add -f`. Commit source before long renders so nothing is lost if the container resets.

## 2. Files that matter

| File | Role |
|---|---|
| `scripts/scripts.json` | Every script: timing id → title, audience, cta, voices, lines |
| `src/vo/timings.ts` | Generated: per line `start`, `dur`, `file` and `words[{w,s,e}]`, plus `total`. Never edit by hand |
| `public/vo/<id>/NN.wav` | Voice lines |
| `public/audio/<id>-music.wav` | Score (required by `Soundtrack`) |
| `public/audio/sfx-*.wav` | Sound effects |
| `public/img/*.jpg` | The only photos to use |
| `src/Root.tsx` | Composition registry (`V` = 1080×1920 at 30 fps) |
| `scripts/stills.mjs` | Contact-sheet stills. Its `key` map links composition ids to timing ids |
| `scripts/render.sh` | Render + master |
| `scripts/splice-head.sh` | Re-render only the first N frames and splice them in |
| `scripts/revoice-in-place.py` | Swap single voice lines without moving anything else (Spitch, or Kokoro with `--kokoro=<model dir>`) |
| `scripts/splice-beats.mjs` | Redraw only the changed beats of a finished video, splice them in and re-mix the sound |
| `scripts/export-captions.ts` | `.srt` / `.vtt` export |
| `scripts/finish.py` | Sound, captions and master for a silent render from manim, Motion Canvas or HyperFrames (see section 8b) |
| `scripts/export-cues.ts` | The on-screen caption cues as JSON (used by `finish.py`) |
| `scripts/make-score.py` | Film scores + shared film sound effects |
| `scripts/make-audio-pro.py`, `make-audio.py` | Older scores for the campaign spots and explainers. Copy their patterns if you're editing those videos |
| `scripts/make-voice.py` | Legacy voice script without word timings. Don't use it for new work |

## 3. Voice: Spitch

The API is `https://api.spitch.app/v1`. Auth is `Authorization: Bearer proxy-injected`: the network proxy swaps in the real key, which is saved as a network secret for `api.spitch.app`. Never put a real key in a file, a command or the chat.

| Call | Use |
|---|---|
| `GET /balance` | Check credit before a batch (about 5–15 US cents per film) |
| `POST /speech` `{text, voice, language:"en", format:"wav", speed}` | One line of audio |
| `POST /transcriptions` multipart (`content`, `language=en`, `timestamp=word`) | Word timings; the response has `segments: [{text,start,end}]` |

`scripts/make-voice-spitch.py --only=<id>[,<id>] [--voice=<id>:<voice>]` does the whole job for each line:
1. synthesise;
2. trim the silence and polish (high-pass, de-ess, compress, EQ, −16 LUFS);
3. apply the optional `stretch` (pitch-safe `atempo`);
4. transcribe for word times;
5. lay the lines out with `lead`, `pause` and `tail`;
6. merge the result into `timings.ts`.

Don't run `polish-voice.sh` on Spitch output: it's already polished.

What to know about Spitch:
- **Voices:** English voices are lina, lucy, kani, remi, john, jude, henry and kingsley. House choices are Kani and Lucy. `--samples` writes a sample of each to `out/spitch-samples/` for auditioning.
- **Speed:** `speed` has little audible effect. Use `stretch` 0.78–0.9 on a line or film.
- **Word timings:** if the transcription returns a different number of words than the script, the script falls back to spreading the words proportionally. That's fine for captions, but cuts may be slightly off. Check that word-triggered cuts land in stills.
- **Spelling:** spell out what should be heard. "HAMLET" is spoken as "Hamlet" automatically; write numbers and currency as you want them read.
- **Errors:** 402 `insufficient_credits` means the user needs to top up. 401, 403, or a proxy "no rule allows host" means the secret is missing: call `request_credential` for `api.spitch.app`; never ask for the key in chat.

## 4. Voice: Kokoro (offline fallback)

Use Kokoro when Spitch is unavailable or the user doesn't want a paid voice. It's American or British English, so tell the user it won't sound Nigerian.

```bash
S=<scratchpad>/tts && mkdir -p "$S/v11" && python3 -m venv "$S/venv" && "$S/venv/bin/pip" install -q kokoro-onnx soundfile
curl -L -o "$S/v11/kokoro-v1.0.onnx"  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx
curl -L -o "$S/v11/voices-v1.0.bin"   https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin
cd /home/user/hamletshortlets/motion/remotion && "$S/venv/bin/python" -I scripts/make-voice-timed.py "$S/v11" --only=<id>
```

- **Model version:** use the **model-files-v1.1** release. Its model reports phoneme durations, which the script needs for word timings; v1.0 doesn't.
- **Voice and accent:** the script reads `voice` (for example af_heart or af_bella) and `lang` (en-us or en-gb) from `scripts.json`.
- **Polishing:** `make-voice-timed.py` already applies the broadcast chain. Don't run `polish-voice.sh` afterwards; running it twice stacks the processing.

## 5. Score and sound effects

`python3 scripts/make-score.py` regenerates every film score from the current timings, plus the shared film sound effects (rewind, glass, boom, page, door, typewriter).

**Adding a section.** Add an `if '<id>' in T:` section that:
- builds a `Bus(dur)`;
- adds instruments at times taken from `L[i]['start']` and `L[i]['words'][k]['s']`;
- applies `reverb`, a fade-out, and `write(...)` to `public/audio/<id>-music.wav`.

**Instruments:** `piano`, `pad`, `sub`, `boom`, `kick`, `shaker`, `clap`, `heartbeat`, `tick`, `riser` and `pluck`. Chord shapes come from `chord(root, MAJ9 | MIN9 | SUS …)`.

**Shaping:**
- Keep the bed sparse under speech: `Soundtrack` ducks the music under the voice automatically, but busy music still muddies it.
- Build energy across the proof lines and resolve on the call to action.
- Typical `musicGain` is 0.5–0.7.

## 6. Stills and contact sheets

```bash
cd /home/user/hamletshortlets/motion/remotion && REMOTION_BROWSER=<chrome> node scripts/stills.mjs <outdir> <CompId> [<CompId>…]
FRAMES=12,250,574 REMOTION_BROWSER=<chrome> node scripts/stills.mjs <outdir> <CompId>     # exact frames
ffmpeg -y -loglevel error -i <outdir>/<CompId>-%d.png -filter_complex "scale=270:480,tile=6x2" -frames:v 1 <outdir>/sheet.png
```

- By default you get one still per line, at 70% through it, plus the last frame.
- Stills are half scale. Read single stills at full size when judging text, water, reflections or fine detail.
- Frame for time *t* seconds = round(t × 30).

## 7. Rendering

```bash
cd /home/user/hamletshortlets/motion/remotion && REMOTION_BROWSER=<chrome> bash scripts/render.sh <CompId> out/<name>.mp4
```

**What `render.sh` does:** it renders with `--crf=17 --gl=angle` to `<name>.mp4.raw.mp4`. It then masters the audio (`alimiter`, `loudnorm` I=−14 TP=−2 LRA=9, 48 kHz AAC 192k, `+faststart`), deletes the raw file, and prints the duration and max volume.

**Naming:** `hamlet-film-NN-<slug>`, `hamlet-explainer-NN-<audience>`, `hamlet-guests-NN-…`, `hamlet-agents-NN-…`. Continue the numbering.

**Fixing only the opening:** `scripts/splice-head.sh <CompId> out/<name>.mp4 <frames>`. It keeps the existing audio.

**Fixing lines or labels anywhere else:** `revoice-in-place.py`, then `splice-beats.mjs` (see Step 6 in SKILL.md). Don't start two `splice-beats.mjs` or `stills.mjs` runs at the same moment: their bundles collide and one dies. Start the second about 25 seconds later, or pass all the jobs to one run.

## 8. Captions files

```bash
npx tsx scripts/export-captions.ts <timingId> out/captions/<mp4-basename> [untilLineIndex]
```

This uses the same cue builder as the on-screen captions (sentence and phrase chunks of at most about 34 characters). Export the whole thing for closed captions.

## 8b. Finishing a render from another engine

`python3 scripts/finish.py <timingId> <silent.mp4> <out.mp4> [--sfx=name@sec[:vol],…] [--music-gain=0.6] [--until=sec] [--skip=3,9] [--caption-top=1610] [--no-captions]`

It does four things:
- **Mix:** voice lines at their `start`, plus the score (`public/audio/<id>-music.wav`) ducked under the voice with the same curve as `<Soundtrack>`, plus any sound effects.
- **Captions:** burns the caption cues as ASS subtitles in Hanken Grotesk ExtraBold, with the active word in gold, in a navy box at y 1610. Fonts come from `motion/fonts/`.
- **Master:** limiter, −14 LUFS, −2 dBTP, AAC 192k.
- **Length:** everything runs from 0 to the video's own length, so a short test render gets the matching slice, with a short fade.

## 9. Stills-only outputs

Bundle once, then render each still:

```bash
npx remotion bundle --out-dir=<scratchpad>/bundle
npx remotion still <scratchpad>/bundle IGPost1 out/instagram/hamlet-ig-01.png --browser-executable=<chrome>
```

- **Instagram grid:** `IGPost1`–`IGPost9` (1080×1350).
- **December flyer:** `DecFeed`, `DecStory`, and `DecA4` with `--scale=2`.
- **Carousels:** `node scripts/render-carousels.mjs <bundle>`, which renders every slide of `src/social/carousels.ts` into `out/carousels/NN-<id>/`.

## 10. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| A 3D scene renders black or blank | `@react-three/postprocessing` `EffectComposer` renders nothing under Remotion. Keep `post={false}` (the default on `pro/studio` `Stage`) and fake bloom with `toneMapped={false}` emissive materials plus CSS vignette and grain |
| A reflector floor or water shows no reflection | drei `MeshReflectorMaterial` didn't produce reflections here. Mirror the world instead: render it again inside `<group position={[0, 2*waterY, 0]} scale={[1,-1,1]}>` under a semi-transparent `meshBasicMaterial` water plane |
| Water or floors look grey and washed out | Metal or low-roughness materials pick up the studio environment panels. Use `meshBasicMaterial` or `envMapIntensity` near 0 for big dark planes |
| Extruded text or logo is hollow when mirrored | Use a rotation instead of a negative scale on extrude geometry |
| A subject is off-screen in portrait | Horizontal field of view is about 0.56× the vertical. See the framing notes in `components.md` |
| Captions overlap the UI or fine print | Captions sit at about y 1560–1700. Move the UI up, or clamp fine print to y ≥ 1790 |
| Caption spacing breaks | Don't wrap `Captions` in a CSS `scale` |
| A film is too short | Add `pause`, `stretch`, `lead` or `tail` in `scripts.json` and re-voice. Don't pad picture time |
| A cut misses its word | The transcription word count may not match the script (proportional fallback). Nudge the offset in the scene, or reword the line |
| Duration in `Root.tsx` is stale | `durationInFrames={totalFrames(id)}` reads `timings.ts`, so re-voicing updates it. Re-bundle (restart stills or the render) after re-voicing |
