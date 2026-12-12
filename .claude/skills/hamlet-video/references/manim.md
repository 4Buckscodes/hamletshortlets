# manim (3Blue1Brown's `manimgl`)

The 3Blue1Brown version of manim (`3b1b/manim`, package `manimgl`), not the Community edition: their APIs differ, so don't mix their docs. It shines at precise, mathematical motion: numbers that count, bars that split, shapes that transform into each other.

Working demo to copy: `motion/manim/scenes/money_demo.py`, the opening of "Where the money goes" timed to the `filmMoney` voice.

## Contents
1. Setup (once per container)
2. Project layout and helpers
3. Writing a scene
4. Render, finish, QA
5. Gotchas

## 1. Setup (once per container)

The system packages and the virtualenv don't survive a fresh container, so reinstall them at the start of a session. It takes about a minute.

```bash
apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libpango1.0-dev mesa-vulkan-drivers pkg-config
[ -d /home/user/3b1b/manim ] || GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/3b1b/manim /home/user/3b1b/manim
V=<scratchpad>/manim-venv && python3 -m venv $V && $V/bin/pip install -q -e /home/user/3b1b/manim && $V/bin/pip install -q -r /home/user/3b1b/manim/requirements.txt
```

- **Why these packages:** `libpango1.0-dev` is needed to build `manimpango`, which manim uses for text. `mesa-vulkan-drivers` provides lavapipe, a software Vulkan driver.
- **Why software Vulkan:** current manimgl renders through **wgpu**, not OpenGL. With no GPU in the container, wgpu runs on lavapipe, so every render command sets `VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json`.
- **Cloning:** if the clone is refused, call `add_repo` for `3b1b/manim` first. Use read access; public repositories clone without credentials.
- **No LaTeX:** LaTeX isn't installed, so avoid `Tex`/`TexText` and use `Text`. Numbers come from `DecimalNumber`/`Integer`, which build their digits with `Text` and need no LaTeX.

## 2. Project layout and helpers

| Path | What it is |
|---|---|
| `motion/manim/hamlet_manim.py` | Brand palette, fonts and `HamletScene` (timing helpers) |
| `motion/manim/scenes/*.py` | One file per video |
| `motion/fonts/*.ttf` | Static TTF instances of Newsreader and Hanken Grotesk, registered automatically: `HAMLET Serif`, `HAMLET Serif SemiBold`, `HAMLET Sans`, `HAMLET Sans Bold`, `HAMLET Sans ExtraBold`. `finish.py` uses them for captions too |
| `motion/manim/out/` | Renders (gitignored) |

**Exports from `hamlet_manim.py`:**
- Colours: `NIGHT INK NAVY PAPER SAND GOLD GOLD_DEEP MUTED OK`.
- Font names: `SERIF SERIF_SB SANS SANS_B SANS_XB`.
- `headline(text, size, gold=(words…))`: a serif title with chosen words in gold.
- `label(text)`: a small spaced uppercase label, such as EXAMPLE.
- `timings(vid)`.

**`HamletScene`:** set `vid = "<timingId>"`, and optionally `stop = <seconds>` to end early for a test or cutdown. Methods:
- `self.line(i, d)`: when beat *i* starts (line start − 0.12) plus `d`.
- `self.word(i, "word")`: the absolute time that word is spoken.
- `self.until(t)`: wait until absolute time `t`.
- `self.play_at(t, *anims, run_time=…)`: wait until `t`, then play.
- End the scene with `self.until(self.total)`.

**Frame geometry:** portrait at 1080×1920 makes the frame **4.5 units wide and 8 tall**; 1 unit = 240 px. The origin is the centre and y points up. Burned-in captions sit around y ≈ −2.7, so keep content above y ≈ −2.3. A `font_size` of about 56 makes a headline; 84 is a big number. A ₦240,000 at 120 overflows the width.

## 3. Writing a scene

```python
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from hamlet_manim import *

class MoneyFilm(HamletScene):
    vid = "filmMoney"
    def construct(self):
        self.add(label("Example").to_edge(UP, buff=0.55))   # label worked examples, per the claims rules
        total = DecimalNumber(0, num_decimal_places=0, font_size=84, color=PAPER, text_config=dict(font=SERIF))
        self.add(total)
        self.play_at(self.word(0, "two") - 0.1, ChangeDecimalToValue(total, 240000), run_time=2.2)
        ...
        self.until(self.total)
```

- **Timing:** schedule every animation from the voice (`self.line`, `self.word`) rather than chaining waits. Then a re-voiced script only needs a re-render.
- **Useful moves:** `ChangeDecimalToValue`, `GrowFromEdge`, `ReplacementTransform`, `TransformMatchingStrings`, `ShowCreation`, `Write`, `FadeIn(shift=…)`, and `mob.animate….` with `rate_func=there_and_back`.

## 4. Render, finish, QA

```bash
cd /home/user/hamletshortlets/motion/manim && VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json <venv>/bin/manimgl scenes/<file>.py <SceneClass> -w -r 1080x1920 --fps 30 -c "#04070d" --video_dir out --file_name <name>
cd /home/user/hamletshortlets/motion/remotion && python3 scripts/finish.py <timingId> ../manim/out/<name>.mp4 ../manim/out/<name>-final.mp4
bash /home/user/hamletshortlets/.claude/skills/hamlet-video/scripts/qa.sh ../manim/out/<name>-final.mp4 <scratchpad>/qa
```

The 15 s demo renders in about 15 s. For a quick look at one moment, add `-s` (last frame only) or `-n <animation number>`.

## 5. Gotchas

- `ModuleNotFoundError: av` or `wgpu`: `setup.cfg` lists fewer packages than `requirements.txt`. Install both, as in section 1.
- `pangocairo >= 1.30.0 is required` while installing: `libpango1.0-dev` is missing.
- **Fonts:** use the registered family names exactly (`font="HAMLET Serif"`). The variable web fonts don't work in Pango, which is why static instances live in `motion/fonts/`.
- **Counters:** a `DecimalNumber` with a separate "₦" `Text` drifts as the number grows. Re-place it in an updater (see the demo), then `clear_updaters()`.
- **`set_color_by_text`** matches substrings. Colour a word by its exact text, punctuation included.
