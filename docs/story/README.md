# The build story

This folder is Ramble Hollow's own record of how it was built: a dated timeline of what changed, pictures of each step, and the work and compute behind it. It is raw material for a launch video, a blog and posts. Copy any part of it; everything here is public-safe (see "Rules" below).

Open [`index.html`](index.html) in a browser: it is one self-contained page, with no requests to other sites.

| File | What it is |
| --- | --- |
| `timeline.json` | Eras and dated entries: milestones, archive pictures, captures and rebuilds. Checked by `tests/unit/story.test.ts`. |
| `shots/<date>-<label>/` | The pictures, as JPGs about 1280 wide and at most 250 KB each. |
| `spend.json`, `spend.csv` | Work and compute per day (UTC): commits, lines, merged PRs, who made them, Claude Code tokens, Vercel deployments, generated pictures. |
| `index.html` | The story page, made from the two JSON files by `tools/story/page.mjs`. |

## The eras

The founder's words for the arc were "this weird 2D world to an ISO to an ISO with 3D overlays to interactions to Ariadne cleaning up the UI". The history agrees, with one correction: the eras overlap. The first interactions (garden, sled, ice pond, the guide you can drag and fly) landed on 12-08 and 12-09, before the 3D plush cast (12-15), and the big wave of interactions came after it (12-16).

| Era | Dates (2026) | In one line |
| --- | --- | --- |
| A flat 2D world | Nov 28 – Dec 5 | A sticker-style hub with doors; ten worlds and 100+ games in a week. |
| The painted isometric village (the Lantern look) | Dec 2 – Dec 14 | A painted, tiled winter village, games on the map, a puppet guide that turns like a round body. |
| Painted 3D overlays: the plush cast | Dec 5 – Dec 18 | A proof picked baked 3D over live three.js; on 12-15 the cast became 3D plush toys with a swoop-in arrival. |
| Ramble Hollow Classic (side) | from Dec 5 | The flat look as its own app, so kids can choose; it left the main app on 12-12. |
| Interactions: a world you can poke | from Dec 8 | Sled, ice pond, a guide that flies; then a grounded walk, doorway moments, a cocoa sled, a shop. |
| Ariadne cleans up the UI | from Dec 14 | Audits cut the grown-ups menu and clutter; on 12-18 a mockup redo of the top bar, sticker book, map and place card. |
| The stores, and a child's play-tests | from Dec 22 | The Christmas release, versions 1.0.0 to 1.1.1 and both store reviews; then the fixes that came from watching a child play. |

## Where the pictures come from

Each picture has a `source`:

- `archive`: a screenshot made at the time (PR screenshots in `docs/media`, review and check shots).
- `rebuilt`: an old commit built today and captured with the shot list (`then-and-now`). The game is the one of that day, but the capture was made later.
- `capture`: the shot list run on a live site at the time.
- `mockup`: a design mockup, not the running game.
- `art`: a proof page, model sheet or website picture, not a game screen.

## How to add to it

Run these from the repo root. Each one updates `timeline.json` and `index.html`.

**After a look or UI change, or when an epic merges:**

```sh
npm run story:capture -- --label <name>      # the shot list on production (the default URL)
npm run story:spend                           # refresh spend.json and spend.csv
```

- `story:capture` opens the site as the tablet does (1180x820, 2x, touch, no service worker). It takes the shot list: first load, home with the top bar, the map, a place reached from the map, the sticker book and one game, and (on builds that have them) a place's card, today's path and the grown-ups' gate. A screen that build does not have is skipped, and the entry says so. Run it once per change, not in a loop: it makes about five page loads on the live site.
- To capture a protected Vercel preview, add `--url <preview url> --bypass-file <file holding the protection bypass secret>`. The secret is sent as a header and is never printed or written down. The preview's address is not written down either; the entry just says `preview`.
- `--era <id>` puts the entry in an era other than the one its date falls in. `--what "<one line>"` says what changed.

**Pictures that already exist** (a PR's screenshots, a mockup):

```sh
npm run story:add -- --entry archive-<name> --date 2026-12-20 --source archive \
  path/to/a.png="Caption" path/to/b.png="Caption"
```

To show a before-and-after pair on the page, caption the two pictures `Before: <thing>` and `After: <thing>` (or `After (mockup): <thing>`) in the same era.

**An era with no pictures from the time:**

```sh
npm run story:then -- <commit> --label <name> --era <era-id>
```

This checks the commit out into a temporary worktree in the story scratch folder (`STORY_SCRATCH`, outside the repo), builds it, serves it on 127.0.0.1:4398, runs the shot list, then stops the server and removes the worktree. Run one at a time. If the commit does not build, the entry says so and the era keeps its archive pictures.

**A new era:** add it to `eras` in `timeline.json` (eras stay in order of their start date; `track: "side"` for a spin-off), with a `cover` picture. Then `npm run story:page`.

**A milestone:** add an entry with `kind: "milestone"`, the PR numbers and merge commits, and one plain line in `what`. Entries stay in date order; the unit test says where one is out of place.

## How spend is counted

`tools/story/spend.mjs` writes one row per UTC day:

- **Commits and lines:** non-merge commits on `origin/dev` and `origin/main`. Lockfiles and binary files are not counted in lines.
- **Merged PRs:** from `gh pr list`.
- **Who made them:**
  - Co-Authored-By trailers give the Claude model.
  - `Pantheon <agent> (PANT-…)` authors are Multica agents, with the provider read from the agent's name (codex, gemini, grok, kimi, qwen, glm, claude; `default` when the name does not say).
  - `hive` and `t3-code` come from the author name.
  - A commit with no agent on it counts as `person`. People are never named.
- **Claude Code tokens:** summed from the Claude Code transcripts on the build machine whose folder or working directory is this project. The tool reads only the numbers in each reply's `usage`, never any message text. This covers local Claude Code sessions only. Multica agents on other providers and the image tools show up as commits and pictures, not tokens, so a day with few tokens can still have been a busy day.
- **Dollars:** an estimate at API list prices, from the price table in `spend.mjs`. The table cites its source and the date it was checked. Work on a subscription plan is not billed per token, so the figure says what the same tokens would cost on the API, not what was paid.
- **Deployments:** from `npm run vercel -- ls`, read for dates and states only. The CLI's ages are rounded, so a deployment near midnight can land on the next day.
- **Generated pictures:** shipped pictures whose provenance file names an image model. This is a floor, not every attempt.

## Rules

- Public-safe: no secrets, tokens or bypass values; no email addresses; no names of people (git handles and agent names are fine); no transcript text; no private preview addresses. `tests/unit/story.test.ts` checks the story files for these.
- Not in the app: this folder is outside `public/`, and nothing in the app imports it, so the app build never ships it.
- Small: keep `shots/` under about 40 MB. Pick the few pictures that show a change, not every screenshot.
- The tools are in `tools/story/`; scratch (old worktrees, logs, npm cache) goes to `STORY_SCRATCH`, never into the repo.
