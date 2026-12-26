#!/usr/bin/env bash
# Replace only the sound of a finished render (voice levels, music, sound effects). The picture is copied untouched,
# so it takes seconds instead of minutes. Don't use it after a re-voice: that moves the cuts and needs a full render.
# scripts/reaudio.sh <CompositionId> <existing.mp4>
set -euo pipefail
id=$1; vid=$2; wav="$vid.wav"; args=(--codec=wav --props='{"audioOnly":true}')
[ -n "${REMOTION_BROWSER:-}" ] && args+=(--browser-executable="$REMOTION_BROWSER")
npx remotion render "$id" "$wav" "${args[@]}" 2>&1 | grep -E "^\+|rror" || true
ffmpeg -y -loglevel error -i "$vid" -i "$wav" -map 0:v -map 1:a -c:v copy -af "alimiter=limit=0.7:level=false,loudnorm=I=-14:TP=-2:LRA=9" -ar 48000 -c:a aac -b:a 192k -movflags +faststart "$vid.tmp.mp4"
mv "$vid.tmp.mp4" "$vid"; rm -f "$wav"
echo "$vid $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$vid")s $(ffmpeg -i "$vid" -af volumedetect -f null - 2>&1 | grep max_volume | sed 's/.*max_volume/max/')"
