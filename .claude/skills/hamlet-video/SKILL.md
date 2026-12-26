---
name: hamlet-video
description: Create new HAMLET marketing videos from a brief, in code, with one of four engines in this repo - Remotion (motion/remotion, the default, including 3D), 3Blue1Brown's manim (motion/manim), Motion Canvas (motion/canvas) or HyperFrames (motion/hyperframes). Covers script, Nigerian-accented voice-over (Spitch, Kokoro offline), scored music, word-timed captions, the loudness-mastered render, .srt/.vtt files, social copy and delivery. Use this whenever the user wants a new HAMLET video built (reel, TikTok, film, explainer, ad, motion graphic, 3D brand film, "the next one", "video 9"), asks for one in manim, Motion Canvas or HyperFrames, or wants one of our own videos rebuilt from its source (rewrite lines, re-voice, redesign a shot). Also for Remotion stills such as Instagram posts, flyers and carousels. Not for editing an existing video file (trimming, cutdowns, reframing, adding captions or music to footage), which is the separate video editing skill.
---

# Creating HAMLET videos

**Scope: creation, not editing.** This skill builds videos from a brief, in code. Working on a video file that already exists is a different job with its own skill and editing library: cutting, trimming, cutdowns, reordering, reframing for another platform, adding captions, music or overlays to footage, and splicing. Hand those requests to the video editing skill. The overlap is our own Remotion videos: if a change means editing their source (the script, the voice, a scene), rebuild it here; if it can be done on the rendered file, it's an edit.

HAMLET (hamlet.rest) is a trusted shortlet marketplace in Lagos. Every video here is built in code, 1080×1920 at 30 fps. The voice is generated, the music is synthesised to the voice's timings, and the picture is cut to the exact words. That chain is why the videos feel intentional rather than stock: **the voice timings drive everything downstream**, whichever engine draws the picture. The pipeline always runs in this order:

```
script (scripts.json) → voice + word timings (timings.ts) → score (make-score.py)      [shared]
→ scenes in the chosen engine → preview stills → render (background)                     [per engine]
→ sound + captions + master (Remotion does it in render.sh; the others use finish.py)
→ QA → captions files + social copy → commit (force-add renders) → push → send            [shared]
```

If you change the script or re-voice, redo every step after it: the score and the cuts are keyed to the old timings.

The script, voice and score tools live in `motion/remotion/`, whatever the engine. Shell `cd` does not persist between calls here, so start each command with the `cd` it needs, such as `cd /home/user/hamletshortlets/motion/remotion &&`.

## Choosing the engine

All four render here and share the same script, voice, score, captions and claims rules. Pick by what the picture needs; if the user names an engine, use it.

