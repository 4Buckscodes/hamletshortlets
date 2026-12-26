# Components, templates and 3D craft

## Contents
1. Start from the nearest existing video
2. Timing and audio helpers (`src/kit/kit.tsx`, `src/anim.ts`)
3. Captions (`src/kit/captions.tsx`, `src/kit/cues.ts`)
4. The cinematic 2D kit (`src/film/kit.tsx`)
5. The 3D kit (`src/pro/*`, `src/three/kit3d.tsx`)
6. 3D craft notes: what makes it look expensive, and what silently breaks

## 1. Start from the nearest existing video

Copy the closest one and change it. These have all been reviewed and delivered, so their layouts already respect the caption band, the end-card rules and the claims rules.

| Format | Composition (file) | Timing id | Delivered as |
|---|---|---|---|
| Animated storytime, dramatised | `StoryFilm` (`src/film/StoryFilm.tsx`) | filmStory | hamlet-film-01-the-deposit-that-disappeared |
| Money breakdown with counters | `MoneyFilm` | filmMoney | hamlet-film-02-where-the-money-goes |
| Myth vs fact, two voices | `MythsFilm` | filmMyths | hamlet-film-03-five-myths |
| Product demo / glow-up (Horatio UI) | `GlowFilm` | filmGlow | hamlet-film-04-chaos-to-listed |
| Listicle ("5 things…") | `ChecklistFilm` | filmChecklist | hamlet-film-05-five-things-to-check |
| Short 3D brand sting (~34 s, no captions) | `BrandFilm` | filmBrand | hamlet-film-06-lagos-verified |
| Comment reply / Q&A, two voices | `QAFilm` | filmQA | hamlet-film-07-you-asked |
| Full 3D cinematic world (~50 s) | `HeroFilm` | filmHero | hamlet-film-08-the-standard |
| Explainers with phone UI | `src/explain/*Explainer.tsx` + `ui.tsx` | explainOwner, explainManager, explainGuest, explainHoratio, explainAgent | hamlet-explainer-01…05 |
| Owner campaign spots | `src/videos/EmptyNights`, `YourRules`, `LondonLekki` | emptyNights, yourRules, londonLekki | hamlet-01…03 |
| Agent 3D spots | `src/videos/AgentEarn`, `AgentNetwork` | agentEarn, agentNetwork | hamlet-agents-01, -02 |
| Use-case films (6), each with its own look: camera viewfinder, notifications, woven cloth, blackout with a live battery, blueprint, code editor | `src/uses/*Film.tsx` + `kit.tsx` | useShoot, useRest, useWedding, useLight, useWork, useTech | hamlet-uses-01…06 |
| Cast reels with cut-out people | `src/cast/CastReels.tsx` + `kit.tsx` | castDiaspora… castPrice | hamlet-cast-01…06 |
| Guest spots | `src/videos/GuestPhotos`, `GuestDecember` | guestPhotos, guestDecember | hamlet-guests-01, -02 |
| Money maths in manim (demo) | `motion/manim/scenes/money_demo.py` | filmMoney (lines 0–3) | test render only |
| Myth → fact card in Motion Canvas (demo) | `motion/canvas/src/scenes/mythsDemo.tsx` | filmMyths (lines 0–2) | test render only |
| Kinetic type + listing grid in HyperFrames (demo) | `motion/hyperframes/brand-demo/index.html` | filmBrand (lines 0–3) | test render only |

## 2. Timing and audio helpers

From `src/kit/kit.tsx`:
- `useSec()`: seconds since the current `Sequence` (beat) began.
- `lines(vid)`: the `VoLine[]` for a timing id (`start`, `dur`, `text`, `file`, `words?`).
- `totalFrames(vid)` and `f(sec)`: frame conversions at 30 fps.
- `<Beats vid>{[...]}</Beats>`: one child per line. Child *i* runs from `L[i].start − 0.12` (or 0 for the first) to `L[i+1].start − 0.12` (or the end). Pass `null` to skip a slot and let the previous scene run on.
- `<Soundtrack vid sfx={Sfx[]} musicGain>`: the music (`audio/<vid>-music.wav`), auto-ducked under each voice line, plus the voice lines and the sound effects (`{at, name, vol}`, where `at` is absolute seconds).
- 2D building blocks: `Photo`, `Phone` (partner workspace frame), `Card`, `Row`, `Pill`, `Check`, `EndCard` (head, sub, cta, url; defaults to the partner URL), and `KineticCaption` (older captions spread by word length; prefer `Captions`).

