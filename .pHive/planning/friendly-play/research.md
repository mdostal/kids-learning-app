# Friendly play in Ramble Hollow: sled turns and a fairness audit (research)

Research for the founder note of 2026-12-20 (sled turn-taking, plus more interaction, fairness and friendly play across the game). Read-only: code read at `origin/dev` `1bcef6f7` in `/pantheon/code/worktrees/kids-learning-app/gpu-and-3d-flyover`. Nothing in the repo was changed. File paths are relative to that worktree. Claims marked "from reading the code" were not checked in play.

## 1. Sled Hill today, and the turn-taking loop

### 1.1 How the sled ride works now (read from `origin/dev` at `1bcef6f7`)

| What | Where | What it does |
| --- | --- | --- |
| The sled | `SLED` in `src/core/lantern/worldThings.ts:253` | A painted wooden sled at the crest of Sled Hill. Painting px `(98, 452)`, tap radius 36, `tap: 'ride'`, node `sledHill` `(248, 540)`. |
| The run | `SLED_RIDE` in `worldThings.ts:246` | Three points: crest `(98, 452)`, then the groove in the middle of the slope `(245, 548)`, then the snowy landing `(375, 638)`. |
| Tap | `HomeScene.react` (`HomeScene.ts:2944`) | The rider is Nubbin if Mitten story beat 5 is waiting (`moment: 'seat'`). Otherwise it is the travel buddy (`buddyView`), or nobody. Then it calls `ride(part, tex, rider)`. `TAP_MS.ride = 2600` blocks a second tap. |
| Ride | `HomeScene.ride` (`HomeScene.ts:3082-3220`) | One rig, built in PANT-2632: the sled, its front lip and the riders move and tilt together. **The hero always sits in the front seat** `(+10, −6)` and **the buddy always sits in the back** `(−22, −9)` (`SLED_SEATS` in `src/core/lantern/sledRig.ts`). Both hop on in a 260 ms tween from wherever they stand, with no walk to the crest first. Timing: 260 ms settle, 560 ms down to the groove, 640 ms run-out, then a 150 ms bounce up and back. That is about **1.8 s of ride**, ending in a sparkle tone, a glow, snow puffs and a `cheer` from the hero only. |
| After the ride | `dismount()` in the same function | The buddy steps off to the left and walks back to where it was standing. The hero steps off to the right and walks back after 220 ms. **The sled fades out in 280 ms and the painted sled is back at the crest at once.** Nobody pulls it back up. |
| Seat pose | `PuppetView.mountRide` (`src/puppet/phaser/PuppetView.ts:313`), `SEAT_FALLBACK` in `plushSprites.ts:369` | The `seat` clip plays with the **fallback**: the idle frame moved down 18 px with the bottom 22% cropped, and the sled lip drawn over it. The planned seat atlas (`plush/seat-atlas.webp`, plan §5) **has not landed**. No file exists and nothing reads `seatCell`. |
| Lines | `content/lines/lantern.json` | **The ride has no spoken line.** The only sled lines are for the cocoa delivery (`sled.cocoa-go`, `-first`, `-waiting`, `-thanks`). Mitten beat 5 says `story.mitten.5` "Thank you for helping, friend!". |
| Cocoa sled (separate) | `src/scenes/lantern/cocoaDelivery.ts`, `src/core/lantern/tow.ts`, plan `hearts-stars-shop-tandem-sled.md` §4 | A second sled on flat ground. **The buddy always rides holding the mug and the hero always pulls**, and the roles never swap. It already has what the new loop needs: a knit rope drawn as one `Graphics`, a tow that follows the puller's own path (`tow.ts`), a 500 ms hand-over tween, a group hug (`cheer` plus a 0.94 squash) and a clink. |
| Who is nearby | `FRIEND_SPOTS` in `src/core/lantern/friends.ts` | **Wick lives at `(258, 622)`, at the foot of Sled Hill** and right beside the landing. Nubbin waits at the plaza, the buddy follows the hero, and friend taps swap the buddy (`meetAndFollow`, `HomeScene.ts:1350`). |
| Puppet clips available | `src/lantern/rig.ts:174-272` | `idle`, `walk`, `held`, `fly`, `wave`, `cheer`, `land`, `talk`, `shiver`, `seat`. Plush frames are `idle`, `walkA`, `walkB`, `cheer`, `dangle`, `walkBack`, `talk` and `blink` (`plushSprites.ts:25`). **There is no push, hand-over or pull pose.** |

**What the sled models today, through a fairness lens.** The hero always gets the front seat. The buddy never rides alone and never steers. Nobody takes a turn or waits for one, and the sled magically goes back up the hill. It is a joyful moment, but it is "me first, always". The cocoa sled repeats this pattern: the hero always pulls, the buddy always rides, and the friend who gets the cocoa is chosen for the child.

Possible bug (from reading the code only, not checked in play): the riders hop onto the deck in a 260 ms tween from wherever they are standing. If the hero is far from the crest when the sled is tapped, they glide across the map onto it.

### 1.2 Proposal: "Sled Turns", beat by beat

**Who plays.** The hero (the walker, whoever the child picked) and one **partner**:
1. the travel buddy, if there is one;
2. otherwise **Wick**, who lives at the foot of the hill, trots up the side, so nobody sleds alone and the hill has a friend on it;
3. in Mitten beat 5, Nubbin, as today.

**Fair rule built in.** A per-session `lastRider` decides who goes first by default: **whoever did not ride last**. Nothing is ever "always the hero".

