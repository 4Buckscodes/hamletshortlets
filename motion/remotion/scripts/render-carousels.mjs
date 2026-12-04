// Render every carousel slide: node scripts/render-carousels.mjs <bundleDir>
import { renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import { CAROUSELS } from "../src/social/carousels.ts";
const serveUrl = process.argv[2];
const browserExecutable = process.env.REMOTION_BROWSER;
for (const [c, car] of CAROUSELS.entries()) {
  const dir = `out/carousels/${String(c + 1).padStart(2, "0")}-${car.id}`;
  mkdirSync(dir, { recursive: true });
  for (let s = 0; s < car.slides.length; s++) {
    const inputProps = { c, s };
    const composition = await selectComposition({ serveUrl, id: "Carousel", inputProps, browserExecutable });
    await renderStill({ composition, serveUrl, output: `${dir}/slide-${String(s + 1).padStart(2, "0")}.png`, inputProps, browserExecutable });
  }
  console.log(dir, car.slides.length, "slides");
}
