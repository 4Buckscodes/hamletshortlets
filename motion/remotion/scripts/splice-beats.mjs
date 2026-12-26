// Redraw only some beats of a finished video, splice them into the existing file, and re-mix the whole soundtrack.
// For a small source fix (one line re-voiced with revoice-in-place.py, one label changed) where no timing moved:
// about a minute for a 2D video instead of a full render. If any line's start moved, do a full render instead.
//
// node scripts/splice-beats.mjs <CompositionId>:<timingId>:<existing.mp4>:<beat>[+<beat>...] [more jobs...]
// Beats count from 0, one per script line. Prints the match (PSNR, dB) between old and new at each seam, above the captions: the frames
// there were not meant to change, so under about 30 means something else moved. Those files are left untouched.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
const req = createRequire(import.meta.url);
const { bundle } = req("@remotion/bundler");
const { openBrowser, renderMedia, selectComposition } = req("@remotion/renderer");
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const ts = readFileSync(path.join(root, "src/vo/timings.ts"), "utf8");
const T = JSON.parse(ts.slice(ts.indexOf("> = ") + 4, ts.lastIndexOf(";")));
const FPS = 30, MIN_DB = Number(process.env.MIN_DB ?? 30);
const chromiumOptions = { gl: "angle" }, browserExecutable = process.env.REMOTION_BROWSER;
const ff = (...a) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...a]);
const psnr = (a, i, b, j) => {
  const r = execFileSync("sh", ["-c", `ffmpeg -hide_banner -i "$1" -i "$2" -filter_complex "[0:v]trim=start_frame=${i}:end_frame=${i + 1},setpts=0,format=yuv420p,crop=iw:ih*0.8:0:0[a];[1:v]trim=start_frame=${j}:end_frame=${j + 1},setpts=0,format=yuv420p,crop=iw:ih*0.8:0:0[b];[a][b]psnr" -f null - 2>&1 | grep -o "average:[^ ]*"`, "_", a, b]).toString();
  return r.includes("inf") ? 99 : Number(r.split(":")[1]);
};
const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts") });
const browser = await openBrowser("chrome", { browserExecutable, chromiumOptions });
let failed = 0;
for (const job of process.argv.slice(2)) {
  const t0 = Date.now(), [id, vid, mp4, b] = job.split(":"), L = T[vid].lines;
  const composition = await selectComposition({ serveUrl, id, puppeteerInstance: browser, chromiumOptions });
  const N = composition.durationInFrames;
  // one unchanged frame before each beat, and up to the last frame before the next line's caption appears (start - 0.06):
  // the old caption may linger into the next beat, but redrawing the next caption too would show a flicker if its style changed
  const ranges = [];
  for (const i of b.split("+").map(Number).sort((x, y) => x - y)) {
    const from = Math.max(0, Math.round((L[i].start - 0.12) * FPS) - 1), to = i + 1 < L.length ? Math.ceil((L[i + 1].start - 0.06) * FPS) - 1 : N - 1;
    const last = ranges.at(-1);
    if (last && from <= last[1] + 1) last[1] = to; else ranges.push([from, to]);
  }
  const wav = `${mp4}.wav`, inputProps = { audioOnly: true }, sound = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, chromiumOptions });
  const parts = ranges.map((_, k) => `${mp4}.p${k}.mp4`), common = { composition, serveUrl, puppeteerInstance: browser, chromiumOptions, logLevel: "error", timeoutInMilliseconds: 180000 };
  await Promise.all([
    renderMedia({ ...common, composition: sound, inputProps, codec: "wav", outputLocation: wav, concurrency: 1 }),
    (async () => { for (const [k, frameRange] of ranges.entries()) await renderMedia({ ...common, codec: "h264", crf: 12, muted: true, frameRange, outputLocation: parts[k], concurrency: Number(process.env.CONC ?? 3) }); })(),
  ]);
  const seams = ranges.map(([from, to], k) => [from > 0 ? psnr(mp4, from, parts[k], 0) : 99, to < N - 1 ? psnr(mp4, to, parts[k], to - from) : 99]);
  const ok = seams.flat().every((d) => d >= MIN_DB);
  if (ok) {
    const inputs = [mp4, ...parts].flatMap((p) => ["-i", p]), f = [], order = []; let at = 0;
    ranges.forEach(([from, to], k) => {
      if (from > at) { f.push(`[0:v]trim=start_frame=${at}:end_frame=${from},setpts=PTS-STARTPTS[o${k}]`); order.push(`[o${k}]`); }
      f.push(`[${k + 1}:v]setpts=PTS-STARTPTS[n${k}]`); order.push(`[n${k}]`); at = to + 1;
    });
    if (at < N) { f.push(`[0:v]trim=start_frame=${at},setpts=PTS-STARTPTS[oz]`); order.push("[oz]"); }
    f.push(`${order.join("")}concat=n=${order.length}:v=1:a=0[v]`);
    ff(...inputs, "-i", wav, "-filter_complex", f.join(";"), "-map", "[v]", "-map", `${parts.length + 1}:a`, "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", String(FPS),
      "-af", "alimiter=limit=0.7:level=false,loudnorm=I=-14:TP=-2:LRA=9", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", `${mp4}.tmp.mp4`);
    const frames = Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", `${mp4}.tmp.mp4`]).toString().trim().replace(",", ""));
    if (frames !== N) throw new Error(`${mp4}: ${frames} frames, expected ${N}`);
    renameSync(`${mp4}.tmp.mp4`, mp4);
  } else failed++;
  [wav, ...parts].forEach((p) => rmSync(p, { force: true }));
  console.log(`${ok ? "spliced" : "NOT CHANGED"} ${path.basename(mp4)} beats ${b} (${ranges.map((r) => r.join("-")).join(", ")} of ${N}) seams ${seams.map((s) => s.map((d) => d.toFixed(0)).join("/")).join(" ")} dB in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await browser.close({ silent: true });
process.exit(failed ? 1 : 0);
