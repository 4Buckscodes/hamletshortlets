"""Demo: the opening of "Where the money goes", in manim. Timed to the filmMoney voice.
Render: see the hamlet-video skill (references/manim.md)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from hamlet_manim import *  # noqa: E402,F403


class MoneyDemo(HamletScene):
    vid = "filmMoney"
    stop = 14.8  # demo: lines 0-3 only

    def construct(self):
        tag = label("Example").to_edge(UP, buff=0.55)
        self.add(tag)

        # 0 · "A guest pays two hundred and forty thousand naira…"
        title = headline("A guest pays", 56).move_to(UP * 2.45)
        total = DecimalNumber(0, num_decimal_places=0, font_size=84, color=PAPER, text_config=dict(font=SERIF))
        naira = Text("₦", font=SERIF, font_size=84, fill_color=PAPER)
        amount = VGroup(naira, total)
        def place(m):
            m[0].next_to(m[1], LEFT, buff=0.06).align_to(m[1], DOWN)
            m.move_to(UP * 1.35)
        total.add_updater(lambda m: place(amount))
        self.play_at(self.line(0, 0.2), FadeIn(title, shift=UP * 0.2), run_time=0.8)
        self.add(amount)
        self.play_at(self.word(0, "two") - 0.1, ChangeDecimalToValue(total, 240000), run_time=2.2, rate_func=smooth)
        total.clear_updaters()

        # the bar: one price
        W, H = 3.6, 0.7
        bar = RoundedRectangle(W, H, corner_radius=0.12, fill_color=SAND, fill_opacity=1, stroke_width=0).move_to(UP * 0.15)
        self.play_at(self.word(0, "stay"), GrowFromEdge(bar, LEFT), run_time=0.9)

        # 1 · "Here's exactly where every naira goes."
        sub = headline("Where every naira goes", 40, gold=("naira",), font=SERIF).move_to(DOWN * 0.75)
        self.play_at(self.line(1, 0.2), Write(sub), run_time=1.2)

        # 2 · "Two hundred thousand is the owner's agreed rate."
        owner_w = W * 200 / 240
        owner = RoundedRectangle(owner_w, H, corner_radius=0.12, fill_color=GOLD, fill_opacity=1, stroke_width=0)
        owner.align_to(bar, LEFT).align_to(bar, DOWN)
        fee = RoundedRectangle(W - owner_w - 0.06, H, corner_radius=0.12, fill_color=MUTED, fill_opacity=1, stroke_width=0)
        fee.align_to(bar, RIGHT).align_to(bar, DOWN)
        o_lab = VGroup(label("Owner's rate", 20, PAPER), Text("₦200,000", font=SANS_B, font_size=34, fill_color=GOLD)).arrange(DOWN, buff=0.08)
        o_lab.next_to(owner, DOWN, buff=0.25).align_to(owner, LEFT)
        self.play_at(self.line(2, 0.1), FadeOut(sub), FadeOut(title, shift=UP * 0.2), run_time=0.5)
        self.play(ReplacementTransform(bar, VGroup(owner, fee)), run_time=0.9)
        self.play_at(self.word(2, "owner"), FadeIn(o_lab, shift=UP * 0.15), run_time=0.6)

        # 3 · "It stays whole. Nothing is taken out of it."
        ring = SurroundingRectangle(owner, buff=0.08, stroke_color=GOLD, stroke_width=4).round_corners(0.16)
        whole = headline("Stays whole.", 60, gold=("whole.",)).move_to(UP * 2.45)
        self.play_at(self.line(3, 0.1), ShowCreation(ring), FadeIn(whole, shift=UP * 0.2), run_time=0.9)
        self.play(owner.animate.set_fill(GOLD, 1).scale(1.03), rate_func=there_and_back, run_time=0.8)
        self.until(self.total)
