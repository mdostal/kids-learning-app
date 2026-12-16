# Multi-story engine and practical-life story specs (plan)

Ticket: PANT-2645 (Hive Plan), epic PANT-2644 (GitHub #186). Feeds PANT-2646 (Execute: Turnip Soup + Hermit Crab), PANT-2647 (Execute: Lost Button + Mirror Twirl + cleanup pass) and PANT-2648 (Verify).

This spec generalizes `src/core/lantern/stories.ts` from one hard-wired story (`MITTEN_STORY`) to a registry that any number of stories plug into, with saved carry state that survives every interruption, heart/star rewards, and replay rules. It then writes the three new stories beat by beat. Every "current" claim was read from `dev` at `abb0e76`. The story rules in `docs/lantern/stories.md` still apply (3 to 5 beats, no fail state, no timer, guide lines of 8 words or fewer, a keepsake at the end) and are not repeated here.

## 1. What is on dev today

| Area | Where | What it does | Problem for more stories |
| --- | --- | --- | --- |
| Story data | `stories.ts` | `Story` with one `friend`, one `tile`, one `prop` texture and `beats`. `STORIES = [MITTEN_STORY]`. Triggers: `tapFriend`, `tapThing`, `tapProp`, `reachFriend`. | One prop per story, no prop ids. Every beat is on the home map (`node: TrailNode`); nothing can happen in a painted place (Dress-Up House, Snow Yard). No counted steps ("wash 3 turnips"), no swipe/rub trigger, no "bring the held thing to a fixture". |
| Save | `progress.ts` `StoryProgress { beat, keepsake }`, `advanceStory`, `replayStory`, `storyKeepsakes` | Beat reached is saved per child on every advance; parser drops unknown stories and clamps `beat`. | No sub-step, no reward bookkeeping, no replay day. |
| Carry | `propPlace(story, beatsDone)` | Prop place is **derived** from the beat count, never saved. Good: this is what makes it interrupt-proof today. | Only one prop; two stories could both put a prop in the guide's paw at once. |
| Scene | `HomeScene.ts:1166-1400` | `syncStory`, `tickStory`, `handleStoryEvent`, `celebrateMittenHandoff` all reference `MITTEN_STORY` directly. Tap counts for `tapThing` live in `this.storyTaps` (memory only). | Hard-wired to one story. The Beat 4 payoff (arc, bloom, hug, hearts) is inline and not reusable. |
| Sled | `HomeScene.ts:2339` | The `seat` rider is chosen by peeking at `MITTEN_STORY`'s waiting beat. | Hard-wired. |
| Sticker book | `StickerBookScene.drawStories` | One sticker per `STORIES` entry, spaced across the page. | Fine for up to ~6; needs a second row past that. |
| Economy | none | No hearts, no wallet on `dev`. PANT-2640 (Epic 3 plan) is specifying the wallet; its branch has no commits yet. | Stories must pay hearts without owning the wallet (§5). |

## 2. Data model (locked)

All in `stories.ts`, still pure data and maths, no Phaser.

```ts
/** Where a beat happens: a home-map junction, or a spot in a painted place (`places.ts`). */
export type StoryStage = { home: TrailNode } | { place: string; spot: string };

/** A story-owned picture: a prop the guide can carry, or a fixture that stays put (rain barrel, soup pot). */
export interface StoryProp {
  /** Texture key per look; the first look is the default ('muddy' -> 'clean' for turnips). */
  looks: Readonly<Record<string, string>>;
  /** How many copies show at once (3 turnips). Default 1. */
  count?: number;
  /** Fixtures never go in the paw and are drawn whenever the story is under way. */
  fixture?: { stage: StoryStage; at: Pt };
}

/** Where a prop is after a beat. `hold` = in the guide's paw, `worn` = on the friend, `gone` = used up. */
export type PropPlace = { lie: Pt; stage?: StoryStage } | 'hold' | 'worn' | 'gone';

export type BeatTrigger =
  | 'tapFriend' | 'reachFriend'      // unchanged
  | 'tapThing'                       // unchanged: a WORLD_THINGS id, optional `part`
  | 'tapProp'                        // now names `prop`
  | 'rub'                            // swipe across, or tap, a prop/fixture (wash, brush sand)
  | 'bringTo'                        // walk to / tap a fixture while holding the beat's prop
  | 'tapSpot';                       // a spot or prop rect in a painted place

export interface StoryBeat {
  trigger: BeatTrigger;
  stage: StoryStage;                 // replaces `node`; `{ home: node }` for every existing beat
  thing?: string; part?: string;     // tapThing
  prop?: string;                     // tapProp, rub, bringTo: which story prop
  target?: string;                   // bringTo, rub on a fixture: the fixture id
  /** How many times the trigger must happen (taps, swipes, items). Saved as `step` (§3). Default 1. */
  count?: number;
  line: string;
  /** Optional line on each counted step before the last ("One!", "Two!"), spoken counting. */
  countLines?: readonly string[];
  moment?: FriendMoment;             // + 'hug' | 'shimmy' | 'highFive' | 'twirl'
  /** Prop changes once the beat is done. Missing = unchanged. */
  props?: Readonly<Record<string, PropPlace>>;
  /** Look changes once the beat is done ('turnip' -> 'clean'). */
  looks?: Readonly<Record<string, string>>;
  bubble?: string;                   // prop id or a texture key shown in the friend's bubble
  /** The payoff burst this beat plays when done (Mitten: beat 4's handoff; others: the last beat). */
  payoff?: 'hearts' | 'steamHearts' | 'foamHearts';
}

export interface Story {
  id: string;
  /** Who needs help: a friend on the shared rig, or a story-only guest critter (one sprite, tween moments). */
  friend: FriendId | { guest: string; texture: string };
  /** Where the friend waits while the story is under way (missing: their usual FRIEND_SPOTS place). */
  waitAt?: { stage: StoryStage; at: Pt };
  props: Readonly<Record<string, StoryProp>>;
  keepsake: string;
  learning: string;
  /** Hearts (and stars) paid on the first finish; see §5. */
  reward: { hearts: number; stars?: number };
  /** Opens once this story's keepsake is earned (keeps at most two new bubbles on the map). */
  after?: string;
  beats: readonly StoryBeat[];
}
```

Migration: `MITTEN_STORY` is rewritten in this shape with no behaviour change (`prop: 'mitten'`, `stage: { home: 'plaza' }`, `reward: { hearts: 3 }`, `payoff: 'hearts'` stays on beat 4, the handoff, as dev has it today). `tile` goes away: a story's tiles are its beats' stages, and the test that checks "every home stage is on a painted tile" replaces the tile check.

Pure helpers (unit-tested): `nextBeat(story, p)`, `propState(story, p) -> { [prop]: { place, look, left } }` (replaces `propPlace`, also derives look and how many copies are left from `beat` + `step`), `beatDone(beat, event, step) -> 'step' | 'done' | 'no'`, `storyOpen(story, progress)`, `storiesOnStage(stage)`, `heldProp(progressAll) -> { story, prop } | undefined`.

## 3. Interrupt-proof carry state (locked)

**Rule: everything a child can see of a story is derived from `(beat, step)` saved on every change. Nothing about a story lives only in scene memory.**

Saved record (`Progress.stories[id]`):

```ts
interface StoryProgress {
  beat: number;      // beats done in this play (as today)
  step: number;      // counted steps done inside the waiting beat, 0..count-1 (new)
  keepsake: boolean; // earned once, kept for good (as today)
  rewarded: boolean; // first-finish hearts paid (new, §5)
  plays: number;     // finished plays, first included (new; replay rules and QA)
  day?: string;      // local YYYY-MM-DD of the last finish (new; replay rules)
}
```

Parser (`parseStories`): missing new fields default to `0 / false / undefined`, so old saves load unchanged. `beat` clamps to the story's beat count, `step` clamps to `(beat's count ?? 1) - 1`, and a saved story whose `after` story is not finished still loads (it was opened under older rules; never take progress away).

What each interruption does:

| Interruption | Result |
| --- | --- |
| Child wanders off mid-beat, walks to another tile, opens an activity, goes into a place | Beat and step are saved already. A held prop stays in the paw in every scene: `WorldScene` (painted places) draws it too, via the same `storyPropArt` and `heldProp()`. Lying props stay where they lie. |
| App killed / tab closed / tablet sleeps mid-beat | Same: `advanceStory`/`stepStory` save synchronously **before** any animation starts (as `advanceStory` already does). |
| Killed in the middle of a payoff animation | Keepsake, hearts and `worn` state were saved before the animation, so on reopen the friend is already wearing the mitten / sipping the soup and the sticker is in the book. The burst is not replayed. |
| Counted beat interrupted (2 of 3 turnips washed) | `step` is saved per step, so 2 turnips are clean and 1 is muddy when the child comes back. Today's `storyTaps` (memory) is replaced by `step`. Exception: `tapThing` shake counts (mitten beat 2) stay unsaved on purpose: the shakes are the hidden part, not progress the child sees. |
| Child switches hero, or plays as the story's friend | As today: lines say "the guide", the held prop follows whoever is the guide. If the guide *is* the story friend, `reachFriend` is satisfied by tapping the buddy, and the `worn` look goes on the guide. |
| Child switches profile (sibling) | Each child has their own `stories` record; nothing is shared. |
| Grown-up resets progress | Stories cleared with the rest (as today). |
| Story data changes in an update (a beat added/removed) | Parser clamps; a beat index past the end means "finished". |

**One paw rule.** At most one story prop is in the paw at a time. While one is held, a tap on another story's carriable prop plays a little wiggle and the guide says `lantern.story.pawsFull` ("My paws are full!"); the waiting beat does not move. Counted carry (3 turnips) counts as one held thing (a basket). This keeps the save unambiguous and the screen readable.

**Concurrency.** Several stories can be under way at once (each friend has their own bubble), but `after` gating means a child sees at most the next one or two new bubbles. Bubble priority when two wait on one friend: the earlier story in `STORIES`.

## 4. Registry and scene seam (locked)

- `STORIES` stays the ordered registry: `[MITTEN, TURNIP_SOUP, HERMIT_SHELL, LOST_BUTTON]`. `after`: Turnip and Hermit open after Mitten; Button opens after Mitten. Ids are saved, so never rename one.
- `HomeScene` loses every `MITTEN_STORY` reference. `syncStory`/`tickStory`/`handleStoryEvent` loop over `storiesOnStage` for the home map; story views are kept per story id in a `Map`. Event routing: every tap/arrival is offered to each open story's waiting beat; the first that answers `'step' | 'done'` consumes it.
- New `src/scenes/storyStage.ts`: the shared Phaser side used by both `HomeScene` and `WorldScene` (bubble, prop layer, fixtures, held prop, hint ring after 8 s, `rub` gesture detection, payoffs). `celebrateMittenHandoff` becomes `playPayoff(kind, guide, friend)` there, with Beat 4's arc → bloom → swap → hug → burst kept frame for frame.
- `rub` gesture: a pointer drag of ≥ 60 px painting-space inside the prop/fixture's hit circle (r + 24 px), or a single tap; either counts one step. Forgiving on purpose: toddlers swipe, older kids tap.
- The sled `seat` rider (`HomeScene.ts:2339`) asks `storyRiderFor(thing.id)` instead of peeking at Mitten.
- `markState('story:<id>', 'beat/count[:step][:kept]')` per story, replacing `storyMitten`, so e2e can read every story.
- Payoff hearts: replace the `'♥'` text glyphs with one baked `fx.heart` image (textures.ts), tinted per payoff: `hearts` pink, `steamHearts` cream with a steam wisp, `foamHearts` sea-foam. Calm mode: 3 hearts, no lean (as today).

## 5. Hearts and stars (contract with PANT-2640)

Stories own **how much** they pay and **when**; the wallet (PANT-2640) owns storage and the jar UI. The seam is one method PANT-2640 is asked to provide on `Progress`:

```ts
earn(source: { kind: 'story'; id: string }, amount: { hearts?: number; stars?: number }): void
```

- **First finish:** `advanceStory` on the last beat sets `keepsake`, `rewarded`, `plays += 1`, `day`, and calls `earn` with the story's `reward`, all inside one `changed()` so it is saved atomically. Defaults: Mitten 3 hearts; Turnip Soup 3 hearts + 1 star (the counting-to-3 learning moment); Hermit Crab 3 hearts; Lost Button 3 hearts.
- **Replay:** 1 heart, at most once per story per local day (`day` check). No star on replay. This keeps "replays just play" true while still letting a child earn gently.
- **If the wallet has not landed when Execute runs:** `earn` is a no-op stub in `progress.ts`, and `rewarded` stays `false`. When the wallet lands, on load every story with `keepsake && !rewarded` is paid once and marked `rewarded`. No double pay, nothing lost.
- **Visible feedback:** the payoff burst *is* the hearts; each heart that floats up lands in the jar if the jar exists (PANT-2640), else fades as today.

## 6. Replay rules (default; founder question)

The epic asks whether finished stories should be replayable via a "Play Story Again" storybook tab. **Default shipped:**

1. A finished story's friend shows their bubble again the **next day** (local date ≠ `day`). Tapping the friend starts the replay (`replayStory`: `beat = 0, step = 0`).
2. The sticker book's Stories page: tapping an earned keepsake shows a big friendly "play" circle; tapping it calls `replayStory` and walks the guide to the story's first stage. No text needed.
3. During a replay, **worn and finished world states stay** (Nubbin keeps the mittens on: the mitten is a "spare" in the replay, so beat 4 hands over a second pair and shows the pair-of-pairs). For the other stories the end state is reset for the replay (turnips back in the ground, crab back in the old shell, button back in the snow) and restored at the end.
4. A replay never removes a keepsake, a heart or a star.

If the founder says no to (1) or (2), each is one flag in `stories.ts` (`REPLAY_NEXT_DAY`, `REPLAY_FROM_BOOK`).

## 7. Story 2: Warm Turnip Soup for the Chill (Montessori practical life)

**Where:** the farm garden (`GARDEN`, tile `1,1`, junction `farm`). **Who:** Pipkin (home friend nearest the farm), who `waitAt`s by the garden gate while the story is under way. **Learning moment:** counting to 3 ("One, two, three turnips!"). **Keepsake:** a steaming soup bowl. **New fixtures:** a rain barrel and a soup pot on a little fire ring, start positions `{ x: 1960, y: 1120 }` and `{ x: 2100, y: 1195 }` (check against the farm painting; the test requires both to be on the farm tile and in view from `farm`).

| Beat | Child sees | Child does | What happens | Guide line | Control of error |
| --- | --- | --- | --- | --- | --- |
| 1. Chilly friend | Pipkin hugging itself, bubble shows a soup bowl. | Taps Pipkin. | `shiver`; three muddy turnip tops appear in the garden row. | "Pipkin is chilly. Let's make soup!" | — |
| 2. Pull them up | Three muddy turnips sticking up. | Taps each turnip (`tapProp`, count 3). | Each pops out with a mud puff into the basket in the paw. `countLines`: "One!", "Two!" | "Three turnips!" | Other vegetables still do their normal pick; the turnip tops keep their ring. |
| 3. Wash them | Rain barrel. Turnips are brown. | Swipes or taps the barrel (`rub`, count 3). | A splash; one turnip turns bright purple-white with a sparkle each time. | "Sparkly clean!" | Tap the pot first: the lid stays shut with a soft "bloop" and the barrel breathes. A muddy turnip can never reach the pot. |
| 4. Simmer | The pot on its fire ring. | Walks to / taps the pot with the basket (`bringTo`), then taps twice to stir (count 2). | Turnips plop in, steam rises, a bubbling sound; a bowl appears in the paw. | "Stir, stir. Yum!" | — |
| 5. Share | Pipkin waiting. | Walks to or taps Pipkin (`reachFriend`). | Pipkin sips, warm lean-in `hug`, `steamHearts` burst, sticker flies to the book. | "One, two, three. Warm and cozy!" | — |

## 8. Story 3: Hermit Crab's Snug New Shell

**Where:** the east beach, junction `sands` (tile `1,0`). **Who:** a story-only guest, Shelby the hermit crab (`friend: { guest: 'hermit-crab', texture: 'lantern.story.crab' }`): one sprite, tween moments only, no voice line, greeting = a soft clicky chime. **Learning moment:** big and small ("Too big. Too small. Just right!"). **Keepsake:** a spiral shell.

| Beat | Child sees | Child does | What happens | Guide line | Control of error |
| --- | --- | --- | --- | --- | --- |
| 1. A tight squeeze | Crab in a tiny shell, wiggling; bubble shows a spiral shell. | Taps the crab. | It pops half out, shows the shell is too small. | "Its shell is too small!" | — |
| 2. Brush the sand | Three sand mounds. | Swipes or taps each mound (`rub`, count 3). | Mound 1: a tiny shell. Mound 2: a huge shell. Mound 3: the right spiral shell. Sand puffs, foam sparkle on the right one. | "Too small. Too big. Just right!" | The wrong shells stay visibly on the sand beside the crab; the right one glows. Order is fixed so the counting reads the same every time. |
| 3. Pick it up | The right shell. | Taps it (`tapProp`). | Into the paw. | "Let's take it to the crab!" | Tapping the wrong shells: they wobble, the crab shakes its claw "no" (playful, not sad). |
| 4. Snug fit | Crab waiting. | Walks to / taps the crab (`reachFriend`). | Crab hops into the new shell, proud `shimmy`, claw `highFive` with the guide, `foamHearts` burst. | "Just right! High five!" | — |

## 9. Story 4: The Lost Button Stitch-Up and Mirror Twirl

**Where:** the Snow Yard (place `snow-yard`) and the Dress-Up House (place `dress-up-house`). **Who:** Nubbin (floppy-eared lop bunny), wearing a patchwork vest with one button missing; `waitAt` the Dress-Up House mirror. **Learning moment:** matching ("Same size. A match!"). **Keepsake:** an oversized wooden button. This is the first story played in painted places, so it proves the `{ place, spot }` stage and the held prop in `WorldScene`.

Dress-Up House gets one new prop rect, `mirror` (start `{ x: 700, y: 360, width: 120, height: 220, standAt: { x: 700, y: 760 } }`, check against the painting), and a `sewing-nook` rect on the existing `outfits` basket.

| Beat | Child sees | Child does | What happens | Guide line | Control of error |
| --- | --- | --- | --- | --- | --- |
| 1. A button's gone | Nubbin at the mirror, vest with a gap; bubble shows a button. | Taps Nubbin (`tapFriend`, in the place). | Nubbin points at its vest, then out of the door. | "Nubbin lost a button!" | — |
| 2. Snowbank search | Snow Yard: a lumpy snowbank by the snow friend. | Swipes or taps the snowbank (`rub`, count 2). | First swipe: a small pebble. Second: the big wooden button pops out. | "There it is!" | The pebble stays out; it is not round with holes, so it plainly is not the button. |
| 3. Pick it up | The button on the snow. | Taps it. | Into the paw; carried back through the door to the house. | "Back to Nubbin!" | — |
| 4. Zip-zip-pop | The sewing basket. | Taps the basket with the button (`bringTo`), then taps 3 times (count 3). | Needle zips: "zip", "zip", "pop!": the button is on the vest (`worn`). | "Zip, zip, pop! Same size. A match!" | — |
| 5. Mirror twirl | Nubbin by the mirror. | Taps the mirror. | Nubbin does a proud floppy-ear `twirl` in the mirror, `hearts` burst, sticker to the book. | "Looking sharp, Nubbin!" | — |

## 10. Existing-games cleanup pass (scope for PANT-2647)

Scoped so it fits one PR; anything bigger becomes its own ticket.

- **Self-correcting feedback.** Every activity's wrong answer plays the same gentle "not that one" (wobble + soft tone) and leaves the right answer's ring breathing; no buzzers, no red. Audit list: `src/scenes/activities/WoodsShoreViews.ts`, the farm/maker activities, Number Pier and Tide Pools.
- **Pacing.** Celebration hold ≤ 1.6 s before the next round; hint ring after 8 s everywhere (the story rule).
- **Audio cues.** One sound per outcome type (step, done, wrong) shared with stories via `Tones`.
- Each change is listed in the PR with a before/after video from `npm run media` where it is visual.

## 11. Tests (Execute writes them, Verify runs them)

Unit (`tests/unit/stories.test.ts`, Vitest, pure):
- Every story: unique id; 3 to 5 beats; known friend or guest texture; every `home` stage junction exists; every `place` stage's place and spot exist in `places.ts`; every `tapThing` names a real `WORLD_THINGS` id/part; every `prop`/`target` names a story prop; every fixture is on a painted tile and in view of its stage junction; every line and count line is in the line catalog; `after` names an earlier story; each story has a `reward` and a keepsake texture.
- `propState` for every `(beat, step)` of every story: at most one `hold` across **all** stories in any reachable combination (one paw rule).
- Save round trip: advance each story step by step, reload `Progress` from the store after **every** step, and check the derived state is identical (interrupt-proofing).
- Old save `{ mitten: { beat: 3, keepsake: false } }` loads as `{ beat: 3, step: 0, keepsake: false, rewarded: false, plays: 0 }`.
- Rewards: first finish pays once; replay same day pays 0; replay next day pays 1 heart; `keepsake && !rewarded` pays once when `earn` becomes real.
- `beatDone` for `rub` and `bringTo` (held vs not held).

E2E (Playwright, Verify ticket): for each story, play to the middle of a counted beat, reload the page, check `markState('story:<id>')` and the visible prop state, finish, check the sticker page.

## 12. Open questions for the founder

1. Replay: ship next-day friend bubble **and** a play circle on the Stories page (§6 default), or only one?
2. Rewards: 3 hearts per first finish, 1 heart per daily replay, 1 star only where a story has a counting moment. OK?
3. The hermit crab as a story-only guest (no cast slot), or a new cast member?
4. Pipkin as the chilly friend for Turnip Soup, or Fern (the leaf sprout, a gardener) visiting the farm?
