"""Finish a silent render from any engine (manim, Motion Canvas, HyperFrames, Remotion with --muted):
lay in the voice lines, the ducked score and the sound effects from the voice timings, burn the
word-highlighted captions (same cues and look as Remotion's <Captions>), and master for social.

Usage (from motion/remotion):
  python3 scripts/finish.py <timingId> <silent.mp4> <out.mp4> [options]
Options:
  --sfx=riser@17.4:0.25,glass@17.5:0.3   sound effects: name@seconds[:volume] (files public/audio/sfx-<name>.wav)
  --music-gain=0.6                        score level (public/audio/<id>-music.wav); 0 for none
  --no-captions                           skip the burned-in captions
  --until=44.1                            stop captions at this time (end card)
  --skip=3,9                              voice lines shown as on-screen titles (no caption)
  --caption-top=1610                      caption box top in px (1080x1920 frame)
Audio and captions run from 0 to the video's own length, so a shorter render (a test or a cutdown
that starts at 0) gets the matching slice, with a short fade at the end.
"""
import json, os, subprocess, sys, wave
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.normpath(os.path.join(ROOT, "..", "fonts"))
SR = 44100

def arg(name, default=None):
    for a in sys.argv:
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1]
    return default

def read_wav(path):
    with wave.open(path, "rb") as w:
        n, ch, sr, sw = w.getnframes(), w.getnchannels(), w.getframerate(), w.getsampwidth()
        raw = w.readframes(n)
    if sw != 2:
        raise SystemExit(f"{path}: only 16-bit WAV is supported")
    x = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    x = x.reshape(-1, ch).T
    if ch == 1:
        x = np.vstack([x, x])
    if sr != SR:  # simple linear resample (only the voice/sfx library could differ)
        t = np.arange(int(x.shape[1] * SR / sr)) * sr / SR
        x = np.vstack([np.interp(t, np.arange(x.shape[1]), c) for c in x])
    return x

def probe_duration(path):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                                capture_output=True, text=True, check=True).stdout)

def mix(vid, lines, dur, music_gain, sfx):
    n = int(dur * SR) + 1
    out = np.zeros((2, n), np.float32)
    def add(x, at, g=1.0):
        i = int(round(at * SR))
        if i >= n:
            return
        x = x[:, : n - max(i, 0)] if i >= 0 else x[:, -i:]
        i = max(i, 0)
        out[:, i : i + x.shape[1]] += x * g
    music = os.path.join(ROOT, "public", "audio", f"{vid}-music.wav")
    if music_gain > 0 and os.path.exists(music):
        m = read_wav(music)[:, :n]
        sec = np.arange(m.shape[1]) / SR
        d = np.zeros_like(sec)
        for l in lines:  # same ducking as <Soundtrack>
            a = np.clip((sec - (l["start"] - 0.25)) / 0.25, 0, 1) * np.clip((l["start"] + l["dur"] + 0.3 - sec) / 0.3, 0, 1)
            d = np.maximum(d, a)
        add(m * (0.9 - 0.62 * d) * music_gain, 0)
    for l in lines:
        add(read_wav(os.path.join(ROOT, "public", l["file"])), l["start"])
    for name, at, vol in sfx:
        add(read_wav(os.path.join(ROOT, "public", "audio", f"sfx-{name}.wav")), at, vol)
    fade = int(0.35 * SR)  # avoid a click if the slice ends mid-sound
    out[:, -fade:] *= np.linspace(1, 0, fade)
    return out

def write_wav(path, x):
    x = np.clip(x, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x.T * 32767).astype("<i2").tobytes())

