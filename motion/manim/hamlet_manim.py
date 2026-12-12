"""HAMLET helpers for 3Blue1Brown's manim (manimgl).

Import with `from hamlet_manim import *` from a scene in motion/manim/scenes/.
Gives the brand palette and fonts, and HamletScene, which reads the voice timings
(motion/remotion/src/vo/timings.ts) so animations land on the spoken words.
The frame is portrait: 4.5 units wide, 8 tall (1 unit = 240 px at 1080x1920).
Keep content above y = -2.3: the burned-in captions sit at about y = -2.7.
"""
import json
import os

import manimpango
from manimlib import *  # noqa: F401,F403

ROOT = os.path.dirname(os.path.abspath(__file__))
REMOTION = os.path.join(ROOT, "..", "remotion")
FONTS = os.path.join(ROOT, "..", "fonts")  # static TTFs shared with the caption burner

for _f in sorted(os.listdir(FONTS)):
    if _f.endswith(".ttf"):
        manimpango.register_font(os.path.join(FONTS, _f))

# Palette (matches src/brand.tsx and src/film/kit.tsx)
NIGHT = "#04070d"
INK = "#0e1f3b"
NAVY = "#16223a"
PAPER = "#f4f3ef"
SAND = "#eae8e1"
GOLD = "#e2be6e"
GOLD_DEEP = "#b8923a"
MUTED = "#a5aebf"
OK = "#2f8a57"

# Fonts (static instances of Newsreader and Hanken Grotesk, registered above)
SERIF = "HAMLET Serif"
SERIF_SB = "HAMLET Serif SemiBold"
SANS = "HAMLET Sans"
SANS_B = "HAMLET Sans Bold"
SANS_XB = "HAMLET Sans ExtraBold"


def timings(vid: str) -> dict:
    s = open(os.path.join(REMOTION, "src", "vo", "timings.ts")).read()
    return json.loads(s[s.index("> = ") + 4: s.rindex(";")])[vid]


def headline(text: str, size: float = 64, gold: tuple = (), font: str = SERIF, color: str = PAPER) -> Text:
    """Serif headline; words listed in `gold` are coloured gold (like *word* in Remotion's Reveal)."""
    t = Text(text, font=font, font_size=size, fill_color=color)
    for w in gold:
        t.set_color_by_text(w, GOLD)
    return t


def label(text: str, size: float = 22, color: str = MUTED) -> Text:
    """Small spaced sans label, e.g. EXAMPLE or A DRAMATISATION."""
    return Text(text.upper(), font=SANS_B, font_size=size, fill_color=color)


class HamletScene(Scene):
    """A scene timed to a voice-over. Set `vid` to a timing id from scripts.json.

    self.line(i, d)  -> absolute time when beat i starts (line start - 0.12) plus d
    self.word(i, w)  -> absolute time when word w (first match, case-insensitive prefix) of line i is spoken
    self.until(t)    -> wait until absolute time t (no-op if already past it)
    self.play_at(t, *anims, **kw) -> wait until t, then play
    Set `stop` to an absolute time to end early (for tests or cutdowns); otherwise the scene
    should end with self.until(self.total).
    """
    vid: str = ""
    stop: float | None = None
    default_window_config = dict()

    def setup(self):
        super().setup()
        self.T = timings(self.vid)
        self.L = self.T["lines"]
        self.total = self.T["total"] if self.stop is None else self.stop

    def line(self, i: int, d: float = 0.0) -> float:
        return self.L[i]["start"] - 0.12 + d

    def word(self, i: int, w: str) -> float:
        l = self.L[i]
        for x in l.get("words", []):
            if x["w"].lower().strip(".,!?'\"").startswith(w.lower()):
                return l["start"] + x["s"]
        return l["start"]

    def until(self, t: float):
        t = min(t, self.total)
        dt = t - self.time
        if dt > 1 / 60:
            self.wait(dt)

    def play_at(self, t: float, *anims, **kw):
        self.until(t)
        if self.time < self.total - 1 / 60:
            self.play(*anims, **kw)
