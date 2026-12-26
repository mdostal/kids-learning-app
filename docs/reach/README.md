# Reach: getting Ramble Hollow and the phonics pack found (PANT-3581)

Free forever, judged on reach only (founder, 2026-12-26). No paid tier, no donation link, no ads or boosts, and **no
analytics in the app or on the sites**. Nothing here sends a message or reaches a person without the founder's yes for
that one action. Agents prepare; the founder signs in, posts and sends.

## Baseline (2026-12-26) and 90-day targets

| | Baseline | Target by 2027-03-26 |
| --- | --- | --- |
| Google Play installs | 0+ | at least 100 |
| App Store | in review since 2026-12-23 | (live) |
| Listings or reviews outside our own sites | none | at least 1 |
| Outside issues or PRs on either repo | none (the phonics pack has 1 outside fork) | at least 1 |
| GitHub | app repo 0 stars, 25 unique visitors in 14 days; phonics pack 0 stars | reported as is |

Report the numbers as they are, from Play Console, App Store Connect and GitHub Insights. Those are the stores' own
counts; nothing is added to the app or sites to measure.

## The public counts

One set, taken from the code on 2026-12-26 and stated the same way in the README, `website/index.html`,
`website/press.html`, `website/engineering.html` and the feed `website/data/ramble-hollow.json`:

| Count | Value | Where it comes from |
| --- | --- | --- |
| Worlds | 10 | `WORLDS` in `src/core/worlds.ts` |
| Activities | 118 (117 kinds) | `allActivities()` over `WORLDS` |
| Spoken lines | 3,098, written "3,000+" | keys under `lines` in `content/lines/*.json` |
| Recorded voice clips | 2,657, written "2,600+" | `.ogg` files under `public/audio/voice` |
| Unit tests | 2,505 in 229 files, written "2,500+" | `npx vitest list` (collected, not run) |
| Commits | 1,777, written "1,700+" | `git rev-list --count origin/dev` |
| Merged PRs | 336, written "330+" | `gh pr list --state merged` |

`tests/unit/publicCounts.test.ts` fails if a page or the feed names another number of activities or worlds, or claims
more spoken lines than are on file. Commits, PRs and tests grow every day, so the pages use rounded "N+" figures;
refresh them and the feed's `metrics` (with `asOf`) when a figure passes the next hundred.

The Dec 23 site said "2,800+ unit tests" (feed: 2,819). That was wrong: the code at that commit (`d3f4b594`) has 2,167
tests. The dated build-history stories (`stories.html`, the feed's `timeline` and `stories`) keep the numbers of their
day (113 activities, 896 commits by Dec 15) and say so.

## The work

- [Teacher Approved on Google Play](teacher-approved.md): where it lives in Play Console and what to check.
- [Common Sense](common-sense.md): the edtech reviews are paused; a privacy evaluation request and a parent-review note
  are drafted.
- [Posts for teachers, homeschoolers and resource sites](community-posts.md): drafts the founder posts.
- [GitHub topics and awesome lists](awesome-lists.md): topics applied; list entries drafted, with which lists accept
  them now and which have to wait.
