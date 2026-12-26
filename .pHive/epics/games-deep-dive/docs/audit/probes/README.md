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
