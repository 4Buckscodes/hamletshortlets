// Render transparent 3D Ade stills: node scripts/ade-toy.mjs <outdir> name:outfit:pose:expr:turn[:solo|printout|key] ...
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import path from "node:path";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const jobs = process.argv.slice(3).map((j) => { const [name, outfit, pose, expr, turn, scene = "solo"] = j.split(":"); return { name, props: { outfit, pose, expr, turn: Number(turn), scene } }; });
const browserExecutable = process.env.REMOTION_BROWSER;
const chromiumOptions = { gl: process.env.REMOTION_GL || "angle" };
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
for (const { name, props } of jobs) {
  const composition = await selectComposition({ serveUrl, id: props.scene === "printout" ? "AdeHook" : props.scene === "key" ? "GoldKey" : "AdeToy", inputProps: props, browserExecutable, chromiumOptions });
  await renderStill({ composition, serveUrl, frame: 0, inputProps: props, output: `${out}/${name}.png`, imageFormat: "png", browserExecutable, chromiumOptions });
  console.log("rendered", name);
}
