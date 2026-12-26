// Render a still at the middle of every voice line: node scripts/stills.mjs <outdir> [compId...]
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const ids = process.argv.slice(3).length ? process.argv.slice(3) : ["EmptyNights", "YourRules", "LondonLekki"];
const key = { ShootFilm: "useShoot", RestFilm: "useRest", WeddingFilm: "useWedding", LightFilm: "useLight", WorkFilm: "useWork", TechFilm: "useTech", EmptyNights: "emptyNights", YourRules: "yourRules", LondonLekki: "londonLekki", AgentEarn: "agentEarn", AgentNetwork: "agentNetwork", GuestPhotos: "guestPhotos", GuestDecember: "guestDecember", OwnerExplainer: "explainOwner", ManagerExplainer: "explainManager", GuestExplainer: "explainGuest", HoratioExplainer: "explainHoratio", AgentExplainer: "explainAgent", StoryFilm: "filmStory", MoneyFilm: "filmMoney", MythsFilm: "filmMyths", GlowFilm: "filmGlow", BrandFilm: "filmBrand", ChecklistFilm: "filmChecklist", QAFilm: "filmQA", HeroFilm: "filmHero", RingLight: "viralRingLight", CastDiaspora: "castDiaspora", CastGroupChat: "castGroupChat", CastArrival: "castArrival", CastWeekend: "castWeekend", CastParent: "castParent", CastPrice: "castPrice" };
const ts = readFileSync("src/vo/timings.ts", "utf8"); const T = JSON.parse(ts.slice(ts.indexOf("> = ") + 4, ts.lastIndexOf(";")));
const browserExecutable = process.env.REMOTION_BROWSER;
const chromiumOptions = { gl: process.env.REMOTION_GL || "angle" };
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
// One browser, a few frames at a time. PER_LINE=3 samples each line early, middle and late; FRAMES=12,250 picks exact frames.
const puppeteerInstance = await openBrowser("chrome", { browserExecutable, chromiumOptions });
const shares = Number(process.env.PER_LINE) === 3 ? [0.22, 0.6, 0.97] : [0.7];
const jobs = [];
for (const id of ids) {
  const composition = await selectComposition({ serveUrl, id, puppeteerInstance, chromiumOptions });
  const frames = process.env.FRAMES ? process.env.FRAMES.split(",").map(Number) : T[key[id]].lines.flatMap((l) => shares.map((k) => Math.round((l.start + l.dur * k) * 30))).concat([composition.durationInFrames - 2]);
  frames.forEach((frame, i) => jobs.push(() => renderStill({ composition, serveUrl, frame, output: `${out}/${id}-${i + 1}.png`, puppeteerInstance, chromiumOptions, scale: Number(process.env.SCALE) || 0.5 })));
  console.log(id, frames.join(","));
}
const next = jobs.values();
await Promise.all([0, 1, 2].map(async () => { for (const job of next) await job(); }));
await puppeteerInstance.close({ silent: true });