**The child's taps.** The child taps the sled to begin. On the "who goes first?" beat, the child taps a character to choose the rider (tap the sled to pick "together"). After that, the child taps the sled to give the gentle push. That one tap, the "go" tap, is the child's part in the push, so the child helps every turn. Walking away (a tap on open snow, a sign or a door) ends the loop kindly at any beat (§1.2.7).

**Size of the tap targets.** Characters and the sled already have hit zones larger than 64 px. The choice beat adds a soft glow ring under each choosable character, the same ring the cocoa delivery uses, with a 112 px tap box (`HOME_GAME_SIGN.touch` scale).

#### Beat table

| # | Beat | Who does what (poses) | Art: exists or new | Timing | Where (painting px) | Child's tap | The guide says (new lines unless marked) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | **Walk to the crest** | The hero and the partner **walk** up the side of the slope to stand beside the sled. This replaces today's long hop. If Wick is the partner, Wick walks up from `(258, 622)`. | Exists: `walkTo`, walk cycle, footprints. New: a short `SLED_CLIMB` path beside the groove (see below). | 1 to 3 s, depending on distance | From the `sledHill` node `(248, 540)` up to the crest; they stand at crest ±40 px, left and right of the sled | First tap on the sled starts it | `sled.hello`: "Sled Hill! Let's take turns." |
| 1 | **Who goes first?** | Both stand by the sled facing the child (`idle` with occasional `blink`), each on a glow ring. The one who did not ride last gives a tiny `wave`. | Exists: idle, blink, wave, glow ring (cocoa) | Waits up to 4 s, then the default rider (not `lastRider`) is picked. A 3-year-old who doesn't tap is never stuck. | Crest | Tap a character: they ride. Tap the sled: **both ride together** (variant, §1.2.6). | `sled.who-first`: "Who goes first? Tap a friend." On timeout: `sled.friend-first`: "{friend} goes first. You're next!" (or "You go first!") |
| 2 | **Sit** | The rider hops on and sits (the `seat` clip). The pusher steps behind the sled, uphill side, and puts both paws on the back. | Exists: `mountRide`, `seat` clip (fallback crop), sled lip. **New, medium: a "paws on the sled" stand.** Reuse `walkA`, lean 4° and a slight crouch (a `BOUNCE_CROUCH` squash), so no new frame is needed for v1. **Big: the planned seat atlas** (15 cells), so riders look seated instead of cropped. | 260 ms hop, then 300 ms for the pusher to step in | Rider on the front seat `(+10, −6)`. Pusher at sled-local `(−70, 0)`, behind the back seat. | none | `sled.hold-on`: "Hold on tight!" |
| 3 | **A gentle push** | **The child taps the sled.** The guide counts. On "Three!" the pusher takes **two small steps** forward with the sled (about 20 px, paws on), then lets go, stops and stands. No run, no shove. The sled starts slowly: the existing `Quad.easeIn` leg, with a 200 ms longer first segment. | Exists: walk steps, `numbers.1-3` counting lines, easing. New: the 600 ms "push and release" tween. | Count 3 × 380 ms, then the push leg 300 ms. In calm mode, the count is spoken but the push is a 0.6 × tween. | Crest toward the groove | **Tap the sled** = "go". With no tap for 5 s, the guide asks again once, then waits. The rider never leaves on its own. | `sled.push`: "Ready? A gentle push!" then `numbers.1`, `numbers.2`, `numbers.3`, then `sled.whee`: "Wheee!" |
| 4 | **Ride and cheer** | The existing 1.8 s ride. **The pusher cheers from the top** (`cheer`), and a little later the rider cheers at the bottom. Cheering for a friend's turn is the modelled behaviour. | Exists: all of it (rig, tilt, puffs, glow, `cheer`) | about 1.8 s | Groove to landing `(375, 638)` | Tapping the waiting friend at the top gives an extra `cheer` and their greet tone | none (the sparkle tone and cheers carry it) |
| 5 | **Rider pulls it back up** | The rider stands up (`land`), picks up the rope and **walks up the side**, pulling the sled behind on the knit rope. The partner at the top waits kindly: `idle`, with a `wave` toward the climber every ~1.5 s. **Not** foot-tapping or looking bored. | Exists: rope drawing and path-follow tow (`tow.ts`, cocoa), `0.8 × WALK_SPEED` pull speed, footprints and runner prints. New: drive the tow from a scripted walk instead of the child's walk (small). | about 2 to 3 s. From landing to crest is about 334 painting px; at 0.8 × 245 px/s and the map scale that is 2.5 s. | `SLED_CLIMB`: **a line beside the groove, not up it.** "Walk up the side" is a real sledding safety rule, so the game models it. Execute draws it in the Dev Map Editor, clear of `COCOA_KETTLE` (~300, 560) and `tree-sled-fir`. | Tapping the climber: `cheer` and greet tone. Tapping open snow: ends the loop (§1.2.7). | `sled.pull-up`: "Now we pull it back up." Then `sled.side`: "We walk up the side." (said on the first climb of a session only) |
| 6 | **Hand over, say thank you, swap** | At the crest the climber hands the rope to the partner: the rope end tweens from one paw to the other. The receiver plays `wave` plus their greet tone (the nonverbal "thank you"), and the giver `cheer`s. Roles swap and the loop returns to beat 2 with the new rider. | Exists: the 500 ms hand-over tween pattern (cocoa mug), greet tones (`FRIEND_GREET_TONES`), wave and cheer. New: the rope-end hand-over (small). | Hand-over 500 ms, thanks 700 ms | Crest | none | `sled.your-turn`: "Your turn, {friend}!" (or "My turn!" when the guide is next). Then `sled.thanks`: "{friend} says thank you!", using the salon's "{friend} says" pattern, because friends do not speak (`docs/lantern/cast.md`). |
| 7 | **Both had a turn: hop off and walk on** | After one full round (each has ridden once), or two rounds if the child keeps tapping the sled, the sled is parked at the crest and the painted sled is shown again. The two do a quick side-by-side hug (the cocoa group hug: `cheer` plus a 0.94 squash). Then the partner falls in as the buddy, and the walk goes on. If Wick was only borrowed, Wick waves, says goodbye with a greet tone and walks back home to `(258, 622)`. | Exists: group hug, wave, `walkTo`, buddy follow | Hug 900 ms, then walk | Crest, then onward | A tap on the sled offers "one more round". A tap elsewhere walks there. | `sled.everyone`: "Everyone had a turn!" For Wick: `sled.bye`: "Bye, Wick! Thanks for sledding!" |

