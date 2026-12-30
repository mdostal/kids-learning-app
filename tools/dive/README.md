# Walk-through tools (tools/dive)

A walk-through plays one game start to end the way a person would and writes down, for every step, what was
done, the words the game said aloud because of it, and a picture. A deep dive (a panel of personas, a code
audit, a designer) then judges the game from that record instead of from memory.

## Run one

```sh
# against a site that is already being served (one build, many walks)
DIVE_OUT=/pantheon/scratch/kids-learning-app/<task>/walk DIVE_URL=http://127.0.0.1:4396/ \
  npx playwright test --config tools/dive/playwright.config.ts train

# or let it build and serve the game itself, like the browser tests (set E2E_PORT to this checkout's port)
DIVE_OUT=... E2E_PORT=4396 npx playwright test --config tools/dive/playwright.config.ts train
```

Output in `DIVE_OUT`: `NN-<step>.jpg` (1180 by 820, the tablet's view), `steps.json` and `steps.md` (a table:
what was done, what was said aloud, the picture, a note).

A static server is enough for `DIVE_URL` (`python3 -m http.server 4396 --bind 127.0.0.1 --directory dist`);
`vite preview` refuses to start a second server for one checkout.

## Write one

Add `<game>.dive.ts` beside `train.dive.ts`. Use `walk(page, out, title)` from `walk.ts`:

- `step(id, did, act, settleMs)` runs one action, waits `settleMs`, takes the picture and notes the lines spoken
  since the step before. `did` is a plain sentence a person who has never seen the game can follow. Return a
  string from `act` to add a note (a count read from the page, what a button's name is).
- A step that cannot be done as written gives up after 8 seconds, is written down as "COULD NOT", and the walk
  goes on. That is often a finding: in the train table's first walk, the squares under the rack could not be
  tapped.
- Walk it as the people who struggle do, not as the test does: tap the wrong thing, tap the same thing again,
  cover everything, rub everything out, press every button on an empty table.
- Call `done()` at the end.

Speech is recorded the way the browser tests record it (`recordSpeech` in tests/e2e/helpers.ts), so call it
before the page loads.
