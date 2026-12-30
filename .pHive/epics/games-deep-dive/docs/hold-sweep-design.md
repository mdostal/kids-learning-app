# The held-press sweep: design note (story 02b), draft 2

Source: triage t-105, found with t-102 (PR 354). Added to the games deep dive on 2026-12-26 as story 02b. It changes no game by itself; it is a third sweep beside the guess sweep (01) and the scribble sweep (02).

## 1. Goal

A finger stays on the glass for 50 to 200 ms. Every test and every sweep we have taps with the press and the lift inside one frame (`page.touchscreen.tap`). So nothing we run can see a thing that opens when the finger goes down and is then closed, or answered, when the same finger lifts.

The name card in a room had exactly this in 1.1.2: a child pressed a game's sign, the card opened under her finger, and the lift closed it. No test saw it. His daughter's tablet did.

The goal: a tool that finds every such place, on every screen and in every game, and keeps finding them when new ones are written.

## 2. What "the same" means

For one thing a child can press, from one starting state, the sweep makes two tries:

- **quick**: press and lift at once (what the tests do);
- **held**: press, wait 150 ms, lift (`holdDesign` in `tests/e2e/helpers.ts` shows how: two separate CDP touch events).

It then reads where the game is 1 s and 3 s after the lift: the markers on `#game` (scene, activity, cards, sheets, the tutorial, the round), and what the tap sweep already reads to say what a tap did (`tapAndWatch` in `tools/taps/sweep.mjs`). **Any difference between quick and held is a finding.** A scroll offset that differs by a pixel or two is not (seen on 2026-12-26, harmless); the tolerance is written down once.

A third try covers the fault we actually had, which a fresh screen does not show. From a fresh room, a press on a sign only starts the guide walking, and the card opens after the lift. The fault needs the guide already at the sign. So:

- **again**: after the quick try, close what it opened (the way a child would: Not now, the close button, a tap outside), then press the same thing held. Compare with the quick try's result.

## 3. Where it runs

Reuse, do not rebuild:

- the screens the tap sweep reaches (`tools/taps/screens.mjs`): home map, map sheet, book, grown-ups gate and area, rooms, place cards;
- every game's play screen, opened the way the motion sweep opens it (`openGame` in `tools/motion/sweep.mjs`), with the listening wait off so taps count;
- the things on a screen come from the tap probe (`tools/taps/probe.mjs`).

Not checked by hand so far, and so the point of the story: inside the games, the sticker book, the grown-ups' area, the studios.

## 4. What it produces

- `npm run hold:sweep` with the same flags as the other sweeps where they make sense (`--build`, `--dist`, `--games`, `--screens`, `--out`, `--workers`, `--slow`, `--port`, `--list`).
- A report: one line per finding (screen or game, the thing, quick result, held result, which try), with a before and after crop.
- A known list, exact, as in the guess sweep: a new finding fails the run, and so does a listed finding that is gone.
- Proof it sees the real fault: run against a build of 1.1.2 (main `e5bc1f93`, with `--dist`) it reports the writing room's sign; against dev it does not.

## 5. What the story does with findings

It fixes none blind. Each finding is looked at and named as one of: a fault a child meets (press opens, lift closes or answers), harmless (a press animation still running), or the sweep's own noise. Faults of the first kind that are the same shape as the name card (a catcher that acts on any lift) are fixed in this story with the same rule: a lift only counts on the thing the press began on (`CardPress` in `src/scenes/askCard.ts`). Anything larger gets its own triage entry and stays on the known list.

## 6. Risks

- **Run time.** The tap sweep takes over two hours on a busy dragon. Three tries a thing would triple it. The sweep must run by group and say how long each took; the quick try can be shared with nothing else, but screens with dozens of identical things (letter tiles) can sample.
- **Noise.** Games with timers or random rounds end differently by themselves, and there is no seed to fix a round (see 9, H1). The comparison is of the kind of result, not its content, or the list drowns.
- **Drags.** A held press on a draggable thing is the start of a drag, not a tap. Tracing and drag games are expected to differ; they are listed as such, not as faults.
- **Mouse.** The desktop path (mouse down, wait, up) had the same fault as touch. One pass of `--desktop` on the screens is enough; games are touch-first.

## 7. Open questions

None for the founder. One for the story's research step: whether the motion sweep's way into a game leaves the game in a state where the first round can be compared twice (same seed), or whether the page must be reloaded between tries.

## 8. Scale

Small to medium: one new tool directory, one npm script, a docs section, a unit test for the comparison, and at most a few one-line fixes of the `CardPress` kind. No voice lines, no art, nothing in the first download.

## 9. Answers to the grill (grill-record-hold-sweep.md, round 1)

Where an answer changes a section above, the answer is what holds.

- **V1, words.** A **difference** is what the sweep measures (quick and held end differently). A **fault** is a difference a child meets, judged by a person. The list is `tools/hold/known.json`: every difference found, each with a verdict (`fault` with its triage id, `drag`, `harmless` with a reason). It is exact both ways, like the guess sweep's.
- **V2, a thing.** What the tap probe lists, with the tap sweep's skips kept. Whole-screen catchers are not pressed directly; they are reached two ways: by the "again" try (the press lands on a thing, the lift lands on whatever is then on top), and by the code check below, which lists every catcher's lift handler.
- **H1, no seed.** There is none and this story adds none. Each try starts from a fresh open (`__klaOpenGame` again, or the screen's own way in). The result compared is a signature of kinds, not values: which scene, whether the game is playing, which cards, sheets and panels are open, whether a round was judged (the round or try count moved), whether the game ended. The research step checks that two fresh opens of each game give the same signature after the same quick tap; a game where they do not is listed as "cannot be compared" with the reason, not guessed at.
- **H2, the "again" try.** Only for a thing whose quick try opened something that has a marker (a card, a sheet, a panel, a page). For an answer tile there is nothing to close and no "again" try.
- **H3, how long.** 150 ms for every thing. One more pass at 400 ms on the screens only (not in games): no screen is meant to have a long-press, so anything that ends differently at 400 ms than at 150 ms is listed.
- **H4, answered by the lift.** In scope: the signature has "a round was judged". A press that opens a question and a lift that answers it shows as judged after the held try and not after the quick one.
- **H5, reading the code.** Added as the first half of the tool, and the cheaper one. `tools/hold/lifts.json` lists every lift handler in `src` (90 on the scene's input, 25 on game objects, counted on dev `4aafa13c`), each with a kind: `paired` (counts only if the press began on the same thing), `drag-end`, `stroke-end`, `scroll-end`, or `any-lift`, and a reason. A unit test fails when `src` has a lift handler the list does not, and when an `any-lift` entry has no triage id. So a new handler has to be classified before it merges.
- **T1, time against coverage.** The code check is complete and takes seconds; it runs in the unit suite on every pull request. The browser sweep covers every thing on the screens and, in a game, every kind of thing (twelve letter tiles are one kind: the first and the last are pressed). The reviewer's run on a pull request is the code check plus the browser sweep for the games the pull request touches; all of it before a release.
- **T2, fixes.** At most five handlers, all of the name card's shape (a catcher that acts on any lift), fixed with the same rule. Anything more, or of another shape, gets a triage entry, stays on the known list as a fault, and is planned as its own story. The reviewer decides at review.
- **C1, tools in the repo.** `--url <site>` is in scope for the screens, as in the tap sweep, with the Vercel bypass header taken from the environment for previews. That replaces the scratch script used for t-102. The driver for a signed Android build in the emulator stays out: a release build has no DevTools, so it is a different tool (noted for triage).