#### 1.2.6 Variant: "Together", where both hop on

On beat 1 the child taps the **sled** itself, or Mitten beat 5 (today's tandem). Both sit, and **the front seat alternates every time** (`lastFront`), so the hero is not always in front.

The guide counts, and on "Three!" the sled starts **by itself**: no pusher, and the riders do a tiny "scoot" lean together (a 2 px forward nudge, twice). At the bottom **both hop off**, and they **pull it up together**: two ropes, or one rope with both walking at its side. Then beat 7.

Lines: `sled.together`: "Together! Scoot, scoot!" Then counting, then "Wheee!" This is the "both hopping off and doing it" case from the founder's words, and it keeps the Mitten story tandem untouched.

#### 1.2.7 Leaving at any beat, so nobody is left waiting

The partner is never left alone on the hill.
- Tapping open snow, a sign or a door at any beat finishes kindly. Whoever holds the rope parks the sled (a 300 ms fade if on screen, or it reappears at the crest), and the partner walks along as the buddy (or, for Wick, waves and walks home).
- **No one stays standing at the crest after the hero leaves.**
- A tap on the HUD map leaves `lastRider` saved for the session, so the next visit starts with the friend who missed out. Guide: `sled.next-time`: "{friend} goes first next time!" (said only if the friend had not ridden yet).

#### 1.2.8 Safety look and calm mode

- **Gentle push.** Two small steps and open paws. The pusher never runs downhill, there is no "launch" and no impact frame. The sled speeds up softly (the existing `Quad.easeIn`, longer first leg).
- **No crash.** The existing run-out eases level and does a soft 150 ms bounce. Keep that. Nothing tips over, and nobody falls off.
- **Walk up the side.** The climb line never crosses the groove while someone is riding (only one sled exists, so this holds by design).
- **Calm mode and reduced motion.** No puffs, half tilt (as today), no hug squash, and the count is still spoken. The push is a plain 0.6 × slide.
- **Cocoa running.** While a cocoa delivery is on, a tap on the hill sled plays `sled.cocoa-first` ("Let's bring the cocoa first!") instead of starting Sled Turns, because the partner is riding in the cocoa sled. (Check: today `react()` does not test for a delivery before `ride()`.)

#### 1.2.9 Cost of the sled loop

- **Lines.** 12 new short lines in `content/lines/lantern.json`. The device voice speaks them until the next Leda recording.
- **Code.** A small pure state machine, `src/core/lantern/sledTurns.ts`, with Vitest tests:
  - states: choose, sit, push, ride, climb, handover, end;
  - `lastRider`, `lastFront` and the default pick;
  - the rule "everyone gets a turn before end".
- **Scene wiring.** `HomeScene` reuses `ride()`, the rig and the cocoa rope and tow, plus one `SLED_CLIMB` path.
- **Art.**
  - v1 needs **no new art**. The push stand is `walkA` with a lean and a crouch; the seat stays the fallback crop.
  - The quality jump comes from the **seat atlas** (already planned: 15 cells, about 5.2 MB GPU).
  - Optional later: a "push" cell and a "rope pull" cell in the same atlas, which would make 45 cells (a 4×12 or 8×6 sheet).

## 2. Friendly-play audit: every place, game, map toy and character moment

**Cost key.**

| Code | Meaning |
| --- | --- |
| **L** | Lines and timing only: new or changed `content/lines`, delays and ordering. |
| **P** | Reuse existing poses and tweens: `wave`, `cheer`, `talk`, `shiver`, `land`, `seat`, `walkTo`, lean/squash hugs, the cocoa hand-over, glow rings, greet tones. |
| **A** | New art or pose: a seat cell, a push or hand-over cell, a mug or treat sprite, a hug cell. |
| **M** | New mechanic: a state machine, a second buddy slot, a queue, a new tap rule. |

Friends are nonverbal (`docs/lantern/cast.md`), so every thank-you, please and "your turn" is **said by the guide**: "{friend} says thank you!", the pattern `salon.thanks` already uses. The friend answers with their greet tone plus `wave` or `cheer`.

Every new tap target is at least 64 px (most reuse the 112 px `HOME_GAME_SIGN.touch` box). There are no new failure states.

**Already modelled well. Keep these and copy their pattern:**

| Moment | Where |
| --- | --- |
| Mitten hand-over and hug, `story.mitten.5` "Thank you for helping, friend!" | `HomeScene.ts:1645-1755` |
| Cocoa group hug and clink, with daily turns of who gets cocoa (`deliveryTargets`) | `cocoaDelivery.ts:750` |
| Picnic "Share six scones among three friends. Two for each!" | `content/lines/picnic.json` |
| Owl tea "Tea for two! Thank you, owl." | |
| Salon "Next friend, please! Hop in the chair." | |
| Corn-for-each "One for each child!" | `FindsViews.ts:239` |
| Hush Song owlet: the child helps, the owlet thanks, then gives a wing-hug | `HushSongView.ts` |
| Letter dice: "I roll the dice, then you tap the letter I ask for." | |
| Xylophone echo: "Listen to my tune, then play it back." | |
| Ten-frame: "Everyone is sailing!" | |
| Fireflies released, "Bye, fireflies!" | |
| Tide pool: "We looked, and we left them in their home." | |

**Language check.** A search of every `content/lines/*.json` file found **no** win, lose, race, faster, beat, grab or steal language, no opponents, no compared scores and no move counters. The gaps below are about who is included and the order of turns, not mean words.

### 2.1 Unfair or excluding moments today (flags)

| # | What | Where | Why it matters | Fix (cost) |
| --- | --- | --- | --- | --- |
| F1 | **The hero always rides the sled in front. The buddy only rides behind and never alone. Nobody brings the sled back.** | `HomeScene.ride` (`HomeScene.ts:3082`), `SLED_SEATS` | "Me first, always." | Sled Turns, §1 (L + P + M; A for the seat atlas) |
| F2 | **Cocoa sled roles never swap.** The hero always pulls and the buddy always rides. | `cocoaDelivery.ts` | Same pattern again. | On the way back to the kettle, the rider pulls and the hero walks beside (P + M, small) |
| F3 | **The buddy is swapped with no goodbye.** Tapping a new friend destroys the old buddy's view, and the old buddy appears back home at once. | `meetAndFollow` / `syncBuddy`, `HomeScene.ts:1350-1397` | A friend is dropped without a word. | The old buddy `wave`s and **walks** home. The guide: "Bye, Nubbin! See you soon." The new one gets "Hello, Wick! Let's go together." (L + P) |
| F4 | **Only Bramble gets a spoken hello.** | `lantern.friend.bramble` | Uneven welcome. | `friend.hello.<id>` for all 11 (L) |
| F5 | **Salon guided order pip, puff, plum, pip, puff:** Plum gets 1 turn, Pip and Puff get 2. | `src/core/lantern/salon.ts:63-110` | A visible unfair rotation. | Make it 6 requests (add a Plum one), or 3. Or end with "Everyone had a turn!" after 3 (L, or L + a small data change) |
| F6 | **Dusk goodnight tucks in only the chick and the buddy** (plus the hedgehog). The other home friends get nothing. | `HomeScene.ts:445` `sleepers` | Some friends are left out of "Everyone is cozy". | Add every on-screen home friend to `sleepers` (P) |
| F7 | **Forest band: tapping a musician mutes and dims it (alpha 0.48).** | `homeToys.ts:451-472` | It models benching a friend, with no invite back. | Keep the musical choice, but frame it as a **rest**: the dimmed one sways or `blink`s ("Owlet is resting"). Tapping again: "Welcome back, owlet!" with a little hop (L + P) |
| F8 | **Cocoa redirect: the first chilly friend's shiver just stops with no word.** | `cocoaDelivery.ts:246`, `redirectDelivery` | The friend who was waiting is quietly dropped. | Before switching, the guide says "Wick next time!", and that friend goes to the front of tomorrow's rotation (L + small M in `deliveryTargets`) |
| F9 | **Pip leaves the shop counter when tapped** (becomes the buddy), so the shopkeeper's seat is empty. | `WorldScene.ts:427` | Small, but "helping" is undone. | Tapping Pip at the counter: wave and "Pip is working at the shop. Hello, Pip!" Pip only joins as buddy after a shop visit (L + small M) |
| F10 | **Dress-Up House treat goes to whoever is tapped first.** Treats cannot be given on the home map. | `WorldScene.ts:541`, `shop.bought.treat` | One friend gets it and the others watch. | With 2 or more treats, the guide says "One for each friend!" Allow giving on the home map too (L + M) |
| F11 | **Ten-frame: "a friend's seat sends the last one off."** | `TenFrameView.ts:113` | Removing someone. | Keep the mechanic. The passenger who hops off `wave`s and sits on the pier ("Wait on the pier, then hop back in!") (L + P) |
| F12 | **Wording:** "One word does not belong. Leave it out!" (sentence builder, hard); "This basket only wants words that rhyme"; hungry fish "always hungry for the bigger number"; dreidel "Gimel means you take the whole pot!" (a real game rule, but played alone). | `letters.json`, `cove.json`, `hanukkah.json` | Mild exclusion and greed framing. | Reword (L): "This word goes in another sentence. Set it aside!"; "The fish is curious about the bigger number." Dreidel: see 2.4. |
| F13 | **Soup and button gifts fly into the child's sticker book.** The friend's bowl or button ends up being the child's. | `storyStage.ts:337` | Giving turns into keeping. | Pipkin keeps the soup and the child gets a **picture sticker of Pipkin eating it** (the art exists: the story picture). Line: "Pipkin made a picture for you!" (L + P) |
| F14 | **Mitten and star thank-you lines are said by the guide as if to itself.** | `story.mitten.5`, `story.star.5` | The thanker is unclear. | Turn them into "{friend} says thank you!" with the friend's greet tone and `cheer` (L) |
| F15 | **Shop: "Take cocoa to a friend, and you get hearts!"** | `shop.hello.empty` | It ties kindness to pay. Research (§4.4) says rewards for helping can reduce helping. | Reword to "Pip says: friends love warm cocoa! Hearts come from playing." Keep hearts as a play loop and never pay for thanks, turns or sharing (L) |
| F16 | Possible issue, from reading the code only: when Nubbin is the walker, the home Nubbin may still stand at the plaza (two Nubbins). | `walkerSwitch.ts`, `syncRider` | Confusing, not unfair. | Check in play (bug) |

### 2.2 Home map: places, toys, critters and friends

| Thing (where) | Current interaction | Friendly-play chance | Cost |
| --- | --- | --- | --- |
| **Sled** (`SLED`) | See §1.1 | **Sled Turns** (§1.2) | L+P+M (A later) |
| **Ice pond** (`ICE_POND`, `HomeScene.spin`) | The guide spins alone. | **Twirl turns:** the guide spins, then the buddy (or the nearest home friend) gets "Your turn!" and does the same spin while the guide claps (`cheer`). On a third tap they hold paws and spin together: both tweened on one circle, facing each other. "Spin together!" | L + P |
| **Garden** (16 vegetables) | The child picks a vegetable and it regrows. Nobody eats. | Each 4th pick: the buddy holds out paws, a carrot arcs over (the mitten-arc tween), and the buddy plays `cheer` and munches (squash). "One for you, one for me!" Or pick 3 and the guide splits them: "One each!" | L + P (a carrot sprite exists in shop art) |
| **Firs** (8 stands) | Shake, snow puffs. | When the buddy stands under the fir and gets a snow puff, the guide giggles "Oops! Sorry, Nubbin!", the buddy shakes it off with `shiver` and `cheer`, and the guide adds "Thanks for laughing!". It models saying sorry kindly. Use rarely (1 in 4 shakes with the buddy close). | L + P |
| **Doors** (3 cabins) | The door opens and a pair of eyes peeks out and blinks. | Add a friendly hello line per door ("Hello in there!"). Later, a neighbour waves. | L (A for neighbours) |
| **Chime bridge** | Planks play notes. A full crossing makes the beaver clap twice. | The beaver claps, then the guide claps back: "Thank you, beaver!" On the next crossing the beaver goes first, its notes play, and the child echoes them. | L + P (M small for echo) |
| **Acorn xylophone** | Logs play notes. | Echo turns, as in the calm xylophone: "My turn, your turn." The guide plays 2 notes and the logs glow for the child. | L + M (small) |
| **Forest band** (owlet, mouse, chick) | Tap to mute a musician (dims). | F7 resting reframe, plus "Everyone plays!" when all 3 are on. | L + P |
| **Dial bell, dusk** | The map fades to dusk. | Goodnight for **every** home friend (F6): a little moon over each. "Goodnight, everyone!" | P |
| **Toy Land** (dogs, top, music box, blocks, awnings) | Toys hop, spin, play a tune. No characters. | Toy dogs take turns hopping: tap one and the next one in line hops after it, in a ripple. The guide: "Everybody gets a hop!" A small sharing picture: the buddy and the guide each hold a toy for one beat. | L + M (small) |
| **Cocoa kettle and delivery** | See flags F2, F8, F15. | Roles swap on the way back (F2). The child picks who rides from 2 glowing friends ("Who rides with the cocoa?"). The friend who got the cocoa joins the group hug **and** offers the guide a sip: a mug tilt plus "Sharing is cozy!" | L + P + small M |
| **Sled toys** (6 drifts, 4 bells) | Pop and ring. They support two fingers for siblings. | Bells ring in turn order: after the child rings one, the buddy rings the next (`wave` plus a note), modelling taking turns with the music. | P + small M |
| **Treasures** (18) | The guide walks over and the treasure flies to the book. | Every 3rd treasure: the buddy spots it first and points (`talk` plus a glow), and the guide says "Wick found one! Thank you, Wick!" | L + P |
| **Spot critters** (8, peekaboo) | They fly into the finds shelf. | "It joins the parade" already includes them. Add: the buddy `wave`s hello to each new critter. | P |
| **Ambient creatures** (13) | Chirp, hop. | None needed. Maybe the buddy shares crumbs with birds (later). | A |
| **Arrival fly-in** | Guide `cheer`, all visible friends `wave`. | Already inclusive. Add one line: "Hello, everyone!" | L |
| **Entrance and exit moments** | Guide only. | The guide holds the door for the buddy: the buddy goes in first, then the guide. "After you!" (rotate who goes first each time). | L + P (timing) |
| **Sky bounce** (Cloud Meadow) | The guide bounces. | Bounce turns with the buddy: alternate taps bounce the guide or the buddy. "Your turn, Plum!" | L + P + small M |
| **Friends** (11) | A tap gives a tone and `wave`, and the friend becomes the buddy. | F3 (goodbye and hello) and F4 (spoken hellos). **Bigger: a "walk together" group of 2 buddies** so including a new friend doesn't drop the old one. Buddies follow in a short line (`buddyTarget` offset ×2), max 2, and a third tap swaps the oldest with a goodbye. | L + P; M for 2 buddies |
| **Buddy tap** | Tone + `cheer`. | Every few taps: a high-five. Both lean in and clap with `cheer` plus a sparkle. The guide: "High five!" | L + P |
| **Walker switch** | Any met friend can be the walker. | When the child switches, the old walker becomes the buddy instead of vanishing ("Luma comes too!"). | M (small), and fix F16 |

### 2.3 Stories, errands and overlays

| Item | Current | Chance | Cost |
| --- | --- | --- | --- |
| **Mitten story** (Nubbin) | Shake firs, carry the mitten, hand it over, hug, ride together. | F14 thanker fix. **Beat 5 becomes the "Together" sled variant with Nubbin in front** (Nubbin's turn to sit in front, because it's their story). | L |
| **Soup story** (Pipkin) | Turnips, wash, pot, bowl to Pipkin, then the bowl flies to the book. | F13: Pipkin keeps the soup. Add "Pipkin shares a sip with you!" (bowl tilt) and "Thank you, Pipkin!" The child gets a picture sticker. Pipkin waits at the farm with no time limit, so give a `wave` cue if idle for over 30 s ("Pipkin is waiting at the farm"). | L + P |
| **Shell story** (crab) | Dig, find the right shell, the crab claps. | Crab thanks ("Crab says thank you!"), and the crab gives its old shell to a smaller crab (a passing-it-on picture). | L (A for the small crab) |
| **Button story** (Nubbin) | Sewing; Nubbin is hidden from the map while sewing. | Show Nubbin **sitting beside the sewing nook**, waiting kindly (`seat` / idle), instead of vanishing. "Nubbin is waiting. Almost done!" The gift stays with Nubbin (F13). | L + P |
| **Star story** (Mallow) | Bounce 3 times, take the star, tie it to the kite. | Mallow and the guide fly the kite **together**: alternate taps on the string. "Your turn to hold it!" | L + P + small M |
| **Firefly lantern** (hedgehog) | 3 fireflies, walk, sleepers. | F6 everyone gets a goodnight. The hedgehog carries the lantern half the way, then hands it to the guide: "Your turn to carry it!" | P + L |
| **Tea picnic** (owl) | "Tea for two! Thank you, owl." | Pour turns: the owl pours for the guide, the guide pours for the owl. | L + P |
| **Picnic overlay** (pip, puff, plum) | One of each thing per guest, scones two each. | Already the best fair-share model. Invite one map friend (Wick, Glim) as a 4th guest on a rotation ("Wick came too! Is there room?"), then the scone share becomes 8 for 4. Include, not exclude. | L + small M (A if a 4th seat needs art) |
| **Salon** | Taking turns in the chair, uneven order (F5). | Fix F5. Waiting friends sit on a bench and `wave` at the one in the chair ("Waiting is easy when we cheer!"). | L + P |
| **Cozy Shop** (Pip) | Two-tap buy, give back. | Please and thank you with Pip: on buy, "Thank you, Pip!" and Pip's greet tone; Pip waves "Come again!". Treats: "One for each friend!" (F10). F15 rewording. | L |
| **Sticker book / sticker play** | Solo placing. | Sticker scene already asks "Can you give everyone in your scene a name?". Add "Who is a friend to who? Put them side by side", and placed plush stickers side by side do the `together` wave (an existing cast idea in `cast.md`). | L (P in the book) |
| **Painted places** (seats) | Seat halos play a tap sound. | A seat tap invites the buddy to sit (the `seat` clip) next to a resident friend, and both wave. "Sit with Fern!" | P + small M |
| **Country scenes** | Information lines (sharing kimchi, Diwali sweets). | Already about sharing. Fine as information. | — |

### 2.4 Activities (113 kinds, `ActivityScene.ts:167-287`)

Activities are already kind: no losing, gentle hints, never a level-down message. Characters appear as a **frozen guide portrait**, and `PuppetView` is never used inside activities. So the cheap wins are lines and the portrait's existing tweens. Two-character moments need the `sayAs` second voice (today only Hush Song uses it) or a second portrait.

| Activity (group) | Current | Chance | Cost |
| --- | --- | --- | --- |
| **Dreidel** | Child spins alone against a pot. "Gimel means you take the whole pot!" | **Real dreidel is a turn-taking game.** Add one plush friend's turn (portrait beside the pot): the friend spins, then "Your turn!" Everyone puts one in the pot each round. End: "Everyone got to play!" Keep the facts accurate (`docs/sources.md`). | L + M (A: a second portrait) |
| **Letter dice** | "I roll, then you tap." | Already turn-taking. Add "My turn… your turn!" spoken on each swap. | L |
| **Xylophone, rhythm, syllable clap** | Echo, call and response. | Name the turn: "My turn. Now your turn!" A frog drums the reply on Level 1 (a frog portrait exists). | L |
| **Latkes** | Waiting for golden. | Waiting kindly: "While we wait, let's hum!" (hum tone). Share: the last step serves a latke to each plush friend picture: "One for each!" | L + P |
| **Corn-for-each, Kwanzaa table, Kinara** | Fair sharing, "one for each child". | Model it: already good. Kinara Ujima / Ujamaa days: the guide says "We help each other!", plus a tiny shared lighting (guide portrait and child alternate candles). | L + small M |
| **Picnic-style counts:** count, harvest, hop-in, fly-away | "Count together." | Fair split prompt at Level 2: "Two friends. One for you, one for you." The split is shown as objects sliding to two plates. | L + M (small) |
| **Ten-frame** | Seat friends in the boat, tap to send one off. | F11 (waiting on the pier) and "Room for one more!" | L + P |
| **Shop-change** (child is the shopkeeper) | A friend buys 2 things. | Please and thank you: "A friend says please!" … "Thank you, shopkeeper!" | L |
| **Calm maze** | Draw a path to a friend sticker. The friend waits with no reunion. | Reunion: when the path is done, the two pictures bump together (a hug tween) and the guide says "Together again! Thank you for helping!" | L + P |
| **Breathing** | "Breathe with Nubbin." | Already "with". | — |
| **Memory, sound-match, jigsaw** | Solo. | Optional "your turn, my turn" memory mode where the guide flips a pair between the child's turns, always kindly and never "wins" (the guide's pairs go to a shared pile: "Our pile!"). | M |
| **Collect walks:** finds, woods, shore (the guide walks and carries) | The guide fetches what the child taps. | "Thank you for carrying!" every 3rd item. The guide sometimes asks for help: a heavy item needs two taps, "Help me lift it?" | L (small M) |
| **Firefly numbers, tide pool** | Release and respect. | Already good. | — |
| **Hush Song** (owlet) | Helping plus thanks plus wing-hug. | Gold standard. Copy its `sayAs` thank-you to calm maze, the crab and others. | — |
| **Hungry fish, sentence builder, rhyme basket, snow friend "taller"** | Greed and exclusion wording (F12), height compare. | Reword. Snow friend: "Which friend is taller? Both are great snow friends!" | L |
| **Greeting card** | "Who will you give it to?" | Show the giving: the card flies to a plush friend picture, which `cheer`s. "Wick says thank you!" | L + P |
| **Sticker scene** | Names everyone. | "Is everyone included? Add a friend for the lonely one!" (only if a sticker stands far from all others). | L + small M |
| **Maze (Christmas sled)** | Help the sled. | "Thank you for helping the sled!" | L |
| **Presents** | Giving as a fact. | At the end, the present is given to a plush friend picture: "For you, Plum!" | L + P |
| **Spelling and phonics** (big group) | Puzzles. | None needed. The activities are about the skill, and forcing social beats here adds noise. Keep. | — |

