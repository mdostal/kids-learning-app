# Multi-story engine and practical-life story specs (plan)

Ticket: PANT-2645 (Hive Plan), epic PANT-2644 (GitHub #186). Feeds PANT-2646 (Execute: Turnip Soup + Hermit Crab), PANT-2647 (Execute: Lost Button + Mirror Twirl + cleanup pass) and PANT-2648 (Verify).

This spec generalizes `src/core/lantern/stories.ts` from one hard-wired story (`MITTEN_STORY`) to a registry that any number of stories plug into, with saved carry state that survives every interruption, and replay rules. It then writes the three new stories beat by beat. Hearts and stars follow the wallet plan, `docs/plan/hearts-stars-shop-tandem-sled.md` §2 (PANT-2640, on `dev`); this plan adds no amounts of its own (§5). Every "current" claim was read from `dev` at `1160857`. The story rules in `docs/lantern/stories.md` still apply (3 to 5 beats, no fail state, no timer, guide lines of 8 words or fewer, a keepsake at the end) and are not repeated here.

Coordinates: home-map points are world pixels (tiles are 1376×768; tile `1,1` starts at `1376,768`). Painted-place boxes are `Hotspot`s in game space (1180×820), `x, y` the centre, as in `places.ts`. Every position below was read off the painting with a grid overlay; Execute still checks each one on screen (§12).

## 1. What is on dev today

| Area | Where | What it does | Problem for more stories |
| --- | --- | --- | --- |
| Story data | `stories.ts` | `Story` with one `friend`, one `tile`, one `prop` texture and `beats`. `STORIES = [MITTEN_STORY]`. Triggers: `tapFriend`, `tapThing` (with `taps`), `tapProp`, `reachFriend`. | One prop per story, no prop ids. Every beat is on the home map (`node: TrailNode`); nothing can happen in a painted place. No saved counted steps, no swipe/rub trigger, no "bring the held thing to a fixture". |
| Save | `progress.ts` `StoryProgress { beat, keepsake }`, `advanceStory`, `replayStory`, `storyKeepsakes` | Beat reached is saved per child on every advance; parser drops unknown stories and clamps `beat`. | No sub-step, no replay day. |
| Carry | `propPlace(story, beatsDone)` | Prop place is **derived** from the beat count, never saved. Good: this is what makes it interrupt-proof today. | Only one prop; two stories could both put a prop in the guide's paw at once. |
| Scene | `HomeScene.ts:1166-1400` | `syncStory`, `tickStory`, `handleStoryEvent`, `celebrateMittenHandoff` all reference `MITTEN_STORY` directly. Tap counts for `tapThing` live in `this.storyTaps` (memory only). | Hard-wired to one story. The Beat 4 payoff (arc, bloom, hug, hearts) is inline and not reusable. |
| Sled | `HomeScene.ts:2339` | The `seat` rider is chosen by peeking at `MITTEN_STORY`'s waiting beat. | Hard-wired. |
| Story art | `src/scenes/storyArt.ts` | `storyPropArt(scene, _propKey, size)` (`:26`) and `storyKeepsakeArt` (`:37`) ignore their key and always draw the mitten. | Every new prop and sticker would be a mitten (§4). |
| Sticker book | `StickerBookScene.drawStories` | One sticker per `STORIES` entry, spaced across the page. | Fine for up to ~6; needs a second row past that. |
| Test hook | `HomeScene` `markState('storyMitten', ...)`; `services.ts:58` sets `el.dataset[key]` | e2e reads the Mitten state. | Not every string is a valid `dataset` name: `story:turnip-soup` throws in jsdom (§4). |
| Economy | `docs/plan/hearts-stars-shop-tandem-sled.md` §2 (plan, merged in PR #200) | `earn(reason: EarnReason, n?)` returns what it actually added; `story-beat` 1 heart per `advanceStory` (replays included), `story-keepsake` 2 more on the first keepsake, stories pay 0 stars, no daily caps. The story earn hooks are PANT-2642's. | Not built yet; this plan only says how stories call it (§5). |

## 2. Data model (locked)

All in `stories.ts`, still pure data and maths, no Phaser.

```ts
/** Where a beat happens: a home-map junction, or a hotspot in a painted place (`places.ts`). */
export type StoryStage = { home: TrailNode } | { place: string; spot: string };

/** A story-owned picture: a prop the guide can carry, or a fixture that stays put (rain barrel, soup pot). */
export interface StoryProp {
  /** Texture key per look; the first look is the default ('muddy' -> 'clean' for turnips). */
  looks: Readonly<Record<string, string>>;
  /** How many copies show at once (3 turnips). Default 1. */
  count?: number;
  /** Where it is drawn before any beat moves it: home-map world points, or a painted-place box. */
  at: { home: Pt[] } | { place: string; box: Hotspot };
  /** Fixtures never go in the paw; drawn while the story is under way. */
  fixture?: true;
}

/** Where a prop is after a beat. `hold` = in the guide's paw, `worn` = on the friend, `gone` = used up. */
export type PropPlace = 'start' | 'hold' | 'worn' | 'gone' | { lie: Pt };

export type BeatTrigger =
  | 'tapFriend' | 'reachFriend'      // unchanged
  | 'tapThing'                       // unchanged: a WORLD_THINGS id, optional `part`
  | 'tapProp'                        // now names `prop`
  | 'rub'                            // swipe across, or tap, a prop/fixture (wash, brush sand)
  | 'bringTo'                        // walk to / tap a fixture while holding `prop`
  | 'tapSpot';                       // a hotspot in a painted place (the mirror)

export interface StoryBeat {
  trigger: BeatTrigger;
  stage: StoryStage;                 // replaces `node`; `{ home: node }` for every existing beat
  thing?: string; part?: string;     // tapThing
  prop?: string;                     // tapProp, rub, bringTo: which story prop
  target?: string;                   // bringTo, rub on a fixture: the fixture id
  /** How many steps finish the beat. Saved as `step` (§3). Default 1. Replaces `taps`. */
  count?: number;
  line: string;
  /** Line on each counted step before the last ("One!", "Two!"); length count - 1. */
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
  /** One lowercase word, `/^[a-z]+$/` (tested). Saved, so never renamed. */
  id: string;
  /** Who needs help: a friend on the shared rig, or a story-only guest critter (one sprite, tween moments). */
  friend: FriendId | { guest: string; texture: string; tone: string };
  /** Where the friend stands from the moment the story opens until it is finished (§3, "Where the friend is"). */
  waitAt?: { stage: StoryStage; at: Pt };
  props: Readonly<Record<string, StoryProp>>;
  keepsake: string;
  learning: string;
  /** Opens once this story's keepsake is earned. The chain is linear (§4). */
  after?: string;
  beats: readonly StoryBeat[];
}
```

**Counted steps (`count`).** `count` replaces Mitten's `taps`. Every counted step is saved as `step`, with no exception. Mitten beat 2 becomes `{ trigger: 'tapThing', thing: 'firs-west', count: 2 }`: a child who shakes once, leaves and comes back needs one more shake, not two. That is a small behaviour change and is accepted; the shakes are still the hidden part because nothing changes on screen until the second.

**Counted `bringTo`.** The bring is step 1. For `count: n`, step 0 → 1 is the bring: the held prop moves into the target, `props[prop]` becomes `gone` for that beat on, and `step = 1` is saved. Steps 2..n are taps on the target. A reload at `step ≥ 1` shows the prop already in the target and the paw empty. Turnip Soup's simmer beat is `count: 3` (bring, stir, stir); Lost Button's stitch beat is `count: 4` (bring, zip, zip, pop).

Migration: `MITTEN_STORY` is rewritten in this shape (`id: 'mitten'`, prop `mitten`, every stage `{ home: ... }`, `payoff: 'hearts'` stays on beat 4, the handoff, as dev has it today). The only behaviour change is the saved shake count above. `tile` goes away: a story's tiles are its beats' stages and props, and the test that checks "every home point is on a painted tile" replaces the tile check.

Pure helpers (unit-tested): `nextBeat(story, p)`, `propState(story, p) -> { [prop]: { place, look, left } }` (replaces `propPlace`, also derives look and how many copies are left from `beat` + `step`), `beatDone(beat, event, step) -> 'step' | 'done' | 'no'`, `storyOpen(story, progress)`, `storiesOnStage(stage)`, `heldProp(progressAll) -> { story, prop } | undefined`, `friendPlace(friend, progressAll) -> { stage, at } | undefined`.

## 3. Interrupt-proof carry state (locked)

**Rule: everything a child can see of a story is derived from `(beat, step)` saved on every change. Nothing about a story lives only in scene memory.**

Saved record (`Progress.stories[id]`):

```ts
interface StoryProgress {
  beat: number;      // beats done in this play (as today)
  step: number;      // counted steps done inside the waiting beat, 0..count-1 (new)
  keepsake: boolean; // earned once, kept for good (as today)
  plays: number;     // finished plays, first included (new; replay rules and QA)
  day?: string;      // local YYYY-MM-DD of the last finish (new; only for when the replay bubble shows, §6)
}
```

No reward bookkeeping lives here: the wallet counts and stores hearts (§5).

Parser (`parseStories`): missing new fields default to `0 / undefined`, so old saves load unchanged. `beat` clamps to the story's beat count, `step` clamps to `(beat's count ?? 1) - 1`, and a saved story whose `after` story is not finished still loads (it was opened under older rules; never take progress away).

What each interruption does:

| Interruption | Result |
| --- | --- |
| Child wanders off mid-beat, walks to another tile, opens an activity, goes into a place | Beat and step are saved already. A held prop stays in the paw in every scene: `WorldScene` (painted places) draws it too, via `storyPropArt` and `heldProp()`. Lying props stay where they lie. |
| App killed / tab closed / tablet sleeps mid-beat | Same: `advanceStory`/`stepStory` save synchronously **before** any animation starts (as `advanceStory` already does). |
| Killed in the middle of a payoff animation | The beat, its `earn` and (on the last beat) the keepsake were saved before the animation, so on reopen the friend already wears the mitten / sips the soup, the hearts are in the jar and the sticker is in the book. The burst is not replayed. |
| Counted beat interrupted (2 of 3 turnips washed, 1 of 2 shakes) | `step` is saved per step, so 2 turnips are clean and 1 is muddy when the child comes back. Today's `storyTaps` (memory) goes away. |
| Child switches hero, or plays as the story's friend | As today: lines say "the guide", the held prop follows whoever is the guide. If the guide *is* the story friend, `reachFriend` is satisfied by tapping the buddy, and the `worn` look goes on the guide. |
| Child switches profile (sibling) | Each child has their own `stories` record; nothing is shared. |
| Grown-up resets progress | Stories cleared with the rest (as today). |
| Story data changes in an update (a beat added/removed) | Parser clamps; a beat index past the end means "finished". |

**One paw rule.** At most one story prop is in the paw at a time. While one is held, a tap on another story's carriable prop plays a little wiggle and the guide says `lantern.story.pawsFull` ("My paws are full!"); the waiting beat does not move. Counted carry (3 turnips) counts as one held thing (a basket). This keeps the save unambiguous and the screen readable.

**Where the friend is.** A friend with `waitAt` stands there from the moment the story **opens** (its `after` story is finished) until it is **finished** for the first time, beat 1 included, and goes back to their `FRIEND_SPOTS` place after that. `friendPlace()` decides, and `FRIEND_SPOTS` only applies when it returns `undefined`. If two stories want one friend, the open, unfinished story that comes first in `STORIES` wins, and a finished story's next-day replay bubble (§6) waits until that friend is free. Today only Nubbin is shared: Lost Button holds Nubbin at the Dress-Up House mirror until it is finished, so Mitten's replay bubble at the plaza shows after that. While Nubbin is in the house, the plaza spot is empty; the home map's Nubbin is not drawn.

## 4. Registry and scene seam (locked)

- **Ids:** `mitten`, `soup`, `shell`, `button`. One lowercase word each; a unit test checks `/^[a-z]+$/` and uniqueness. They are saved, so never renamed.
- **Order and opening:** `STORIES = [MITTEN, SOUP, SHELL, BUTTON]`, opened as one chain: `soup.after = 'mitten'`, `shell.after = 'soup'`, `button.after = 'shell'`. So a child sees exactly **one** new bubble at a time on the map; a finished story's next-day replay bubble (§6) can show beside it. Bubble priority when two wait on one friend: the earlier story in `STORIES`.
- `HomeScene` loses every `MITTEN_STORY` reference. `syncStory`/`tickStory`/`handleStoryEvent` loop over `storiesOnStage` for the home map; story views are kept per story id in a `Map`. Event routing: every tap/arrival is offered to each open story's waiting beat; the first that answers `'step' | 'done'` consumes it. Story props and fixtures are hit-tested **before** `WORLD_THINGS`, so a turnip top in the garden bed never also does the garden's normal pick.
- New `src/scenes/storyStage.ts`: the shared Phaser side used by both `HomeScene` and `WorldScene` (bubble, prop layer, fixtures, held prop, hint ring after 8 s, `rub` gesture detection, payoffs). `celebrateMittenHandoff` becomes `playPayoff(kind, guide, friend, landed)` there, with Beat 4's arc → bloom → swap → hug → burst kept frame for frame.
- `src/scenes/storyArt.ts` becomes key-driven: `storyPropArt(scene, propKey, size)` and `storyKeepsakeArt(scene, story, size)` look up the texture from the story data, and fall back to the drawn mitten only for `mitten`. It is Phaser code, so the e2e sticker-page check (§12) covers it.
- `rub` gesture: a pointer drag of ≥ 60 px painting-space inside the prop/fixture's hit circle (r + 24 px), or a single tap; either counts one step. Forgiving on purpose: toddlers swipe, older kids tap.
- The sled `seat` rider (`HomeScene.ts:2339`) asks `storyRiderFor(thing.id)` instead of peeking at Mitten.
- **Test hook:** `markState('story' + Id, 'beat/count[:step][:kept]')` with the id capitalized: `storyMitten` (the key dev uses today, unchanged), `storySoup`, `storyShell`, `storyButton`. All are plain camel-case, valid in `dataset`. A unit test builds the key for every story and checks it against `/^[a-z][A-Za-z]*$/`.
- Payoff hearts: replace the `'♥'` text glyphs with one baked `fx.heart` image (textures.ts), tinted per payoff: `hearts` pink, `steamHearts` cream with a steam wisp, `foamHearts` sea-foam. Calm mode keeps today's 4° lean (`HomeScene.ts:1343`) and 3 hearts; nothing about calm mode changes.

## 5. Hearts and stars (the wallet plan's contract)

The wallet plan's §2 is locked and wins. Stories add no amounts and own no method. The only things this plan fixes are where stories call it and what the burst shows:

- `advanceStory` calls `earn('story-beat')` every time a beat moves forward (first plays and replays), and on the beat that earns the keepsake for the first time also `earn('story-keepsake')`. Both happen inside the same `changed()` that saves the beat, before any animation. The hooks themselves are PANT-2642's work; until they land, stories pay nothing and nothing is owed (no pay-later rule: the wallet plan pays per beat as it happens).
- Counted steps (`step`) do not earn; only whole beats do.
- So a first Mitten play pays 5 + 2 = 7 hearts; a replay pays 5. Turnip Soup 7, Hermit Crab 6, Lost Button 7. Stories pay 0 stars.
- **The burst shows what was paid.** `playPayoff` gets `landed` = the hearts `earn` returned for this beat (plus `story-keepsake` when it fired). Exactly that many hearts fly into the jar; the rest of the burst (to 6, or 3 in calm mode) floats up and fades as today. Mitten's beat-4 handoff lands 1 heart; its last beat lands 1 + 2 = 3 with the sticker. A child who stops after the hug has seen 1 heart land and has 1 heart in the jar. Beats without a `payoff` show one small heart flying to the jar from the guide.
- If the jar is not on screen yet (wallet not built), every heart floats and fades, as today.

## 6. Replay rules (default; founder question)

The epic asks whether finished stories should be replayable via a "Play Story Again" storybook tab. **Default shipped:**

1. A finished story's friend shows their bubble again the **next day** (local date ≠ `day`), once that friend is free (§3). Tapping the friend starts the replay (`replayStory`: `beat = 0, step = 0`).
2. The sticker book's Stories page: tapping an earned keepsake shows a big friendly "play" circle; tapping it calls `replayStory` and walks the guide to the story's first stage. No text needed.
3. During a replay, **worn and finished world states stay** (Nubbin keeps the mittens on: the mitten is a "spare" in the replay, so beat 4 hands over a second pair and shows the pair-of-pairs). For the other stories the end state is reset for the replay (turnips back in the ground, crab back in the old shell, button back in the boot tray) and restored at the end.
4. A replay never removes a keepsake, a heart or a star.

If the founder says no to (1) or (2), each is one flag in `stories.ts` (`REPLAY_NEXT_DAY`, `REPLAY_FROM_BOOK`).

## 7. Story 2: Warm Turnip Soup for the Chill (`soup`)

**Where:** the farm (tile `1,1`, junction `farm` at `2030,1170`). The tile is green grass with the garden bed, so "chill" is a cool breeze, not snow. **Who:** Pipkin (the home friend nearest the farm), `waitAt` `{ home: 'farm' }`, at `2190,1180` (grass beside the junction) from the moment the story opens. **Learning moment:** counting to 3 ("One, two, three turnips!"). **Keepsake:** a steaming soup bowl.

Story props (world points, all on tile `1,1` and within 360 px of `farm`):

| Prop | Kind | At | Read from the painting |
| --- | --- | --- | --- |
| `turnips` | carriable, `count: 3`, looks `muddy` → `clean` | `2160,1060`, `2190,1075`, `2220,1060` | Front row of the garden bed (`GARDEN` turnip part sits at tile `806,301`, world `2182,1069`). Hit-tested before `GARDEN` (§4). |
| `barrel` | fixture | `2346,1118` (tile `970,350`) | Open grass between the garden bed and the upper house. The painted barrels by the lower cottage (`2466,1368`, `2504,1393`) are too far from the junction and stay scenery. |
| `pot` | fixture, on a little stone fire ring | `2126,1338` (tile `750,570`) | Open grass below the junction, clear of the trail. |
| `bowl` | carriable | appears in the paw at the end of beat 4 | — |

| Beat | Child sees | Child does | What happens | Guide line | Control of error |
| --- | --- | --- | --- | --- | --- |
| 1. Chilly friend | Pipkin hugging itself in the breeze, bubble shows a soup bowl. | Taps Pipkin (`tapFriend`). | `shiver`; three muddy turnip tops appear in the garden bed. | `story.soup.1` "Pipkin is chilly. Let's make soup!" | — |
| 2. Pull them up | Three muddy turnips sticking up. | Taps each turnip (`tapProp`, count 3). | Each pops out with a mud puff into the basket in the paw. `countLines`: "One!", "Two!" | `story.soup.2` "Three turnips!" | The rest of the garden bed still does its normal pick. |
| 3. Wash them | Rain barrel. Turnips are brown. | Swipes or taps the barrel (`rub`, `target: 'barrel'`, count 3). | A splash; one turnip turns bright purple-white with a sparkle each time. | `story.soup.3` "Sparkly clean!" | Tap the pot first: the lid stays shut with a soft "bloop" and the barrel breathes. A muddy turnip can never reach the pot. |
| 4. Simmer | The pot on its fire ring. | Walks to / taps the pot with the basket (`bringTo`, count 3: bring, stir, stir). | Turnips plop in (saved as step 1), two stirs, steam rises, a bowl appears in the paw. `countLines`: "Plop!", "Stir!" | `story.soup.4` "Stir, stir. Yum!" | — |
| 5. Share | Pipkin waiting. | Walks to or taps Pipkin (`reachFriend`). | Pipkin sips, warm lean-in `hug`, `steamHearts` burst, sticker flies to the book. | `story.soup.5` "One, two, three. Warm and cozy!" | — |

## 8. Story 3: Hermit Crab's Snug New Shell (`shell`)

**Where:** the east beach, junction `sands` (`2235,585`, tile `1,0`). **Who:** a story-only guest, Shelby the hermit crab: `friend: { guest: 'crab', texture: 'lantern.story.crab', tone: 'crabClick' }`. One sprite, tween moments only, no voice line. `FRIEND_GREET_TONES` is keyed by `FriendId`, so the guest carries its own `tone` (a soft clicky chime, added to `Tones`), and the greet code plays `friend.tone` for guests. Shelby stands at `2336,530` (open sand east of the junction) from the moment the story opens; after the story Shelby stays there in the new shell. **Learning moment:** sizes ("Too small. Too big. Just right!", always in that order). **Keepsake:** a spiral shell.

Story props (world points, all on tile `1,0` and within 260 px of `sands`):

| Prop | Kind | At |
| --- | --- | --- |
| `mounds` | fixture, `count: 3`, looks `sandy` → `brushed` | `2016,470`, `2116,500`, `2196,470` (open dry sand west of the junction, left to right) |
| `small`, `big` | shells, not carriable; they lie by mound 1 and 2 once found | on mounds 1 and 2 |
| `spiral` | carriable | on mound 3 once found |

| Beat | Child sees | Child does | What happens | Guide line | Control of error |
| --- | --- | --- | --- | --- | --- |
| 1. A tight squeeze | Crab in a tiny shell, wiggling; bubble shows a spiral shell. | Taps the crab (`tapFriend`). | It pops half out, shows the shell is too small. | `story.shell.1` "Its shell is too small!" | — |
| 2. Brush the sand | Three sand mounds. | Swipes or taps the next mound (`rub`, `target: 'mounds'`, count 3). Mounds open left to right whichever one is tapped. | Mound 1: a tiny shell. Mound 2: a huge shell. Mound 3: the right spiral shell, foam sparkle. `countLines`: "Too small.", "Too big." | `story.shell.2` "Just right!" | The wrong shells stay visibly on the sand; the right one glows. Order is fixed so the sizes read the same every time. |
| 3. Pick it up | The spiral shell. | Taps it (`tapProp`). | Into the paw. | `story.shell.3` "Let's take it to the crab!" | Tapping the wrong shells: they wobble, the crab shakes its claw "no" (playful, not sad). |
| 4. Snug fit | Crab waiting. | Walks to / taps the crab (`reachFriend`). | Crab hops into the new shell, proud `shimmy`, claw `highFive` with the guide, `foamHearts` burst. | `story.shell.4` "Too small, too big, just right!" | — |

## 9. Story 4: The Lost Button Stitch-Up and Mirror Twirl (`button`)

**Where:** only the Dress-Up House (place `dress-up-house`, tile `1,1`, junction `house`). The whole story is one room: no cross-map trip, so no wayfinding beyond the hint ring on the next box in the same room. **Who:** Nubbin (floppy-eared lop bunny), wearing a patchwork vest (a vest look on the shared rig) with one button missing. `waitAt` the new `nubbin` seat from the moment the story opens until it is finished (§3). **Learning moment:** matching ("Same size. A match!"). **Keepsake:** an oversized wooden button. This is the first story played in a painted place, so it proves the `{ place, spot }` stage and the held prop in `WorldScene`.

**Getting there.** When `button` opens, Nubbin's plaza spot empties and Nubbin's bubble (a button) shows over the house's door on the home map (`HOME_HOUSES` `house`, `2520,1288`); the guide's hint arrow points at the door like any other bubble. Inside, beat 1 is Nubbin.

The painting (`places/dress-up-house.jpg`) has no mirror yet; it is a flat room. New boxes, all clear of the existing ones by at least 24 px:

| Box | Kind | Hotspot (centre, size) | standAt | Clearance checked against |
| --- | --- | --- | --- | --- |
| `mirror` | prop (drawn: a tall oval mirror on the wall) | `1080,270`, 110×200 | `1080,760` | `toy-box` (top y 425; gap 55), `window-seat` (right x 875; gap 150) |
| `nubbin` | seat (Nubbin stands in front of the mirror) | `1040,600`, 90×110 | `1040,760` | `toy-box` (bottom y 515; gap 30) |
| `sewing-basket` | story fixture on the floor | `860,600`, 100×70 | `860,760` | `nubbin` (left x 995; gap 85), `window-seat` (bottom y 425) |
| `boot-tray` | story fixture by the door, snowy boots and a little drift of snow | `250,600`, 140×70 | `250,740` | `outfits` (bottom y 470; gap 95), `wayBack` (bottom y 522; gap 43) |

PANT-2642's `atelier` counter goes in this room too. Whoever lands second places their box to keep the 24 px gap; Execute for PANT-2647 checks `atelier` if it is already on `dev`.

| Beat | Child sees | Child does | What happens | Guide line | Control of error |
| --- | --- | --- | --- | --- | --- |
| 1. A button's gone | Nubbin by the mirror, vest with a gap; bubble shows a button. | Taps Nubbin (`tapFriend`, in the place). | Nubbin pats the gap, then points at the snowy boots by the door. | `story.button.1` "Nubbin lost a button!" | — |
| 2. Snowy boots | The boot tray, a drift of snow in it. | Swipes or taps the tray (`rub`, `target: 'boot-tray'`, count 2). | First: a small pebble. Second: the big wooden button pops out. `countLines`: "A pebble." | `story.button.2` "There it is!" | The pebble stays out; it is not round with holes, so it plainly is not the button. |
| 3. Pick it up | The button on the tray. | Taps it (`tapProp`). | Into the paw. | `story.button.3` "Back to Nubbin!" | — |
| 4. Zip-zip-pop | The sewing basket. | Taps the basket with the button (`bringTo`, count 4: bring, zip, zip, pop). | The button goes on the basket's cushion (step 1), then needle "zip", "zip", "pop!": the button is on the vest (`worn`). `countLines`: "Needle!", "Zip!", "Zip!" | `story.button.4` "Pop! Same size. A match!" | — |
| 5. Mirror twirl | Nubbin by the mirror. | Taps the mirror (`tapSpot`). | Nubbin does a proud floppy-ear `twirl` in the mirror, `hearts` burst, sticker to the book. | `story.button.5` "Looking sharp, Nubbin!" | — |

## 10. New art, lines and voice

**Art** (textures, `lantern.story.*`, PNG with alpha, drawn to sit on the painting they go on; each is checked in a screenshot):

| Story | Textures |
| --- | --- |
| all | `fx.heart` (replaces the `'♥'` glyph) |
| `soup` | `turnip.muddy`, `turnip.clean`, `basket` (held, with 1 to 3 turnips), `barrel`, `pot`, `pot.steam`, `bowl`, `sticker.soup` |
| `shell` | `crab` (in the tiny shell), `crab.snug` (in the spiral), `shell.small`, `shell.big`, `shell.spiral`, `mound.sandy`, `mound.brushed`, `sticker.shell` |
| `button` | `bootTray` (with snow), `pebble`, `button`, `sewingBasket`, `mirror`, Nubbin's `vest` look on the rig (with and without the button), `sticker.button` |

**Lines** go in `content/lines/lantern.json` next to `story.mitten.*`, all 8 words or fewer: `story.soup.1-5`, `story.shell.1-4`, `story.button.1-5` (the guide lines in the tables), the count lines as `story.<id>.count.<n>`, and `story.pawsFull` "My paws are full!". That is 14 story lines, 10 count lines and 1 shared line. Code reads them only through `line()` / `lineGroup()`, so `tests/unit/lines.test.ts` finds every id in use.

**Voice:** each new line gets a `leda` clip from a voice run, added with `python3 tools/voice/pack.py <clips_dir> leda` (it writes `public/audio/voice/leda/<hash>.ogg` and the hash list in `content/voice/leda.json`). Until then the device speaks the line. `lineAudio.test.ts`, `voicePack.test.ts`, `voicePacks.test.ts` and `voices.test.ts` must stay green either way. Shelby has no voice line, only `crabClick`.

## 11. Existing-games cleanup pass (scope for PANT-2647)

Scoped so it fits one PR; anything bigger becomes its own ticket.

- **Self-correcting feedback.** Every activity's wrong answer plays the same gentle "not that one" (wobble + soft tone) and leaves the right answer's ring breathing; no buzzers, no red. Audit list: `src/scenes/activities/WoodsShoreViews.ts`, the farm/maker activities, Number Pier and Tide Pools.
- **Pacing.** Celebration hold ≤ 1.6 s before the next round; hint ring after 8 s everywhere (the story rule).
- **Audio cues.** One sound per outcome type (step, done, wrong) shared with stories via `Tones`.
- Each change is listed in the PR with a before/after screenshot from `npm run screenshots` (`playwright.media.config.ts`) where it is visual.

## 12. Tests (Execute writes them, Verify runs them)

Unit (`tests/unit/stories.test.ts`, Vitest, pure):
- Every story: id matches `/^[a-z]+$/` and is unique; its `markState` key matches `/^[a-z][A-Za-z]*$/`; 3 to 5 beats; known friend, or a guest with a texture and a tone in `Tones`; every `home` stage junction exists; every `place` stage's place and hotspot exist in `places.ts`; every `tapThing` names a real `WORLD_THINGS` id/part; every `prop`/`target` names a story prop; every home prop point is on the same painted tile as its story's junction and within 400 px of it; every place box is inside the room and at least 24 px from every other box in that room; every line and count line is in the line catalog and `countLines.length === count - 1`; `after` names the story just before it in `STORIES`.
- `propState` for every `(beat, step)` of every story: at most one `hold` across **all** stories in any reachable combination (one paw rule).
- `friendPlace`: Nubbin is at the plaza before `button` opens, at the `nubbin` seat while it is open and unfinished, and back at the plaza after; Mitten's replay bubble is held while Nubbin is away.
- Save round trip: advance each story step by step, reload `Progress` from the store after **every** step, and check the derived state is identical (interrupt-proofing). A counted `bringTo` reloaded at `step = 1` shows the prop in the target and the paw empty.
- Old save `{ mitten: { beat: 3, keepsake: false } }` loads as `{ beat: 3, step: 0, keepsake: false, plays: 0 }`; an old save with `beat: 1` and one shake in memory loads at `step: 0`.
- Earn calls (with a fake `earn`, once PANT-2642's hooks exist): one `story-beat` per beat, none per step, one `story-keepsake` on the first keepsake only; the payoff's `landed` equals what `earn` returned.
- `beatDone` for `rub` and `bringTo` (held vs not held).

E2E (Playwright, Verify ticket): for each story, play to the middle of a counted beat, reload the page, check `storyMitten` / `storySoup` / `storyShell` / `storyButton` and the visible prop state, finish, check the sticker page shows that story's own sticker (not a mitten).

## 13. Open questions for the founder

1. Replay: ship next-day friend bubble **and** a play circle on the Stories page (§6 default), or only one?
2. Rewards follow the wallet plan (7 hearts for a first Mitten play, 5 per replay, no stars). Settled there; raise it on PANT-2640 if it should change.
3. The hermit crab as a story-only guest (no cast slot), or a new cast member?
4. Pipkin as the chilly friend for Turnip Soup, or Fern (the leaf sprout, a gardener) visiting the farm?
5. Lost Button moves Nubbin into the Dress-Up House until it is finished, so the plaza is without Nubbin for that time. OK, or should Nubbin walk home between visits?