From `src/anim.ts`:
- `seg(t, start, dur, ease)`: 0→1 eased progress.
- `clamp`, `E` (`out`, `inOut`, `back`, `soft`, …), `fadeInOut`, `rise`, and `FPS = 30`.

**Word-timed cuts.** `L[i].words[k].s` is relative to the line start, and a scene's clock starts 0.12 s before the line, so scene time = `s + 0.12`. Cut about 0.2–0.25 s before the word:

```tsx
const w = (word: string) => (L.words?.find((x) => x.w.toLowerCase().startsWith(word))?.s ?? 0) + 0.12;
const shot = t < w("owner") - 0.25 ? 0 : t < w("agent") - 0.25 ? 1 : 2;
```

## 3. Captions

`<Captions vid until? top=1610 size=54 skip?: number[] />` shows sentence and phrase cues (`buildCues`, at most about 34 characters each), with the spoken word highlighted in gold.
- `skip` takes line indices shown as on-screen titles instead.
- `until` (absolute seconds) stops captions before the end card.

**Layout rules that came out of review:**
- Keep subjects, UI and buttons out of y ≈ 1560–1720.
- Put fine print at or below 1790.
- Don't apply CSS `scale` to captions.

## 4. The cinematic 2D kit (`src/film/kit.tsx`)

- **`Stage`**: a night background with spotlight (`spot` as % x/y), vignette and moving grain. Props: `light`, `bg`.
- **`Reveal text at size top align color stagger serif weight left right`**: a headline that resolves word by word from blur. Wrap words in `*…*` to set them in gold.
- **`Stamp`**: a small mono label such as "11:42 PM · LEKKI".
- **`Device3D`**: a CSS 3D phone (defaults `x 215`, `y 430`, `w 650`). Props: `rx/ry/rz`, `scale`, `screenBg`, `glow`. Children render on the screen. Use it with `sway()` for a slow drift.
- **`Plate src dim from to dur pos opacity`**: a full-bleed photo from `public/img/` with a slow push-in.
- **`Counter to at dur prefix size color`**: a naira roll-up (rounded to ₦1,000).
- **`Sweep at`**: one gleam across its children.
- **`FilmEnd a b cta fine`**: the end card, with headline a + gold b, a call-to-action node (use `GoldButton`), the HAMLET mark and optional fine print.
- **Constants:** `GOLD` #e2be6e and `NIGHT` #04070d. `C`, `SANS` and `SERIF` are re-exported.

## 5. The 3D kit

**`src/pro/studio.tsx`.** Import `Stage` as `Studio` when the 2D `Stage` is also in scope.
- `Stage` props: `bg`, `fog=[near,far]`, `exposure`, `shadows`, `warm`, `post=false`, and `sky`. With `sky` set, the canvas is transparent and fog uses that colour, so a CSS gradient behind it acts as the sky.
- Lighting is a built-in studio environment made from light panels, plus a shadowed key light.
- Materials: `Gold rough glow` and `Ink`. Palette: `P`.

**`src/pro/kit.tsx`.** Every object takes the usual group props (position, rotation, scale) unless listed otherwise.
- `Mark stem="gold"|"ink"|"paper" depth`: the extruded H.
- `Coin r`, `Disc`, `Pin`, `Shield` (with check), `House x z s lit`, `Plinth`, `Floor`.
- `Tower x z h w lit gold`: a simple banded tower.
- `Trail a b lift p`: a gold arc drawn to progress `p`. `onArc(a, b, lift, t)` gives a point on that arc, for moving coins.
- `cityPlan(seed, r)`: a seeded grid of `{x, z, h}`, taller towers in the middle.

**`src/three/kit3d.tsx`.**
- `Cam pos look fov`: set the camera every frame from `t`.
- Also: `Glyphs3D` (3D text from `glyphs.ts`), `Mark3D`, `Arc`/`pointOnArc`, `Ground`, `Lights`, and the older `Tower`/`Pin`/`Shield3D`.

