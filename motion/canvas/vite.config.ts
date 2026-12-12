import mcPlugin from '@motion-canvas/vite-plugin';
import ffmpegPlugin from '@motion-canvas/ffmpeg';
import {readdirSync} from 'node:fs';
import {defineConfig} from 'vite';

// One project per video: every src/projects/<name>.ts is a video, rendered to output/<name>.mp4.
const projects = readdirSync('./src/projects').filter(f => f.endsWith('.ts')).map(f => `./src/projects/${f}`);

// both plugins are CommonJS; under "type": "module" their function sits on .default
const motionCanvas = (mcPlugin as any).default ?? mcPlugin;
const ffmpeg = (ffmpegPlugin as any).default ?? ffmpegPlugin;

export default defineConfig({
  plugins: [motionCanvas({project: projects}), ffmpeg()],
  // the voice timings and brand fonts live in ../remotion
  server: {fs: {allow: ['..']}},
  // don't inherit the website's PostCSS/Tailwind config from the repo root
  css: {postcss: {}},
});
