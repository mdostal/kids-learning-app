#!/usr/bin/env bash
# Encode the village3d test render, the same way as tools/arrival/encode.sh (H.264 High@4.0,
# yuv420p, two-pass, +faststart, keyframes on frame 0 and the first held frame) but at 25 fps and
# any length (the test move is 75 frames = 3.0 s).
#
#   tools/village3d/encode.sh $VILLAGE3D_SCRATCH/render/frames $VILLAGE3D_SCRATCH/review/village3d-test.mp4
set -euo pipefail
frames=${1:?frames dir}
out=${2:?output mp4}
fps=${FPS:-25}
hold=${HOLD:-5}
rate=${RATE:-4600k}
: "${TMPDIR:=/pantheon/scratch/tmp}"

count=$(find "$frames" -maxdepth 1 -name '*.png' | wc -l | tr -d ' ')
[ "$count" -ge 10 ] || { echo "encode: only $count frames" >&2; exit 1; }
held=$((count - hold))
first=$(find "$frames" -maxdepth 1 -name '*.png' | sort | head -1)
start=$(basename "$first" .png | sed 's/^0*//')

log=$(mktemp -d "$TMPDIR/v3d-enc.XXXXXX")/pass
common=(-y -v error -framerate "$fps" -start_number "${start:-0}" -i "$frames/%04d.png"
  -an -c:v libx264 -profile:v high -level:v 4.0 -pix_fmt yuv420p -b:v "$rate"
  -g 999 -keyint_min 999 -sc_threshold 0 -force_key_frames "expr:eq(n,0)+eq(n,$held)"
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -passlogfile "$log")
mkdir -p "$(dirname "$out")"
nice -n 10 ffmpeg "${common[@]}" -pass 1 -f mp4 /dev/null
nice -n 10 ffmpeg "${common[@]}" -pass 2 -movflags +faststart "$out"
rm -rf "$(dirname "$log")"
ls -l "$out"
