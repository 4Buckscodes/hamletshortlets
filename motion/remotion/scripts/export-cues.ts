// Print the on-screen caption cues (the same chunks and word times as <Captions>) as JSON.
// Run: npx tsx scripts/export-cues.ts <vid> [untilSeconds] [skipLineIndices e.g. 3,9]
import { buildCues } from "../src/kit/cues";

const [vid, until, skip] = process.argv.slice(2);
const cues = buildCues(vid, until ? Number(until) : Infinity, skip ? skip.split(",").map(Number) : []);
process.stdout.write(JSON.stringify(cues));
