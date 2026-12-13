# Stories: small adventures with the cast (PANT-1809)

Founder direction (2026-12-03): "go through and start creating stories, characters and interactions." This page sets the rules every story follows, writes the first story in full, and lists the next ones.

**Status:** proposal, nothing built yet. Story 1 needs no new art, no new characters, and no area from P2 (PANT-1807). It only uses things already on the village tile: Nubbin, the west firs, the sled and the plaza. It can be built now, and later stories can move out to P2's placed areas as they land.

## What a story is

A story is a short errand that a friend needs help with, told in pictures and played by walking and tapping around the home map. It is not a game with a score. The world is the stage, and the things already on it (`src/core/lantern/worldThings.ts`) and the friends (`src/core/lantern/friends.ts`) are the props and players.

## Rules every story follows

- **3 to 5 beats, about 2 minutes.** Each beat asks for one thing a child already knows how to do: walk, tap a thing, or carry something to a friend.
- **No fail state, no timer.** A wrong tap still does its normal reaction and the story waits. A child can wander off mid-story and come back. The beat they reached is saved on the device with that child's progress.
- **The guide speaks, friends don't.** The Lantern Sprite says at most one short line per beat (8 words or fewer, read aloud, never needed as text). Friends show what they need with a picture bubble (a mitten, a star) and their greeting sounds (`FRIEND_GREET_TONES`), per `docs/lantern/cast.md`.
- **Show, then point.** A friend's picture bubble shows what is wanted. If nothing happens for about 8 seconds, the right thing gets the soft breathing ring that painted places already use.
- **Nothing sad lasts.** A friend can be chilly or puzzled, never scared or crying. No villains. Every problem is solved by helping, finding or sharing.
- **One small learning moment, spoken and not tested.** Counting to 2, a pair, a color, big and small. The guide names it once during the ending.
- **The ending is a celebration** (the cast's `celebrate` moment) plus one keepsake: a new sticker on a "Stories" page of the sticker book, like the Treasures page (`worldTreasures.ts`).
- **Replayable.** After the first time, the story can start again from the friend. The keepsake is kept, and replays just play.
- **Any playable hero works.** Every line and beat says "the guide", so a child who has switched heroes still plays the story.

## Story 1: Nubbin's Missing Mitten

**Where:** the village tile (`0,0`): the plaza ring, the west firs (`firs-west`, junction `calm`) and the sled (`sled`, junction `calm`).
**Who:** Nubbin (the first friend, already waiting by the plaza at `{ x: 875, y: 515 }`) and the guide.
**Learning moment:** a pair, two of the same ("One, two. A pair of mittens!").
**Keepsake sticker:** a pair of mittens.

| Beat | What the child sees | What the child does | What happens | Guide line |
|---|---|---|---|---|
| 1. Chilly friend | Nubbin by the plaza, hugging one paw, with one mitten on. A picture bubble shows a mitten. | Taps Nubbin. | The guide walks over. Nubbin does a shivery wiggle and shows its bare paw. | "Oh! Nubbin lost a mitten." |
| 2. Where did it go? | A small gust of snow drifts from Nubbin toward the west firs. The firs get the breathing ring if the child waits. | Walks to the firs and taps them. | The firs shake their snow as usual. On the first shake nothing falls out, and on the second the mitten drops from a branch in a snow puff. | "Shake the trees. Look!" |
| 3. Pick it up | The mitten lies on the snow under the firs. | Taps the mitten. | The guide picks it up and carries it (the `hold` moment). Nubbin's picture bubble bounces. | "Let's take it back!" |
| 4. Give it back | Nubbin waits at the plaza, or wherever Nubbin is now if the child moved it. | Walks to Nubbin, or taps Nubbin. | Nubbin puts the mitten on, claps both paws, and does its greeting giggle. | "One, two. A pair of mittens!" |
| 5. Warm and happy | Nubbin points at the sled. | Taps the sled. | The guide and Nubbin ride the sled together (the existing `ride`, with Nubbin `seat`ed behind). Celebration, then the mitten sticker flies into the sticker book. | "Thank you for helping, friend!" |

Why this one first: Nubbin is the first friend a child meets, every beat reuses a reaction the map already has (shake, ride), and it adds the two interactions the cast plan calls for that the world does not have yet: `hold` (carry a thing to a friend) and `seat` (a friend rides along).

## What building Story 1 needs

These are new pieces. None of them exist on `dev` yet:

1. **Story data** in `src/core/lantern/stories.ts`. Pure data, no Phaser, like `worldThings.ts`: a story id, its friend, its keepsake, and its beats. Each beat has a trigger (`tapFriend`, `tapThing`, `tapProp`, `reachFriend`), the line id, and an optional prop to place. Unit tests check that every thing and junction a beat names exists in `homeMap.ts` and `worldThings.ts`, so a map change can't strand a story.
2. **Story progress** saved per child, next to `Progress.treasures`: the beat reached and whether the keepsake was earned.
3. **A small prop layer** on the home map: one mitten picture that can lie on the snow and ride along in the guide's paw.
4. **Two friend moments** on the shared rig: a shivery wiggle, and sitting behind the guide on the sled.
5. **Lines** `lantern.story.mitten.1` to `.5` in the guide's voice, through the existing `LinePlayer` seam.
6. **A "Stories" page** in the sticker book with the mitten sticker.

New art is one mitten picture (Nubbin's colors, drawn to the style bible) and one sticker. Each goes through the originality check in `tools/lantern/places/check.py`.

## Next stories (one per friend, outlines only)

Each one uses a friend who already exists and things that are already on the map. Where a story wants a P2 area, it says so.

| # | Story | Friend | Where | Interaction | Learning moment |
|---|---|---|---|---|---|
| 2 | Bramble's Footprints | Bramble the fox | the trail to the woods, where Bramble waits | follow tracks in the snow by tapping each one | counting steps (1 to 5) |
| 3 | Puff Counts Snowflakes | Cloud Puff | the ice pond (`ice-pond`) | spin on the ice, then tap falling flakes | counting to 5 |
| 4 | Sprout's Garden Surprise | Leaf Sprout | the farm garden (`garden`, tile `1,1`) | pick the vegetable Sprout's bubble shows | matching colors and shapes |
| 5 | Plum's Lantern Song | Pom-Pom Plum | the Christmas porch lanterns (`porch-lanterns`) | swing the lanterns in the order Plum hums | a short pattern (A B A B) |
| 6 | Pip's Big and Small | Coral Pip | the plaza and a P2 area with pebbles | carry pebbles to Pip, small to big | big and small, ordering |
| 7 | Ember Comes to Visit | Kid-Ember (needs its kid redesign first) | the Ember Canyon arch (a P2 area) | carry a warm cocoa to Ember, who stays a polite distance from the snowman | taking turns, sharing |

Stories 2 to 5 use only the friends and things that exist now. Stories 6 and 7 wait on P2's placements, and story 7 also waits on Kid-Ember's art (cast decision 3 in `docs/lantern/cast.md`).

## Characters

There are no new characters for Story 1. The cast already on `dev` (`src/core/lantern/cast.ts`: the guide, Nubbin, Puff, Sprout, Plum, Pip and Bramble) covers stories 1 to 6. The first new character is Kid-Ember for story 7, as already planned in `docs/lantern/world-lore.md`.

## Questions for the founder

1. Is Story 1 the right kind of story: a small errand with one friend, about 2 minutes, with no fail state?
2. Should stories start by themselves (a friend's picture bubble appears when the child walks near), or only when the child taps the friend? The proposal is the bubble appears by itself, and the story starts only when the child taps.
