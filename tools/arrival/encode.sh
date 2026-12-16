#!/usr/bin/env bash
# Encode the rendered frames into the arrival clip (PANT-2665, plan §3.2):
# H.264 High@4.0, yuv420p, 24 fps, 1180x820, no audio, +faststart, two-pass to about 4.6 Mbit/s.
# Keyframes at frame 0 and on the first held frame, so a tap-to-cut seek decodes at once.
#
#   tools/arrival/encode.sh build/arrival/frames public/assets/lantern/arrival/lantern-hollow.mp4
set -euo pipefail
frames=${1:?frames dir}
out=${2:?output mp4}
fps=24
hold=6
rate=${RATE:-4600k}

count=$(find "$frames" -maxdepth 1 -name '*.png' | wc -l | tr -d ' ')
[ "$count" -ge 43 ] && [ "$count" -le 58 ] || { echo "encode: $count frames, want 43..58" >&2; exit 1; }
held=$((count - hold))
first=$(find "$frames" -maxdepth 1 -name '*.png' | sort | head -1)
start=$(basename "$first" .png | sed 's/^0*//')

log=$(mktemp -d)/pass
common=(-y -v error -framerate "$fps" -start_number "${start:-0}" -i "$frames/%04d.png"
  -an -c:v libx264 -profile:v high -level:v 4.0 -pix_fmt yuv420p -b:v "$rate"
  -g 999 -keyint_min 999 -sc_threshold 0 -force_key_frames "expr:eq(n,0)+eq(n,$held)"
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -passlogfile "$log")
ffmpeg "${common[@]}" -pass 1 -f mp4 /dev/null
ffmpeg "${common[@]}" -pass 2 -movflags +faststart "$out"
rm -rf "$(dirname "$log")"
ls -l "$out"
