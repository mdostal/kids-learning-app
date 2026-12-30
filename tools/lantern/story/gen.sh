#!/bin/sh
# Paint one 3x3 sheet of story props (tools/lantern/story/README.md).
# usage (on dragon):
#   PATH=/pantheon/bin:$PATH dostal-tools-internal with-keys gemini -- tools/lantern/story/gen.sh <a|b|c> <out dir> [count]
# Builds the prompt from art/story/common.txt + the sheet's backdrop + art/story/sheet-<id>.prompt.txt,
# writes it next to the images (<out dir>/sheet-<id>-<ts>.prompt.txt) and makes [count] takes
# (default 2) with `dostal-tools art generate-image`, each with a .meta.json (prompt, model, references).
# EXTRA_REFS="a b" adds reference images after the usual three (say, a kept sheet, to match it).
# Look at every take full size; copy the one you keep (and its .meta.json) into art/story/.
set -eu
SHEET=$1
OUT=$2
COUNT=${3:-2}
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
TS=$(date -u +%Y%m%dT%H%M%SZ)
NAME="sheet-$SHEET-$TS"
mkdir -p "$OUT"
# Navy, not pale: on a pale backdrop the model drew flat illustrations, not the rendered toy look.
# BACKDROP=... picks another (sheet d: green, since the slate-blue pot is too near navy to key out).
BG=${BACKDROP:-'A flat, even, deep twilight-navy background (#1F2F66), so white steam, snow and cream things stand out.'}
PROMPT="$OUT/$NAME.prompt.txt"
{ cat "$ROOT/art/story/common.txt"; sed "s|^BACKDROP\$|$BG|" "$ROOT/art/story/sheet-$SHEET.prompt.txt"; } > "$PROMPT"
cd "$ROOT"
dostal-tools art generate-image --provider gemini --prompt-file "$PROMPT" --aspect 1:1 --size 2K --count "$COUNT" \
  --ref public/assets/lantern/props/home-props.webp \
  --ref public/assets/lantern/story/star.webp \
  --ref art/characters/pip/model-sheet/pip_plush_sheet.png \
  $(for r in ${EXTRA_REFS:-}; do printf -- '--ref %s ' "$r"; done) \
  --out "$OUT" --name "$NAME"
