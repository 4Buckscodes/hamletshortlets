"""Generate voice-over lines with Spitch (Nigerian-accented TTS) and time every word for captions.

Usage (from motion/remotion, with the Spitch key available to the requests):
  python3 -I scripts/make-voice-spitch.py --only=filmStory,filmMoney [--voice=filmStory:lina,filmMoney:jude] [--samples]

--samples   only writes a short sample of every English voice to out/spitch-samples/ (to choose voices by ear)
--voice     per-film voice override; otherwise each film's "spitch_voice" in scripts.json is used

For each line: POST /v1/speech (wav), then POST /v1/transcriptions with timestamp=word to get exact
word timings. Pauses and per-line pacing come from scripts.json, exactly like make-voice-timed.py,
and the result is merged into src/vo/timings.ts (the films re-time themselves to the new voice).
"""
import json, os, sys, subprocess, urllib.request, uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.spitch.app/v1"
KEY = os.environ.get("SPITCH_API_KEY", "proxy-injected")  # the network proxy injects the real key
ENGLISH = ["lina", "lucy", "kani", "remi", "john", "jude", "henry", "kingsley"]

def post_json(path, body):
    req = urllib.request.Request(f"{API}{path}", data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {KEY}"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()

def post_file(path, fields, filename, data):
    b = uuid.uuid4().hex
    parts = []
    for k, v in fields.items():
        parts.append(f"--{b}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode())
    parts.append(f"--{b}\r\nContent-Disposition: form-data; name=\"content\"; filename=\"{filename}\"\r\nContent-Type: audio/wav\r\n\r\n".encode() + data + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    req = urllib.request.Request(f"{API}{path}", data=b"".join(parts), method="POST",
                                 headers={"Content-Type": f"multipart/form-data; boundary={b}", "Authorization": f"Bearer {KEY}"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read())

def speak(text, voice, speed, out_wav):
    audio = post_json("/speech", {"text": text, "voice": voice, "language": "en", "format": "wav", "speed": speed})
    raw = out_wav + ".raw.wav"
    open(raw, "wb").write(audio)
    return raw

def word_times(wav_path, text):
    """Spitch transcription with word timestamps, mapped back onto the script's own words."""
    res = post_file("/transcriptions", {"language": "en", "timestamp": "word"}, "line.wav", open(wav_path, "rb").read())
    segs = res.get("segments") or res.get("timestamps") or []
    globals().setdefault("HEARD", []).append(res.get("text", ""))
    spoken = [(s.get("text") or s.get("word") or "", float(s["start"]), float(s["end"])) for s in segs if "start" in s]
    tw = text.split()
    if not spoken:
        return None
    if len(spoken) == len(tw):
        return [(w, s, e) for w, (_, s, e) in zip(tw, spoken)]
    s0, e0 = spoken[0][1], spoken[-1][2]
    wts = [len(w.strip(".,?!")) + 1 for w in tw]; tot = sum(wts); acc = 0; out = []
    for w, wt in zip(tw, wts):
        a = s0 + (e0 - s0) * acc / tot; acc += wt; out.append((w, a, s0 + (e0 - s0) * acc / tot))
    return out

def polish(raw, out):
    # trim silence, broadcast chain, loudness
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af",
        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
        "highpass=f=80,deesser=i=0.3,acompressor=threshold=-21dB:ratio=3:attack=6:release=90:makeup=2,"
        "equalizer=f=3200:t=q:w=1.3:g=1.5,loudnorm=I=-16:TP=-1.5:LRA=6", "-ar", "44100", "-ac", "1", out], check=True)
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], capture_output=True, text=True).stdout)

def main():
    if "--samples" in sys.argv:
        d = os.path.join(ROOT, "out", "spitch-samples"); os.makedirs(d, exist_ok=True)
        for v in ENGLISH:
            raw = speak(f"Hello, I'm {v}. Lagos never sleeps. Book a verified stay on Hamlet, and pay only when the host says yes.", v, 1.0, os.path.join(d, f"{v}.wav"))
            polish(raw, os.path.join(d, f"{v}.wav")); os.remove(raw); print("sample", v)
        return
    only = [a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")][0].split(",")
    overrides = dict(x.split(":") for a in sys.argv if a.startswith("--voice=") for x in a.split("=", 1)[1].split(","))
    scripts = json.load(open(os.path.join(ROOT, "scripts", "scripts.json")))
    ts = open(os.path.join(ROOT, "src", "vo", "timings.ts")).read()
    out = json.loads(ts[ts.index("> = ") + 4:ts.rindex(";")])
    for vid in only:
        s = scripts[vid]
        voice = overrides.get(vid) or s.get("spitch_voice") or "lina"
        d = os.path.join(ROOT, "public", "vo", vid); os.makedirs(d, exist_ok=True)
        t = s.get("lead", 0.3); lines = []
        for i, e in enumerate(s["lines"], 1):
            text = e["t"] if isinstance(e, dict) else e
            pause = e.get("pause", 0.3) if isinstance(e, dict) else 0.3
            speed = e.get("speed", s.get("speed", 1.0)) if isinstance(e, dict) else s.get("speed", 1.0)
            p = os.path.join(d, f"{i:02d}.wav")
            lv = e.get("voice", voice) if isinstance(e, dict) else voice
            raw = speak(text.replace("HAMLET", "Hamlet"), lv, speed, p)
            dur = polish(raw, p); os.remove(raw)
            st = (e.get("stretch") if isinstance(e, dict) else None) or s.get("stretch")
            if st and abs(st - 1) > 0.005:  # pitch-safe slow-down; word timings are read from the stretched file
                tmp = p + ".st.wav"
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", p, "-af", f"atempo={st}", "-ar", "44100", "-ac", "1", tmp], check=True)
                os.replace(tmp, p)
                dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout)
            words = word_times(p, text)
            line = {"text": text, "file": f"vo/{vid}/{i:02d}.wav", "start": round(t, 3), "dur": round(dur, 3)}
            if words:
                line["words"] = [{"w": w, "s": round(a, 3), "e": round(b, 3)} for w, a, b in words]
            lines.append(line)
            t += dur + pause
        out[vid] = {"title": s["title"], "lines": lines, "total": round(t + s.get("tail", 2.8), 2)}
        print(vid, voice, "total", out[vid]["total"])
    with open(os.path.join(ROOT, "src", "vo", "timings.ts"), "w") as f:
        f.write("// Generated by scripts/make-voice*.py. Do not edit by hand.\n")
        f.write("export type VoWord = { w: string; s: number; e: number };\n")
        f.write("export type VoLine = { text: string; file: string; start: number; dur: number; words?: VoWord[] };\n")
        f.write("export const TIMINGS: Record<string, { title: string; total: number; lines: VoLine[] }> = " + json.dumps(out, indent=1) + ";\n")

if __name__ == "__main__":
    main()
