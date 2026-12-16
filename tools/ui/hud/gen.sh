#!/bin/sh
# Paint the sculpted HUD set as one 3x2 sheet (PANT-2661, #177; plan: docs/plan/plushie-parity-and-sculpted-hud.md section 5).
# usage: tools/ui/hud/gen.sh   (key: GEMINI_API_KEY, or PROVIDER=openrouter with OPENROUTER_API_KEY)
# Writes art/ui/hud/hud-sheet-<ts>.png and its .meta.json. Run cut.py on the sheet you pick.
set -eu
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
HERE="$ROOT/tools/ui/hud"
TS=$(date -u +%Y%m%dT%H%M%SZ)
OUT="$ROOT/art/ui/hud/hud-sheet-$TS.png"
mkdir -p "$ROOT/art/ui/hud"
ASPECT=3:2 python3 "$ROOT/tools/lantern/places/gen.py" "$HERE/prompt.txt" "$OUT" 2K \
  "$ROOT/docs/brand/icon-4.jpg" "$ROOT/docs/brand/wordmark-1.jpg"
python3 - "$OUT" "$HERE/prompt.txt" "$TS" <<'PY'
import json, os, sys
out, prompt, ts = sys.argv[1:]
json.dump({
    'model': os.environ.get('MODEL', 'gemini-3-pro-image'),
    'provider': 'openrouter' if os.environ.get('PROVIDER') == 'openrouter' else 'gemini',
    'prompt': open(prompt).read(),
    'references': ['docs/brand/icon-4.jpg', 'docs/brand/wordmark-1.jpg'],
    'size': '2K', 'aspect': '3:2', 'seed': None, 'date': ts,
    'cost_usd': None, 'approved_by': None,
}, open(out + '.meta.json', 'w'), indent=2)
PY
echo "$OUT"