**HeroFilm's local pieces.** `src/film/HeroFilm.tsx` defines building blocks that aren't exported yet: `NightTower` (glass with lit windows from a shared canvas texture; `gold` 0→1 turns it gold), `Lagoon` (mirrored world + water), `Bridge`, `Land`, `Sky` (time-of-day gradient), `TopShade`, `Vignette`, `Grain`, and `PulsePin`. For a new 3D world, copy them, or move them into `src/pro/` and export them if you'll reuse them.

## 6. 3D craft notes

**What makes it look cinematic** (learned by trial; the first versions looked like toys):
- **One world, many angles.** Build a single persistent scene (city, waterfront, bridge) and move the camera through it, cutting on words. Isolated props on black read as a slideshow.
- **A time-of-day arc.** Dusk → night → dawn gives the film an emotional shape for free. Drive the CSS sky gradient and the fog colour from one `tod` value so silhouettes blend into the horizon.
- **Light comes from inside the scene.** Use emissive windows (a canvas texture of lit and unlit windows, shared by every tower, with UVs scaled per tower so floors stay the same size), lamps, and a few warm point lights, all with `toneMapped={false}` so they glow. Keep the scene's general lighting modest (exposure about 0.9).
- **Reflections sell it.** Mirror the world in water (see Troubleshooting in `pipeline.md`).
- **Slow, motivated camera moves.** A dolly-in of about 1 unit/s, a slow orbit of about 0.06 rad/s, and a rise when a title lands. Every move is a function of `t`.
- **Finish in CSS:** vignette, film grain, a top gradient behind titles, and a fade from black at the start.
- **Keep gold meaningful.** Gold means "verified / HAMLET". Turn things gold only when the voice says so: the hero home on "trust", managed towers on "managers", gold spreading through the city on "Lagos, verified".

**Portrait framing maths.** `fov` is vertical. In a 1080×1920 frame the horizontal half-angle is `atan(tan(fov/2) × 0.5625)`: about ±12° at fov 42, and about ±14.6° at fov 48.
- Before rendering, check that each subject's angle off the camera's view direction is inside that range. Wide establishing shots that look obvious in landscape often lose half their subject in portrait.
- Put the camera *along* leading lines (looking up a bridge towards the city), not broadside to them.

**Titles over 3D.** Aim the camera so the subject's top sits around the middle of the frame, which keeps the top 35% for the title. Add `TopShade`. Hide antennas and beacons on the hero object, because they poke into the title.

**Things that silently break here:**
- `EffectComposer` (bloom and other postprocessing) renders blank, so keep `post={false}`.
- `MeshReflectorMaterial` shows no reflection, so use the mirrored-world trick.
- Large metallic or glossy planes turn grey from the studio environment panels; use `meshBasicMaterial` or a low `envMapIntensity`.
- A negative scale on extruded geometry rendered hollow once; use a rotation.

**Determinism and speed:**
- No `Math.random()` or wall-clock time. Use seeded generators, and make every animated value a function of `t`.
- Create geometries, textures and materials once (`useMemo` or module-level caches) and only mutate cheap properties per frame.
- Doubling the world for reflections (~300 meshes) is fine.
- 3D renders are slow (about 40 minutes for 50 s), so verify every shot in stills first, including frames around transitions.

## 7. Use-case kit (`src/uses/kit.tsx`)

- `at(vid, line, "word", nth?)` gives absolute seconds; `inBeat(vid, line)` returns the same lookup in scene time. Both throw if the word isn't in the line, so a reworded script fails loudly instead of cutting in the wrong place.
- `Person n` is a cast cut-out from `public/img/cast/`. Some cut-outs touch the frame edge (39 does on the left and bottom): only scale up, sink or slide towards that edge, or a hard edge shows. Put a clean, blurred `Room` behind a person rather than the cast `-bg.jpg` plates, which have smears where the person stood.
- `RequestCard` mirrors the live booking form, `ZeroNow` is the "₦0 until the host says yes" beat, and `Close` is the end card with a big `hamlet.rest`.
- Scores: `scripts/make-score-uses.py <id>` renders one film's music in seconds, without rebuilding the others.
