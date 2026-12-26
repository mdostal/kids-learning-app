# Probes

Small scripts used to plan this epic, kept so a story run later can read and reuse them. None is part of the game or its tests.

| File | What it worked out |
|---|---|
| `bars.mjs`, `bars.txt` | Grill 1: how many made-up children clear a bar "K of the last W" by answers on screen |
| `turns.mjs`, `turns.txt` | Grill 1: the turn at every corner of the letter and shape models |
| `bars2.mjs`, `bars2.txt` | Grill 2: the same bars counted by sittings of 1 to 6 rounds |
| `ladder.mjs`, `ladder.txt` | Grill 2: draft 2's ladder played by made-up children (draft 3 changed the ladder) |
| `oneside.mjs`, `oneside.txt` | Grill 2: the child who always taps one side |
| `bars3.mjs`, `bars3.txt` | Draft 3: the bars counted in recorded rounds; the numbers in Rule 5 |
| `writing-drawing-probe.test.ts.txt` | The audit's drawing probe (rename to `.test.ts` under `tests/unit` to run it) |

Run a script with `node <file>`.

## What took their place

Since story 01 the guess sweep (`npm run guess:sweep`, `tools/guess`, docs/dev.md "The guess sweep") does this work on the game itself: made-up children play every game's real rules through the sitting book into a real record. The arithmetic of `bars3.mjs`, `pairs.mjs` and `puzzle-check.mjs` (how many children clear a bar "K of the last W" within so many recorded rounds) lives on as `shareUp` in `tools/guess/exact.ts`, and `tests/unit/guessSweep.test.ts` holds it to the figures in Rule 5 (16.2, 86.3, 89.6). Nothing the sweep needs is in this folder; the scripts stay as the record of how the plan's numbers were found.