## 3. Ranked list for a plan

### 3.1 Quick wins (lines and timing, about 1 to 2 small PRs)

1. **Spoken hellos and goodbyes for every friend, and the buddy swap goodbye** (F3 lines, F4).
2. **The "{friend} says thank you!" pattern** wherever the guide thanks itself (mitten, star, crab, picnic owl, shop, greeting card) (F14).
3. **Salon fair rotation** (F5) and the line "Everyone had a turn!".
4. **Rewording:**
   - exclusion and greed wording (F12);
   - shop kindness-for-pay (F15);
   - snow-friend compare.
5. **"My turn, your turn!" spoken** in letter dice, xylophone, rhythm and syllable clap.
6. **Cocoa redirect acknowledgement**, "Wick next time!" (F8 line part).
7. **Shopkeeper please and thank you** with Pip, and in shop-change.

### 3.2 Medium (reuse existing poses and tweens; one PR each)

1. **Sled Turns v1** (§1.2) with the fallback seat: choose, sit, push, ride, climb, hand over, swap, end. New pure `sledTurns.ts` plus tests, 12 lines, `SLED_CLIMB` path. *(The centrepiece.)*
2. **Buddy swap that walks home and waves** (F3, P part).
3. **Ice pond twirl turns** and a "spin together" step.
4. **Everyone gets a goodnight** (F6) and the firefly lantern carried in turns.
5. **Forest band "resting" reframe** (F7) with "Welcome back!".
6. **Gifts stay with the friend** (F13): Pipkin keeps the soup, Nubbin keeps the button, the child gets a picture sticker.
7. **Garden snack sharing**: "One for you, one for me!".
8. **Ten-frame pier** (F11) and the **calm maze reunion hug**.
9. **Doors: "After you!"** Who goes first rotates.

