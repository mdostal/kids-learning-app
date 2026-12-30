# Review: ow-08, tools for a column

Independent review of `feat/ow-08-the-west` at f0f9ba85 against origin/dev, 2026-12-30. Skills: `skills/verify/SKILL.md`, `skills/review/SKILL.md`. No paid call and no network. All breaks and trial runs were made in a copy, since removed. Paths are in `tools/lantern/world/` unless given.

## Verify evidence

| Criterion | Status | Evidence |
|---|---|---|
| AC1 strips in pink, plain bands, windows, `--dry` sends nothing | supported | `extend_col.py:127-161`, `:224-225`; `test_extend_col.py:170-210`. Also run on the real tiles: three windows of 2752 x 1536, nothing sent |
| AC2 a kept tile changes only inside its mask; a new tile is whole and both sizes come from one master | supported | `extend_col.py:282-297`; `test_extend_col.py:233-285`. On the real tiles at full size, with a stand-in take: 0 pixels changed outside the mask in all four tiles of column -1, small and large (25 s, 2 GB) |
| AC3 colours matched against the picture without the pink | supported | `extend_col.py:251-263`; `test_extend_col.py:287-296` |
| AC4 counts pictures and refuses the one that would pass the limit | supported for one OUT folder | `extend_col.py:184-200`, `:222-226`, `:247`; `test_extend_col.py:303-338`. The count does not follow the work to another folder: finding 1 |
| AC5 join meter, 14 steps, 12.8 and 5.2 | supported | `join_meter.py:14-23`; `test_join_meter.py:46-73`. Run on today's shipped tiles: `-2,1\|-1,1 12.8`, `-2,0\|-1,0 5.2` |
| AC6 README sections; copies of the open block held level | supported | `README.md` "Opening a new column", "Measuring the joins"; `test_open_block.py:24-52`. Nothing runs that test by itself: finding 7 |
| Command: `python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'` | supported | 39 tests, OK, exit 0 |
| `extend_row.py` unchanged | supported | no difference from origin/dev |

8 supported, 0 failed, 0 absent.

## The painter call that no test runs

Read: `extend_col.py:170-181`, `gen.sh`, `with_keys.py` and `generate_image.py` of the image tool. The arguments are the same as in `restore_block.paint`, which `extend_row.py` used for the south (15 pictures, all 5504 x 3072, saved as `take-01.jpg`). **It should work.** It makes one request a picture and never retries. The real `send` was then run with a stand-in for `gen.sh`:

