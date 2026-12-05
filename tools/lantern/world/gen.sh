#!/bin/sh
# usage: gen.sh <model> <prompt-file> <size> <out-dir> <name> <ref>...
export TMPDIR=/pantheon/scratch/tmp PATH=/pantheon/bin:$PATH
model=$1; prompt=$2; size=$3; out=$4; name=$5; shift 5
refs=""; for r in "$@"; do refs="$refs --ref $r"; done
exec dostal-tools-internal with-keys gemini -- dostal-tools art generate-image --provider gemini --model "$model" --prompt-file "$prompt" $refs --aspect 16:9 --size "$size" --out "$out" --name "$name"