### 3.3 Big (new art or mechanics)

1. **Seat atlas** (planned in PANT-2631 §5, not landed): 15 seated cells. Add a **push** and a **rope-pull / hand-over** cell per skin in the same sheet. This makes the sled loop read as real sitting and pushing.
2. **Two buddies at once** ("walk together"): including a new friend no longer drops the old one.
3. **Dreidel with a friend's turn**: a real turn-taking dreidel game, cultural facts checked.
4. **Cocoa: roles swap on the way back, the child picks the rider, and the sip is shared.**
5. **Picnic 4th guest** on a rotation, and treats given on the home map with "One for each friend!".
6. **Memory "our pile" turn mode**: the guide plays kindly and nobody wins.
7. A **hug cell** and a **give/receive cell** so hand-overs stop being only tweens.

### 3.4 The 11 best moments (pick these first)

| # | Moment | Models | Cost |
| --- | --- | --- | --- |
| 1 | **Sled Turns**: sit, gentle push on the child's tap, pull back up, hand over the rope, swap; "Together" variant; both hop off and walk on | turns, helping, thanks, cheering for a friend | M + P + L (A later) |
| 2 | **Buddy swap with a goodbye walk home**, and every friend greeted by name | including, not dropping | L + P |
| 3 | **"{friend} says thank you!"** everywhere a kind act ends | thank you | L |
| 4 | **Salon fair rotation** and "Everyone had a turn!" | fair play | L |
| 5 | **Ice pond twirl turns** and "Spin together!" | turns, together | L + P |
| 6 | **Everyone gets a goodnight** at dusk | including | P |
| 7 | **Gifts stay with the friend** (soup, button) plus a picture for the child | real giving | L + P |
| 8 | **Garden "One for you, one for me!"** snack sharing with the buddy | sharing | L + P |
| 9 | **Forest band "resting" and "Welcome back!"** | including | L + P |
| 10 | **Cocoa: roles swap on the way back, and "Wick next time!"** when redirected | turns, fairness | L + small M |
| 11 | **Dreidel with a friend's turn** | turn-taking game | M (+A portrait) |