def ass_time(t):
    t = max(0.0, t); cs = int(round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"

def ass_escape(s):
    return s.replace("\\", "\\\\").replace("{", "(").replace("}", ")")

def write_ass(path, cues, dur, top):
    # Matches <Captions>: Hanken Grotesk 800 at 54px, white, active word gold (#d4b268),
    # navy box rgba(9,21,40,0.88), 940px max width, box top at `top`.
    size = round(54 * 1.303)  # libass sizes by ascent+descent; Hanken's is 1.303 em
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,HAMLET Sans ExtraBold,{size},&H00FFFFFF,&H00FFFFFF,&H1F281509,&H1F281509,0,0,0,0,100,100,0,0,4,22,0,8,104,104,{top + 22},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    gold = "&H68B2D4&"
    ev = []
    for ci, c in enumerate(cues):
        nxt = cues[ci + 1]["start"] - 0.06 if ci + 1 < len(cues) else dur
        c0, c1 = c["start"] - 0.06, min(c["end"], dur, nxt)
        if c0 >= dur:
            continue
        # time slices: which word (if any) is active, like <Captions> (s-0.03 .. e+0.04)
        marks = sorted({c0, c1, *[min(max(w["s"] - 0.03, c0), c1) for w in c["words"]], *[min(max(w["e"] + 0.04, c0), c1) for w in c["words"]]})
        for k, (a, b) in enumerate(zip(marks, marks[1:])):
            if b - a < 0.005:
                continue
            mid = (a + b) / 2
            act = next((i for i, w in enumerate(c["words"]) if w["s"] - 0.03 <= mid < w["e"] + 0.04), None)
            txt = " ".join((f"{{\\c{gold}}}{ass_escape(w['w'])}{{\\c&HFFFFFF&}}" if i == act else ass_escape(w["w"])) for i, w in enumerate(c["words"]))
            # a fixed position turns off libass collision stacking, so touching events never shift down
            tags = f"{{\\an8\\pos(540,{top + 22}){'\\fad(120,0)' if k == 0 else ''}}}"
            ev.append(f"Dialogue: 0,{ass_time(a)},{ass_time(b)},Cap,,0,0,0,,{tags}{txt}")
    open(path, "w").write(head + "\n".join(ev) + "\n")

def main():
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    vid, src, dst = sys.argv[1:4]
    ts = open(os.path.join(ROOT, "src", "vo", "timings.ts")).read()
    lines = json.loads(ts[ts.index("> = ") + 4 : ts.rindex(";")])[vid]["lines"]
    dur = probe_duration(src)
    sfx = []
    for item in filter(None, (arg("sfx", "") or "").split(",")):
        name, rest = item.split("@")
        at, vol = (rest.split(":") + ["0.5"])[:2]
        sfx.append((name, float(at), float(vol)))
    work = dst + ".work"
    os.makedirs(work, exist_ok=True)
    wav = os.path.join(work, "mix.wav")
    write_wav(wav, mix(vid, lines, dur, float(arg("music-gain", "0.6")), sfx))
    vf = []
    if "--no-captions" not in sys.argv:
        cmd = ["npx", "tsx", "scripts/export-cues.ts", vid, arg("until", "") or "", arg("skip", "") or ""]
        cues = json.loads(subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, check=True).stdout)
        ass = os.path.join(work, "captions.ass")
        write_ass(ass, cues, dur, int(arg("caption-top", "1610")))
        vf = ["-vf", f"ass={ass}:fontsdir={FONTS}"]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-i", wav, *vf, "-map", "0:v", "-map", "1:a",
                    "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
                    "-af", "alimiter=limit=0.7:level=false,loudnorm=I=-14:TP=-2:LRA=9", "-ar", "48000", "-c:a", "aac", "-b:a", "192k",
                    "-t", f"{dur:.3f}", "-movflags", "+faststart", dst], check=True)
    for f in os.listdir(work):
        os.remove(os.path.join(work, f))
    os.rmdir(work)
    peak = subprocess.run(["ffmpeg", "-i", dst, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    peak = next((l.split("max_volume:")[1].strip() for l in peak.splitlines() if "max_volume" in l), "?")
    print(f"{dst} {probe_duration(dst):.2f}s peak {peak}")

if __name__ == "__main__":
    main()
