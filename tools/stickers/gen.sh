#!/bin/sh
# Paint one sheet of free-play stickers (sticker-playscape epic; see tools/stickers/README.md).
# usage: tools/stickers/gen.sh <sheet number> [provider]     provider: gemini (default) or openrouter
#        tools/stickers/gen.sh page:<page id> [provider]   a play page's backdrop (21:9; cut it with cut-page.py)
#
# Uses `dostal-tools art generate-image` when it is on PATH (on dragon, run this inside
# `dostal-tools-internal with-keys gemini,openrouter -- ...`), else tools/lantern/places/gen.py
# (GEMINI_API_KEY, or PROVIDER=openrouter with OPENROUTER_API_KEY).
# Writes art/stickers/sheet-<n>-<ts>.<png|jpg> and its .meta.json. Review it at full size, then cut it with cut.py.
set -eu
SHEET=$1
PROVIDER=${2:-${PROVIDER:-gemini}}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
TS=$(date -u +%Y%m%dT%H%M%SZ)
DIR="$ROOT/art/stickers"
ASPECT=1:1
case $SHEET in
  page:*) NAME="page-${SHEET#page:}-$TS"; ASPECT=21:9 ;;
  *) NAME="sheet-$SHEET-$TS" ;;
esac
mkdir -p "$DIR"
cd "$ROOT"
PROMPT="$DIR/$NAME.prompt.txt"
python3 "$ROOT/tools/stickers/prompt.py" "$SHEET" "$PROMPT"
REFS="art/characters/pip/model-sheet/pip_plush_sheet.png public/assets/lantern/signs/games/shell-sort.png public/assets/lantern/sticker/star-kite.webp"
if command -v dostal-tools >/dev/null 2>&1; then
  set -- --provider "$PROVIDER" --prompt-file "$PROMPT" --aspect "$ASPECT" --size 2K --out "$DIR" --name "$NAME"
  for r in $REFS; do set -- "$@" --ref "$r"; done
  OUT=$(dostal-tools art generate-image "$@" | tail -n 1)
  # It numbers its images (<name>-01.jpg); keep the plain sheet name.
  EXT=${OUT##*.}
  mv "$OUT" "$DIR/$NAME.$EXT"
  mv "$OUT.meta.json" "$DIR/$NAME.$EXT.meta.json"
  OUT="$DIR/$NAME.$EXT"
  python3 -c 'import json,sys,os; p=sys.argv[1]+".meta.json"; m=json.load(open(p)); m["file"]=os.path.basename(sys.argv[1]); json.dump(m,open(p,"w"),indent=2)' "$OUT"
else
  OUT="$DIR/$NAME.png"
  set --
  for r in $REFS; do set -- "$@" "$ROOT/$r"; done
  ASPECT=$ASPECT PROVIDER=$PROVIDER python3 "$ROOT/tools/lantern/places/gen.py" "$PROMPT" "$OUT" 2K "$@"
  # Some models answer with JPEG whatever the name asks for; name the file for what it holds.
  if [ "$(head -c 2 "$OUT" | od -An -tx1 | tr -d ' ')" = "ffd8" ]; then
    mv "$OUT" "${OUT%.png}.jpg"
    OUT="${OUT%.png}.jpg"
  fi
  python3 - "$OUT" "$PROMPT" "$TS" "$PROVIDER" "$REFS" "$ASPECT" <<'PY'
import json, os, sys
out, prompt, ts, provider, refs, aspect = sys.argv[1:]
json.dump({'model': os.environ.get('MODEL', 'gemini-3-pro-image'), 'provider': provider, 'prompt': open(prompt).read(),
           'references': refs.split(), 'size': '2K', 'aspect': aspect, 'seed': None, 'date': ts}, open(out + '.meta.json', 'w'), indent=2)
PY
fi
rm -f "$PROMPT"
echo "$OUT"