**Design rules for every new beat**, from §4:
- Show the kind act plainly, in everyday play. Never stage grabbing, then sorry.
- Name it in under 8 spoken words.
- Answer kindness with thanks, a hug or a happy sound, never hearts or stars.
- Keep waits short, and give the waiting character a kind action (wave, cheer).
- The child's tap is often the "go" that ends someone's wait.

## 4. Why this works for ages 3 to 7 (short, with sources)

These are the ideas the plan leans on. Each one is turned into a design rule for Ramble Hollow.

1. **Turn-taking and sharing are core skills at this age, so the game should show them, not just state them.** CASEL puts sharing and taking turns under "relationship skills". In preschool those skills are still being learned, not mastered, and teachers model them more than any other competency.
   - *Rule:* show a turn every time it is natural (sled, swing, ice pond), spoken in a few words.
   - Sources: [CASEL: What is SEL?](https://casel.org/what-is-SEL/), [California P–3 SEL progressions, "Relationship Skills"](https://www.cde.ca.gov/ci/gs/p3/documents/p3learnprogressionssed.pdf), [Preschool teachers' SEL modelling (Early Childhood Education Journal, 2024)](https://link.springer.com/doi/10.1007/s10643-024-01803-9), [Head Start ELOF, social and emotional domain](https://headstart.gov/interactive-head-start-early-learning-outcomes-framework-ages-birth-five?).
2. **Prosocial media helps, best when the behaviour is plain and the setting looks like the child's own life.**
   - A meta-analysis of 34 studies (5,473 children) found moderate positive effects of prosocial TV, largest for altruism. It also found that "aggressive prosocial" content (a fight, then a fix) backfired.
   - Fisch notes that Sesame Street prosocial effects showed up mostly when the real situation looked like the one on screen.
   - Writers also point out that many shows model the bad behaviour for most of an episode and only fix it at the end, and young children remember the middle.
   - *Rule:* model the kind act directly in everyday play (a sled, a snack, a toy). **Never stage grabbing, then sorry.**
   - Sources: [Mares & Woodard 2005, Media Psychology (via Annenberg report)](https://www.annenbergpublicpolicycenter.org/wp-content/uploads/19960617_Postive_Effects_report1.pdf), [Prosocial media meta-analysis, 72 studies (PubMed 29083208)](https://www.pubmed.gov/29083208/), [Fisch, chapter on prosocial TV](https://www.taylorfrancis.com/chapters/mono/10.4324/9781410610553-8/science-technology-shalom-fisch), [The Conversation via UC Davis: how kids' TV makes the moral stick](https://www.ucdavis.edu/curiosity/blog/conversation-how-does-childrens-programming-make-moral-story-stick).
3. **Talking about it doubles the effect.** In the Daniel Tiger study (127 children aged 2–6), empathy gains came with a grown-up talking about the show. A 2019 follow-up found children used the app's strategies more a month later.
   - *Rule:* the guide names the kind act in under 8 words ("Your turn, Wick!", "Wick says thank you!"). The grown-ups' area can carry a one-line "talk about it" prompt per place.
   - Sources: [PBS: How Daniel Tiger teaches social skills (Rasmussen)](https://www.pbs.org/parents/thrive/how-daniel-tiger-helps-teach-social-skills-to-preschoolers), [Texas Tech study news](https://www.depts.ttu.edu/comc/research/news/empathy-daniel-tiger.php).
4. **Toddlers help without being asked, and paying them makes them help less.**
   - Most 18-month-olds help an adult within seconds with no reward (Warneken & Tomasello 2006).
   - 20-month-olds who were given a *material* reward for helping later helped less. Praise did not have that effect (Warneken & Tomasello 2008).
   - *Rule:* kind acts in Ramble Hollow are answered with **thanks, a hug and a happy sound, not hearts or stars.** The cocoa delivery's 3 hearts are a play loop. Do not add token rewards to turn-taking, sharing or helping beats.
   - Sources: [Max Planck press release (2006)](https://www.mpg.de/532681/pressRelease20060302), [APA Monitor summary](https://www.apa.org/monitor/dec06/kids), [Warneken & Tomasello 2008, Dev Psych, "Extrinsic rewards undermine altruistic tendencies"](https://scholars.duke.edu/publication/1458228).
5. **Fairness is still growing between 3 and 8.** Most 3–4-year-olds share selfishly, and by 7–8 most choose equal splits (Fehr, Bernhard & Rockenbach 2008, 229 children).
   - *Rule:* show fair splits and taking turns as the normal, happy way. Never tell a child off for not sharing. Let the characters do the fair thing and let the child copy it.
   - Sources: [Fehr et al. 2008, Nature, "Egalitarianism in young children"](https://ui.adsabs.harvard.edu/abs/2008Natur.454.1079F/abstract), [National Geographic summary](https://www.nationalgeographic.com/science/article/children-learn-to-share-by-age-7-8).
6. **Joint play and turn-taking with a partner emerge around age 2 to 3, and waiting for a turn builds self-control.**
   - Brownell's review shows that cooperative, turn-taking play with peers becomes reliable at 24–30 months.
   - Harvard's Center on the Developing Child frames back-and-forth turns as practice for self-control and getting along.
   - *Rule:* keep each wait short (a few seconds) and give the waiting character something kind to do (wave, cheer). The child's tap is often the "go" that ends someone's wait.
   - Sources: [Brownell 2011, "Early developments in joint action" (PMC3474705)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3474705), [Harvard Center on the Developing Child: serve and return](https://developingchild.harvard.edu/key-concept/serve-and-return/), [EF activities guide](https://developingchild.harvard.edu/wp-content/uploads/2024/10/Enhancing-and-Practicing-Executive-Function-Skills-with-Children-from-Infancy-to-Adolescence-1.pdf).

Caveat: these effects are modest, and several come from press summaries or abstracts rather than full papers. They support the *direction* of the design (show it plainly, name it briefly, thank instead of pay), not any promise of measured outcomes.
