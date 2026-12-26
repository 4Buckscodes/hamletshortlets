"""Generate voice-over lines with Spitch (Nigerian-accented TTS) and time every word for captions.

Usage (from motion/remotion, with the Spitch key available to the requests):
  python3 -I scripts/make-voice-spitch.py --only=filmStory,filmMoney [--voice=filmStory:lina,filmMoney:jude] [--samples]

--samples   only writes a short sample of every English voice to out/spitch-samples/ (to choose voices by ear)
A line may carry "say": what the voice reads, when it needs a different spelling from the caption in "t".
--redo      re-voice only some lines, e.g. --redo=useWedding:4+7 (counted from 0); the other takes are kept and re-timed
--voice     per-film voice override; otherwise each film's "spitch_voice" in scripts.json is used

For each line: POST /v1/speech (wav), then POST /v1/transcriptions with timestamp=word to get exact
word timings. Pauses and per-line pacing come from scripts.json, exactly like make-voice-timed.py,
and the result is merged into src/vo/timings.ts (the films re-time themselves to the new voice).
"""
import difflib, json, os, sys, subprocess, time, urllib.error, urllib.request, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.spitch.app/v1"
KEY = os.environ.get("SPITCH_API_KEY", "proxy-injected")  # the network proxy injects the real key
ENGLISH = ["lina", "lucy", "kani", "remi", "john", "jude", "henry", "kingsley"]

def send(req, timeout):
    """Send a request; on 429 (rate limit) wait as long as Spitch asks, or back off, then try again."""
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as err:
            if err.code != 429 or attempt == 5:
                raise
            wait = err.headers.get("Retry-After", "")
            time.sleep(min(float(wait) if wait.replace(".", "").isdigit() else 4 * (attempt + 1), 30))

def post_json(path, body):
    req = urllib.request.Request(f"{API}{path}", data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {KEY}"})
    return send(req, 120)

def post_file(path, fields, filename, data):
    b = uuid.uuid4().hex
    parts = []
    for k, v in fields.items():
        parts.append(f"--{b}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode())
    parts.append(f"--{b}\r\nContent-Disposition: form-data; name=\"content\"; filename=\"{filename}\"\r\nContent-Type: audio/wav\r\n\r\n".encode() + data + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    req = urllib.request.Request(f"{API}{path}", data=b"".join(parts), method="POST",
                                 headers={"Content-Type": f"multipart/form-data; boundary={b}", "Authorization": f"Bearer {KEY}"})
    return json.loads(send(req, 180))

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
    # Different word count: anchor on the words both sides agree on, and spread only the gaps between them.
    norm = lambda w: "".join(ch for ch in w.lower() if ch.isalnum())
    m = difflib.SequenceMatcher(None, [norm(w) for w in tw], [norm(w) for w, _, _ in spoken], autojunk=False)
    at = {i + k: spoken[j + k] for i, j, n in m.get_matching_blocks() for k in range(n)}
    out = []; i = 0
    while i < len(tw):
        if i in at:
            out.append((tw[i], at[i][1], at[i][2])); i += 1; continue
        j = i
        while j < len(tw) and j not in at:
            j += 1
        a = out[-1][2] if out else spoken[0][1]
        b = at[j][1] if j < len(tw) else max(spoken[-1][2], a)
        wts = [len(norm(w)) + 1 for w in tw[i:j]]; tot = sum(wts); acc = 0
        for w, wt in zip(tw[i:j], wts):
            x = a + (b - a) * acc / tot; acc += wt; out.append((w, x, a + (b - a) * acc / tot))
        i = j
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
    # --redo=useWedding:4+7,useWork:0 re-voices only those lines (counted from 0); every other line keeps its take
    redo = next(({k: {int(n) for n in v.split("+") if n} for k, v in (x.split(":") for x in a.split("=", 1)[1].split(","))} for a in sys.argv if a.startswith("--redo=")), None)
    scripts = json.load(open(os.path.join(ROOT, "scripts", "scripts.json")))
    ts = open(os.path.join(ROOT, "src", "vo", "timings.ts")).read()
    out = json.loads(ts[ts.index("> = ") + 4:ts.rindex(";")])
    for vid in only:
        s = scripts[vid]
        voice = overrides.get(vid) or s.get("spitch_voice") or "lina"
        d = os.path.join(ROOT, "public", "vo", vid); os.makedirs(d, exist_ok=True)
        t = s.get("lead", 0.3); lines = []
        def make(job):
            """One line, start to finish: synthesise, polish, optional stretch, word times. Lines are independent, so they run in parallel."""
            i, e = job
            e = e if isinstance(e, dict) else {"t": e}
            text = e["t"]
            p = os.path.join(d, f"{i:02d}.wav")
            if redo is not None and (i - 1) not in redo.get(vid, set()) and os.path.exists(p):  # keep this take; only read its timings again
                kept = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout)
                return i, text, e.get("pause", 0.3), kept, word_times(p, text)
            raw = speak(e.get("say", text).replace("HAMLET", "Hamlet"), e.get("voice", voice), e.get("speed", s.get("speed", 1.0)), p)
            dur = polish(raw, p); os.remove(raw)
            st = e.get("stretch") or s.get("stretch")
            if st and abs(st - 1) > 0.005:  # pitch-safe slow-down; word timings are read from the stretched file
                tmp = p + ".st.wav"
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", p, "-af", f"atempo={st}", "-ar", "44100", "-ac", "1", tmp], check=True)
                os.replace(tmp, p)
                dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout)
            return i, text, e.get("pause", 0.3), dur, word_times(p, text)
        with ThreadPoolExecutor(max_workers=2) as pool:
            made = list(pool.map(make, enumerate(s["lines"], 1)))
        for i, text, pause, dur, words in made:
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