| What happens | Result |
|---|---|
| Provider error or no picture | Counted, message shown, the others go on. `paint` still exits 0 |
| Reply with two pictures (`take-01-1.jpg`, `take-01-2.jpg`) or a WebP | Called "no picture", though it is paid for and on disk (finding 4) |
| Wrong size or shape | Saved as "ok" and composed without a word (finding 2) |
| Ctrl-C | The three in flight are lost but counted; no more are sent |
| Terminated (SIGTERM, a tool's time limit) | Counted; the painter finishes on its own into `raw<n>/`; the next run pays for the same takes again (finding 4) |

## Findings

### Major: fix before the first paid picture

1. **[correctness, money] The limit starts again at $0 in a new OUT folder, and the tool itself sends you there.** `extend_col.py:138` says "move them away or use another OUT"; `spent.json` lives in OUT (`:186`). *Case:* takes are poor, a path is changed, `sketch` refuses, OUT is changed. Run here with three OUT folders and `--limit 2.50`: 27 pictures, $7.29, no refusal. This is likely: the south used `row2`, `row2b` and `row2c`. The README says the limit is for one folder, but ow-09's $5 is for the whole west. Keep one count for the working folder (or a named ledger), or at least drop "use another OUT" from the message.

2. **[correctness, paint] A picture of the wrong size or shape is accepted in silence.** `:238` saves whatever came and `:259-263` stretches it. *Case:* a 512 x 512 square, and a picture half the size of the window, both gave "ok", composed with exit 0 and "drift median 0.0". A 1K reply would become the blurred master of column -2, sharp tiles included. `restore_block.review` printed the size of each take; this tool has no review step. Refuse a take that is not 16:9 or is smaller than the master window, and keep the raw file.

3. **[correctness, paint] "Copy them over" also copies old tiles of the south.** `:294-297` writes to the shared `extended/` and `extended2x/`, and `README.md:91` says to copy them over `tiles/`. *Case, on today's working folder:* `extended/0_2.png` and `1_2.png` are from before the colour repair of 12-29 and differ from `tiles/` in 104,926 and 3,019 pixels (by up to 155 and 208 levels); the large ones differ too. Copying the folders undoes that repair in the working tiles, and the next build of all tiles ships it. `ONLY=` only hides it for one build. Write into OUT, or print the exact files to copy.

### Moderate

4. **[correctness, money] Paid pictures on disk are not picked up.** `:173`, `:178`, `:221`. *Case:* the run was terminated with three pictures in flight; all three arrived in `raw1` to `raw3`; the next run sent the same three again ($0.81). Nine 4K pictures can outlast a shell time limit, so this can happen. Before sending, use a finished `raw<n>/` picture that has no take, and look for any `take-01*` file.

5. **[correctness, paint] A take that moved things is not stopped, and only the median drift is printed.** `:262`. *Case:* a take shifted sideways by 20 px gave "drift median 20.0 px", wrote all tiles and exited 0. `restore_block.py` rejects at 6 px on the largest value; `extend_row.py` prints the largest. A shift in one corner leaves the median at 0. New paths do move blocks, so print the largest with its place rather than refuse on it.

6. **[clarity, paint] The outer edge of new tiles is left unwatched.** Design section 13, H6: they must fit the closed tiles no worse than today. `sketch` warns only about kept tiles (`:152-160`), and the README's measuring command (`README.md:95`, `cols=[-2, -1]`) leaves out every join to column -3: `measure` needs both tiles in `cols`. *Case:* a new hard line on -3,1|-2,1 shows in neither. Use `cols=[-3, -2, -1, 0]` and `rows=[-2, ..., 3]`, and name new tiles in the warning.

7. **[testing] Nothing runs the Python tests.** Neither `package.json`, `.github` nor `scripts/verify.mjs` calls them. *Case:* ow-10 changes `OPEN_BLOCK` in `tileBlocks.ts` and forgets `c3.py`; every automatic check stays green.

8. **[testing] The safeguards against losing money or paint have no test**; see the breaks below. The code is right today, but a later edit could remove them unseen.

### Minor

9. **[money]** With a bad key all pictures of the run are tried and counted at $0.27 although nothing was charged, and `paint` exits 0 (`:239-248`). *Case:* "401 from the provider" on all three: `spent.json` says $0.81. Safe for money, but nine such failures use up $2.43 of the limit. Stop after the first round fails, and exit with an error when a take is missing.
10. **[paint]** A new tile that touches a kept tile where no gap is named gets a hard edge (`:117-118`, `:284-285`). *Case (read, not run):* `gaps: []` with `new: [[-2, 0]]`. The README says to name every strip; `sketch` could warn.

## Deliberate breaks

**Caught (10):** no colour match; colours matched with the pink; mask not applied to the large tile; small tile without its old pixels; kept large tile made from the small one; limit one picture too high; a second try that is not counted; 2K in place of 4K; the meter with six steps; the meter without conversion from whole numbers.

**Missed (13):**
- Money: cost written down after the picture instead of before; no lock against two runs at once; all takes of one window first; a stale picture passed off as the new one; another model.
- Paint: takes swapped under a new sketch; the paths file no longer compared; hard edge in place of the fade; two windows joined the wrong way round; no blend between windows; `compose` always using take 1; colours of windows 2 and 3 matched against window 1.
- Input: a misspelt key accepted.

The window mistakes slip through because all test takes are cut from one picture and are all named take 1. I ran `compose` with a different mark in each window: every row came from the right window, so the code is correct.

## Not checked

The real painter, its price today, its reply size and picture quality; the browser and node suites. Memory and time were measured with stand-in takes only.

## Verdict

**needs_revision.** Every criterion is met and `compose` keeps finished paint exactly. Findings 1 to 3 can each cost real money past the $5 or put wrong paint in the working tiles without a warning, so they come before ow-09 paints. 4 to 6 are small and worth doing in the same pass.

skill_invoked: skills/verify/SKILL.md, skills/review/SKILL.md

## After the review (orchestrator, same day)

All ten findings are fixed. One count for the working folder; a picture of the wrong shape or size is refused; composed tiles go into OUT; pictures from a stopped run are used and not paid for again; the largest shift is printed with its place; the measuring command takes in the closed tiles; the Python tests run on every pull request; three failures with nothing to show stop the run; a hard line where a new tile meets a kept one is announced.

Eleven tests were added, 50 in all, passing. Twelve of the thirteen breaks listed as missed have a test that catches them; I put these back one at a time, with one more (any picture size accepted), and each was caught. Not covered: colours of windows 2 and 3 matched against window 1.