| Engine | Where | Best for | Render speed here |
|---|---|---|---|
| **Remotion** (default) | `motion/remotion/` | Everything shipped so far: films, explainers, phone UI, photo-led spots, and 3D worlds (React Three Fiber) | 2D minutes; 3D about 40 min per 50 s |
| **manim** (3Blue1Brown's, `manimgl`) | `motion/manim/` | Precise, mathematical motion: money breakdowns, counters, bars and charts, shapes that morph into each other, the "3Blue1Brown" look | about real time |
| **Motion Canvas** | `motion/canvas/` | Procedural motion with real layout: cards, lists and step flows in flexbox, crisp kinetic type, tightly sequenced choreography | about real time |
| **HyperFrames** (HeyGen's HTML video framework; the user's fork is `4Buckscodes/hyperframes`) | `motion/hyperframes/` | Web-style design in HTML/CSS + GSAP, ready-made blocks from its catalog, and projects the user can open later in the HyperFrames app | about real time |

Steps 1–3 and 7 below apply to every engine. Steps 4–6 are written for Remotion; for the other three, follow `references/manim.md`, `references/motion-canvas.md` or `references/hyperframes.md` for scenes, preview and render, then finish with `scripts/finish.py` (sound, captions and master in one step) before QA.

## Before you write a word: the claims rules

HAMLET's credibility is the product, so a video that overclaims does more harm than no video. Read `references/brand-and-claims.md` before scripting. The non-negotiables:

- **No invented proof.** Don't invent stats, reviews, testimonials, ratings, listing counts or "thousands of guests". If something is shown as an example, label it ("Example", "A dramatisation", "Illustrative").
- **Owner money.** The guest service fee is added on top of the owner's agreed rate, not taken out of it, so owners keep their rate whole. Never promise "0% fees".
- **Agents.** Never state the agent's percentage. Say "commission", "credited for the stays they close" and "referral rewards". Wherever earnings come up, include the fine print: *"Commission and referral rewards apply to eligible, completed bookings under HAMLET's partner rules."*
- **Guests.** They request first and pay only when the host accepts. The standard house rules say no parties or events, so never invite either. USD/GBP prices are a guide; guests are charged in naira. The address and arrival guide unlock after a confirmed, paid booking.
- **Listings and Horatio.** Don't say every home is visited or verified: only the "Verified by HAMLET" badge means all four checks are done. After submission a listing is "submitted for review", never "live". Horatio drafts one property per brief and never invents facts.
- **The URL rule.** `hamlet.rest` is on screen for the whole video and spoken at least once (twice if over about 20 s). See `references/brand-and-claims.md`.
- **Calls to action.** Guests go to `hamlet.rest`. Owners, managers and agents go to `hamlet.rest/partners/apply`.

## Step 1 · Script

Add an entry to `scripts/scripts.json`. The key is the *timing id*, a camelCase name such as `filmHero` or `explainGuest`. Film-style entries look like this:

```json
"filmHero": {
  "title": "HAMLET: the standard", "audience": "Everyone", "cta": "hamlet.rest",
  "spitch_voice": "kani", "voice": "af_heart", "lang": "en-us", "speed": 1.0,
  "direction": "Signature anthem. Kani, unhurried and warm. Silence carries the turn.",
  "lead": 2.2, "tail": 4.2,
  "lines": [
    {"t": "Every evening, Lagos lights up.", "pause": 1.2, "stretch": 0.86},
    {"t": "Fact. On HAMLET, you pay only once the host says yes.", "pause": 0.5, "voice": "lucy"}
  ]
}
```

- **One line is one beat.** Each line becomes one visual scene, so write lines as shots. Long lines can still cut mid-line on a word (see Step 4).
- **`pause`** is the silence after a line. Silence is a tool: 1.2–1.7 s before a turn or a title makes it land.
- **`stretch`** (0.78–0.9) slows a line without changing pitch. It is the main lever for gravitas, because Spitch's own `speed` barely changes anything.
- **`voice`** on a line overrides the film's voice. Two voices work well for call-and-response formats such as myth/fact and question/answer.
- **`lead` and `tail`** set the seconds before the first line and after the last; the default tail is 2.8.
- **Pronunciation.** Write "HAMLET" in the script; the voice script speaks it as "Hamlet".
- **Length.** Aim for 40–60 s. Hook in the first 2 s. End on the call to action.

Show the user the script, and get their go-ahead before spending voice credits, unless they've already approved it or asked you to just make it.

## Step 2 · Voice and word timings

**Spitch is the primary voice** (Nigerian-accented English). It's a paid API: the key is saved as a network secret for `api.spitch.app`, and the proxy injects it, so the script sends `Bearer proxy-injected`.

- Never ask the user to paste a key.
- If a call fails with 401, 403 or "no rule allows host", use `request_credential` for that host.
- If it fails with 402 `insufficient_credits`, tell the user to top up.
- A whole film costs roughly 5–15 US cents. Check the balance first:

```bash
cd /home/user/hamletshortlets/motion/remotion && curl -s https://api.spitch.app/v1/balance -H "Authorization: Bearer proxy-injected"
python3 -I scripts/make-voice-spitch.py --only=filmHero          # writes public/vo/filmHero/NN.wav + timings
python3 -I scripts/make-voice-spitch.py --only=filmHero --redo=filmHero:3+7   # re-voice only lines 3 and 7 (from 0); keep and re-time the rest
python3 -I scripts/make-voice-spitch.py --samples                # audition every English voice (out/spitch-samples/)
```

**Choosing voices.** The house voices are **Kani** (warm, assured; anthems, answers, closes) and **Lucy** (bright; hooks, questions, myths). Other English voices: lina, remi, john, jude, henry, kingsley. The user chose these by ear, so keep to them unless asked.

**Fallback.** Use Kokoro offline if Spitch is unavailable or the user declines it. See `references/pipeline.md` for setup. Kokoro voices sound less Nigerian; say so.

**After voicing, listen by transcript.** Spitch sometimes swallows a word or says another one ("better desk" came out as "better deaths"). Send each new line back to `/transcriptions` and compare it with the script. Reword a line that loses a word, then `--redo` just that line. If only the pronunciation is off, add `"say"` to the line: the voice reads it, while captions keep `"t"`.

**Then check the timings.** Open `src/vo/timings.ts`: every line of the timing id should have `words` (per-word `s`/`e` in seconds, relative to the line's start) and a sensible `total`. Don't edit `timings.ts` by hand; it's regenerated from `scripts.json`. If the total is too short, add pauses, stretch or `lead`/`tail` and re-voice.

## Step 3 · Music and sound effects

The music is synthesised in numpy to the voice timings: a new section in `scripts/make-score.py`, guarded by `if '<id>' in T:`, writing `public/audio/<id>-music.wav`. `Soundtrack` needs that file to exist.

Copy the nearest existing section as a starting point (Story, Money, Myths, Glow, Brand, Checklist, QA or Hero) and place the hits on the line starts and word times. Typical placements:
- a chord on the turn;
- a kick and pulse building under the proof lines;
- riser → boom on the key word;
- a swell under the title.

Run it with `python3 scripts/make-score.py`; it rewrites every score from the current timings.

Sound effects are files in `public/audio/sfx-*.wav`: boom, buzz, chime, clink, ding, door, glass, impact, land, lock, notify, page, pop, rewind, riser, spark, stamp, swoosh, tap, thud, typewriter, whoosh. Use them sparingly, at 0.2–0.5 volume, aligned to picture events.

## Step 4 · Scenes (Remotion)

For manim, Motion Canvas or HyperFrames, see that engine's reference file instead of Steps 4–6.

Make one component file per video in the right folder:
- `src/film/` for 60 s films;
- `src/explain/` for explainers;
- `src/videos/` for campaign spots.

The skeleton:

```tsx
const VID = "filmHero";
export const HeroFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;   // absolute time, aligned with each beat
  const sfx: Sfx[] = [{ at: at(4, 0.4), name: "riser", vol: 0.25 }];
  return (
    <AbsoluteFill style={{ background: "#05070c" }}>
      <Beats vid={VID}>{[<S0 />, <S1 />, /* one scene per line */]}</Beats>
      <Captions vid={VID} until={L[L.length - 1].start - 0.12} skip={[/* lines shown as on-screen titles */]} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.6} />
    </AbsoluteFill>
  );
};
```

**Timing inside a scene.** `Beats` gives line *i* a `Sequence` from `start − 0.12` until the next line's `start − 0.12`. Inside a scene, `useSec()` is seconds since that beat began.

**Cutting on a word.** Find the word in `lines(VID)[i].words` and add 0.12 to its `s` to get scene time; cut about 0.2 s before the word so the picture leads the voice. That's how one long line becomes several shots.

**Animating.** Animate with `seg(t, start, dur, E.out)` and `clamp` from `src/anim.ts`. Never use CSS transitions or anything time-based outside the frame: Remotion renders frames independently.

**Captions.** The `Captions` component draws word-timed captions at y≈1610 with the active word in gold.
- Keep key picture elements out of the band from 1560 to 1790.
- Put fine print at or below 1790.
- When a line appears as a big on-screen title, add its index to `skip` so it isn't shown twice.
- Stop captions (`until`) before the end card.

**Building blocks.** Reuse what exists before writing new ones; `references/components.md` lists them:
- `src/film/kit.tsx`: Stage, Reveal, Stamp, Device3D, Plate, Counter, FilmEnd and GoldButton for the cinematic 2D look.
- `src/kit/kit.tsx`: Photo, Phone, Card and EndCard.
- `src/pro/` (3D): Stage/Studio, Gold, Mark, Coin, Pin, Shield, Trail, Tower and cityPlan.

**Making 3D look good.** It reads as cinematic when it's *one persistent world filmed from many angles*: a time-of-day shift, a few strong light sources, reflections, slow camera moves. Separate objects floating on black don't get there. Read the 3D section of `references/components.md` first; it covers the portrait-framing maths and the things that silently render blank here.

**Photos.** Use only photos already in `public/img/`. Don't pull images from the web: `docs/nigerian-interior-photo-sourcing.md` lists none as cleared for reuse. Don't imply a sample photo is a specific partner's property.

## Step 5 · Register and preview (Remotion)

1. Add the composition in `src/Root.tsx` inside the right `<Folder>`:
   `<Composition id="HeroFilm" component={HeroFilm} {...V} durationInFrames={totalFrames("filmHero")} />`
2. Add the composition id → timing id pair to the `key` map in `scripts/stills.mjs`.
3. Typecheck with `npx tsc --noEmit`, which prints nothing when clean.
4. Render stills and look at them before any full render. A full render takes minutes (2D) to most of an hour (3D), and stills catch almost every problem:

```bash
cd /home/user/hamletshortlets/motion/remotion && REMOTION_BROWSER=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell node scripts/stills.mjs <scratchpad>/stills HeroFilm
#   one still per line (at 70% through it) + the last frame; PER_LINE=3 for early, middle and late; FRAMES=12,250,574 for exact frames; SCALE=0.3 for quick sheets
ffmpeg -y -loglevel error -i <scratchpad>/stills/HeroFilm-%d.png -filter_complex "scale=270:480,tile=6x2" -frames:v 1 <scratchpad>/stills/sheet.png
```

Read the contact sheet. Check that:
- titles don't collide with the subject;
- captions are readable over the background;
- nothing important is cut off at the edges;
- cuts land on the right words;
- 3D scenes aren't blank, grey or washed out;
- fine print doesn't overlap UI.

Fix, re-check, and commit the source before rendering.

## Step 6 · Render, then QA (Remotion)

Run the render in the background (`run_in_background: true`, timeout up to 7200000 ms). You're notified when it finishes, so don't poll.

```bash
cd /home/user/hamletshortlets/motion/remotion && REMOTION_BROWSER=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell bash scripts/render.sh HeroFilm out/hamlet-film-08-the-standard.mp4
```

`render.sh` renders with `--gl=angle --crf=17`, then masters the audio (limiter, −14 LUFS, −2 dBTP, AAC 192k, faststart) and prints the duration and peak. Name outputs `out/hamlet-<series>-NN-<slug>.mp4`, numbered after the last one in `out/`.

Then run the QA script. It makes a contact sheet from the actual MP4 and reports duration, peak and loudness:

```bash
bash /home/user/hamletshortlets/.claude/skills/hamlet-video/scripts/qa.sh out/hamlet-film-08-the-standard.mp4 <scratchpad>/qa
```

Look at the sheet; transitions are where problems hide, so add timestamps around cuts (`qa.sh <mp4> <dir> 39.5 40.4 41.0`). The peak should be about −2 dB. Duration should match `total` in `timings.ts`.

If only the opening needs fixing, `scripts/splice-head.sh <CompId> <mp4> <frames>` re-renders just the first N frames.

**Changing only the sound** (music level, a sound effect, the mix)? `scripts/reaudio.sh <CompId> <mp4>` swaps the audio and copies the picture untouched, in seconds.

**Correcting a line or a label in a finished video?** Don't re-render it all. Edit `scripts.json` and the scene, then:

1. `scripts/revoice-in-place.py <timingId>:<line>` records only that line, in the video's own voice, and makes it fit the old slot. Nothing else moves. If it says TOO LONG, shorten the text.
2. `scripts/splice-beats.mjs <CompId>:<timingId>:<mp4>:<beat>+<beat>` redraws only those beats, joins them into the MP4 and re-mixes the sound, in about a minute for 2D. It leaves the file alone if the frames at a join don't match the original.
3. Re-export the captions files, and fix the same wording in the social copy.

After `make-voice-spitch.py --redo`, which moves later lines, render in full instead.

**Check the finished mix by ear, or by transcript.** Cut each voice line out of the MP4 and send it to Spitch's `/transcriptions` (whole films time out). Accent spellings are fine. A wrong *word* usually means a sound effect or the music is sitting on it: an impact on "get a set" made it sound rude. Move the effect off the word.

**The other engines** render silent video. Add the sound and captions with the shared finishing step, which lays in the voice lines, the ducked score and any sound effects, burns in the same word-highlighted captions as Remotion's, and masters to −14 LUFS:

```bash
cd /home/user/hamletshortlets/motion/remotion && python3 scripts/finish.py <timingId> <silent.mp4> <out.mp4> --sfx=riser@17.4:0.25,glass@17.5:0.3 --until=44.1 --skip=3,9
```

Then run the same `qa.sh` on the result.

## Step 7 · Captions files, copy, delivery

1. **Caption files:** `npx tsx scripts/export-captions.ts <timingId> out/captions/<same-name-as-mp4>` writes `.srt` and `.vtt` with every spoken line. Leave out `until`/`skip` here: closed captions should be complete.
2. **Docs:** add the script, shot list and platform captions to the matching doc in `motion/`: `VIDEO-PLAN-60S.md` (films), `EXPLAINERS.md`, `SOCIAL-CAPTIONS.md`, `GUEST-SCRIPTS.md` or `CAMPAIGN.md`.
   - Write captions for Instagram/TikTok (with hashtags), X, LinkedIn and WhatsApp Status, following the claims rules. The fine print goes wherever earnings are mentioned.
3. **Commit and push:** render folders are gitignored (`motion/remotion/out/`, `motion/manim/out/`, `motion/canvas/output/`, `motion/hyperframes/renders/`). Copy each finished video to `motion/remotion/out/` under the series name and add it with `git add -f`, so every delivered video lives in one place. Push to the session's working branch only.
4. **Send:** use `SendUserFile` with the MP4. Then give the user a short summary: what's in it shot by shot, the voice, the duration, the checks you ran, and where the copy lives.

## Rebuilding one of our videos from source

Use this when the change lives in the source: a rewritten line, a new voice, a redesigned shot. Pure file-level changes (a cutdown, a crop, new subtitles, a music swap on the finished file) belong to the video editing skill.

Find its timing id in `scripts.json` and its composition in `Root.tsx`. After any voice change, run Step 2 → `make-score.py` → stills → render. Scenes read word times at render time, so cuts follow the new voice automatically; still, check them in stills, because a different read can move a word a long way.

## Where to look next

- `references/brand-and-claims.md`: product facts, claims rules with the reasoning behind them, calls to action, palette, type, tone.
- `references/pipeline.md`: every command in detail, Kokoro setup, environment quirks, troubleshooting.
- `references/components.md`: the Remotion kit APIs, existing videos to copy from by format, and the 3D craft notes.
- `references/manim.md`, `references/motion-canvas.md`, `references/hyperframes.md`: setup, timing helpers, render commands and gotchas for each of the other engines, each with a working HAMLET demo to copy.
