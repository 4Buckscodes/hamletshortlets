#!/usr/bin/env bash
# QA a rendered HAMLET video: contact sheet of real frames + duration, peak and loudness.
# Usage: qa.sh <video.mp4> <outdir> [extra timestamps in seconds...]
#   Without extra timestamps it samples 12 evenly spaced frames (skipping the very first and last).
#   Add timestamps around cuts and transitions, where problems hide: qa.sh film.mp4 /tmp/qa 39.5 40.4 41.0
set -euo pipefail
vid=${1:?video path}; out=${2:?output directory}; shift 2
mkdir -p "$out"
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$vid")
stamps=("$@")
if [ ${#stamps[@]} -eq 0 ]; then
  for i in $(seq 0 11); do stamps+=("$(python3 -c "print(round(0.6 + ($dur - 1.2) * $i / 11, 2))")"); done
fi
find "$out" -maxdepth 1 -name 'qa_*.png' -delete
n=0
for t in "${stamps[@]}"; do
  n=$((n + 1))
  ffmpeg -y -loglevel error -ss "$t" -i "$vid" -frames:v 1 -vf "scale=270:480,drawtext=text='${t}s':x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6" "$out/qa_$(printf %02d $n).png" 2>/dev/null \
    || ffmpeg -y -loglevel error -ss "$t" -i "$vid" -frames:v 1 -vf "scale=270:480" "$out/qa_$(printf %02d $n).png"
done
cols=$(( n < 6 ? n : 6 )); rows=$(( (n + cols - 1) / cols ))
ffmpeg -y -loglevel error -pattern_type glob -i "$out/qa_*.png" -filter_complex "tile=${cols}x${rows}" -frames:v 1 "$out/sheet.png"
peak=$(ffmpeg -i "$vid" -af volumedetect -f null - 2>&1 | grep max_volume | sed 's/.*max_volume: //' || true)
lufs=$(ffmpeg -i "$vid" -af ebur128 -f null - 2>&1 | grep -A1 "Integrated loudness" | grep " I:" | tail -1 | sed 's/.*I: *//' || true)
video=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate -of csv=p=0 "$vid")
audio=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate -of csv=p=0 "$vid" || true)
echo "file      $vid"
echo "duration  ${dur}s"
echo "video     $video"
echo "audio     ${audio:-NONE}"
echo "peak      ${peak:-no audio}   (expect about -2 dB)"
echo "loudness  ${lufs:-no audio}   (expect about -14 LUFS)"
echo "sheet     $out/sheet.png  ($n frames)"
