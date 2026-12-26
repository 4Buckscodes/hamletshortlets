"""Swap single voice lines in a finished video without moving anything else.

The new line starts exactly where the old one did and must fit before the next line, so every other line,
the music and every other scene keep their timing. Then only the changed beats need redrawing (splice-beats.mjs).

Usage: <venv>/bin/python -I scripts/revoice-in-place.py [--kokoro=<model dir>] <timingId>:<line>[+<line>...] ...
Lines count from 0. The text comes from scripts.json. Spitch is used when the entry has "spitch_voice", else Kokoro
(--kokoro needs the model-files-v1.1 folder; see references/pipeline.md). A line that runs long is sped up by at most 7%;
past that it is refused, so shorten the text instead."""
import importlib.util, json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TS = os.path.join(ROOT, "src", "vo", "timings.ts")
KOKORO = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--kokoro=")), None)
GAP = 0.2  # silence kept before the next line
scripts = json.load(open(os.path.join(ROOT, "scripts", "scripts.json")))
ts = open(TS).read(); head = ts[: ts.index("> = ") + 4]; T = json.loads(ts[ts.index("> = ") + 4 : ts.rindex(";")])
_s = importlib.util.spec_from_file_location("spitch", os.path.join(ROOT, "scripts", "make-voice-spitch.py")); spitch = importlib.util.module_from_spec(_s); _s.loader.exec_module(spitch)
_k = None
def kokoro():
    """The Kokoro engine plus words_from() borrowed from make-voice-timed.py, so a new line gets the same treatment as its neighbours."""
    global _k
    if _k is None:
        src = open(os.path.join(ROOT, "scripts", "make-voice-timed.py")).read(); ns = {}
        from kokoro_onnx import Kokoro
        ns["k"] = Kokoro(os.path.join(KOKORO, "kokoro-v1.0.onnx"), os.path.join(KOKORO, "voices-v1.0.bin"))
        exec(src[src.index("def words_from") : src.index("for vid in only:")], ns)
        _k = ns["k"], ns["words_from"], "".join(re.findall(r"'((?:highpass|equalizer|aecho)[^']*)'", src))
    return _k
def seconds(p): return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout)
def ff(i, af, o): subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", i, "-af", af, "-ar", "44100", "-ac", "1", o], check=True)

bad = 0
for job in [a for a in sys.argv[1:] if not a.startswith("--")]:
    vid, idx = job.split(":"); s = scripts[vid]; L = T[vid]["lines"]
    for i in (int(x) for x in idx.split("+")):
        e = s["lines"][i]; e = e if isinstance(e, dict) else {"t": e}; text = e["t"]; say = e.get("say", text).replace("HAMLET", "Hamlet")
        dst = os.path.join(ROOT, "public", L[i]["file"]); tmp = dst + ".new.wav"; words = None
        if s.get("spitch_voice"):
            raw = spitch.speak(say, e.get("voice", s["spitch_voice"]), e.get("speed", s.get("speed", 1.0)), dst); spitch.polish(raw, tmp); os.remove(raw)
            if e.get("stretch"): ff(tmp, f"atempo={e['stretch']}", tmp + ".s.wav"); os.replace(tmp + ".s.wav", tmp)
        else:
            import soundfile as sf
            k, words_from, chain = kokoro()
            audio, sr, tim = k.create_timed(say, voice=s["voice"], speed=e.get("speed", s["speed"]), lang=s["lang"]); w = words_from(tim, text, s["lang"])
            a0 = max(0.0, w[0][1] - 0.06); a1 = min(len(audio) / sr, w[-1][2] + 0.18); raw = dst + ".raw.wav"; sf.write(raw, audio[int(a0 * sr) : int(a1 * sr)], sr); ff(raw, chain, tmp); os.remove(raw)
            words = [(x, a - a0, b - a0) for x, a, b in w]
        end = L[i + 1]["start"] - GAP if i + 1 < len(L) else T[vid]["total"] - 1.5
        room, dur = end - L[i]["start"], seconds(tmp); q = dur / room
        if q > 1.07:
            print(f"TOO LONG {vid}[{i}] {dur:.2f}s for {room:.2f}s: {text}"); os.remove(tmp); bad += 1; continue
        if q > 1: ff(tmp, f"atempo={q:.4f}", tmp + ".f.wav"); os.replace(tmp + ".f.wav", tmp); words = [(x, a / q, b / q) for x, a, b in words] if words else None; dur = seconds(tmp)
        words = words or spitch.word_times(tmp, text); os.replace(tmp, dst)
        L[i].update(text=text, dur=round(dur, 3))
        if words and ("words" in L[i] or any("words" in l for l in L)): L[i]["words"] = [{"w": x, "s": round(a, 3), "e": round(b, 3)} for x, a, b in words]
        print(f"ok {vid}[{i}] {dur:.2f}s of {room:.2f}s{' (sped up %.0f%%)' % ((q - 1) * 100) if q > 1 else ''}: {text}")
        with open(TS, "w") as f: f.write(head + json.dumps(T, indent=1) + ";\n")
sys.exit(1 if bad else 0)
