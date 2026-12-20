# Hearts and Stars, the Cozy Shop and the Tandem Sled cocoa delivery (plan)

Ticket: PANT-2640 (Hive Plan), epic PANT-2639. Feeds PANT-2641 (Execute: sled delivery), PANT-2642 (Execute: shop and HUD jar) and PANT-2643 (Verify).

This locks three specs: the persisted Hearts and Stars wallet in `Progress`, the Cozy Shop with price bubbles that need no reading, and the rope-pulled tandem sled delivery. It builds on the sled seat and rig spec in `docs/plan/grounded-walk-footprints-occlusion-sled.md` §5 (PANT-2631). Every "current" claim below was read from `dev` at `abb0e76`.

Still free, with no money anywhere (`docs/SPEC.md` "Free, no money"): hearts and stars are play tokens. Nothing in this plan links to a store, an account or a price in real money.

## 1. What is on dev today

| Area | Where | What it does | What this plan changes |
| --- | --- | --- | --- |
| Stars | `src/core/progress.ts` `complete()`, `totalStars`, `starsIn()` | A star is the first finish of an activity. Stars are **derived** from `child.done` (`totalStars = done.length`) and nothing stores them separately. Door star rows, the map and the sticker book all count `done`. | Spending must never remove a finished activity, a sticker or a door star. So spending goes through a separate ledger (§2), and `done` stays as it is. |
| Hearts | none | "Hearts" today are only the letter-partner fill art in Paper Porch (PANT-1664), not a token. | New token, stored in the wallet. |
| HUD | `src/scenes/UiScene.ts:57-85`, `HUD` in `src/core/layout.ts:26` | A star icon and a number at `HUD.stars (168, 70)`, counting up 700 ms after a star flies in. `markState('stars', totalStars)`. Game size is 1180×820. | Add a heart counter. `markState('stars')` keeps meaning lifetime stars, because 18 e2e specs read it as `data-stars` (`tests/e2e/*.spec.ts`). |
| Outfits | `src/core/lantern/outfits.ts` | `WornLayers = { hat, scarf, mittens }` booleans, one winter outfit, saved per skin in `child.outfits`. | Add optional tints for bought hats and scarves. |
| Dress-Up House | `src/core/lantern/places.ts:676`, `WorldScene.ts:101` | Painted place with four seats (Puff, Sprout, Plum, Pip) and props `toy-box`, `lantern`, `outfits`. The `outfits` prop opens `dressUp()`. | Add an `atelier` prop: the shop counter. |
| My room | `src/core/activities/maker/room.ts:30` | `ROOM_PIECES` (8 kinds plus the bed), saved per child in `child.room`. | Bought decor joins the room tray. |
| Sled | `HomeScene.ride` (`HomeScene.ts:2470`), `SLED_RIDE` and `SLED` in `worldThings.ts:228` | Tap the sled on Sled Hill (`sledHill` node, 248,540) for a downhill tween ride. | Kept as is. The delivery is a separate flat-ground tow, and it reuses the seat and rig from PANT-2631 §5. |
| Walk input | `HomeScene.ts:422-438` | Tap open snow, or hold and drag: the hero follows the trails. `PuppetView` `WALK_SPEED = 245` px/s. | Used unchanged to pull the sled (§4). |

## 2. Wallet in `Progress` (locked)

### Data

`Child` gets two optional fields. They are additive like `stories`, so **`PROGRESS_VERSION` stays 2** and an old save just has no wallet yet.

```ts
export interface Wallet {
  /** Hearts to spend now. 0..HEART_CAP. */
  hearts: number;
  /** Stars earned outside activities (deliveries), lifetime. 0..999. */
  bonusStars: number;
  /** Stars spent in the shop, lifetime. Never more than done.length + bonusStars. */
  starsSpent: number;
  /** Shop item ids owned, in the order bought (unknown ids dropped on load). */
  owned: string[];
  /** Picked per slot, from owned items only. */
  equip?: { ribbon?: string; topping?: string; chime?: string };
  /** Treats waiting to be given to a friend, by item id. 0..3 each. */
  pocket?: Record<string, number>;
  /** Friends who have had a cocoa delivery (first time pays a star). */
  delivered?: FriendId[];
}

export interface Delivery {
  /** Who rides the sled holding the mug. */
  rider: FriendId | 'lantern';
  /** The shivering friend the cocoa goes to. */
  to: FriendId;
}
// Child gains:  wallet?: Wallet;  delivery?: Delivery;
```

`HEART_CAP = 99`. That is two digits on the HUD, and 99 hearts cover the whole hearts catalog three times over.

### Rules

- **Lifetime stars stay where they are.** `totalStars` and `starsIn()` are unchanged. The sticker book, door star rows, the map and `markState('stars')` all keep counting `done`.
- **Spendable stars** are `starJar = done.length + bonusStars - starsSpent`, clamped to at least 0. On load, `starsSpent` is clamped to `done.length + bonusStars`, so a grown-up's reset (which empties `done`) can never leave the jar negative.
- **One kind per item.** Each catalog item is priced in hearts **or** stars, never both, so a price bubble is always one row of one icon.
- **Parse.** `parseWallet` clamps every number with `int()`, keeps only `owned` ids that are in the catalog (and drops duplicates), keeps an `equip` value only if it is owned and fits its slot, caps each `pocket` count at 3, and runs `delivered` through `friendIds()`. `parseDelivery` needs `isFriendId(to)`, a rider that is a friend id or `'lantern'`, and `rider !== to`. Anything else drops the delivery and never crashes.
- **Clone and reset.** `cloneChild` deep-copies `wallet` and `delivery`. `reset()` deletes both, and its "nothing to reset" check includes them. The grown-up's reset text already says "stars", and it now clears hearts and owned items too, so the line becomes "stars, hearts and shop things".
- **Storage.** Same `kla.progress` record, saved on every change via `changed()`. It stays on the device only.

### API (current child, Phaser-free, unit-tested)

```ts
get hearts(): number
get starJar(): number
earn(reason: EarnReason, n?: number): { hearts: number; stars: number }  // returns what was actually added
owns(itemId: string): boolean
buy(itemId: string): 'bought' | 'owned' | 'short' | 'unknown'
giveBack(itemId: string): boolean          // only an item bought in this shop visit (see §3)
equip(slot: 'ribbon' | 'topping' | 'chime', itemId: string | null): boolean
pocketCount(itemId: string): number
giveTreat(itemId: string, to: FriendId): boolean
get delivery(): Delivery | undefined
startDelivery(d: Delivery): boolean
finishDelivery(): { hearts: number; stars: number }   // pays, records `delivered`, clears `delivery`
cancelDelivery(): void
```

The earn amounts live in one table, `src/core/economy/earn.ts`, so balancing is a one-file change:

| `EarnReason` | Hearts | Stars | When |
| --- | --- | --- | --- |
| `delivery` | 3 | 1 the first time for each friend (`delivered`), otherwise 0 | `finishDelivery()` |
| `story-beat` | 1 | 0 | `advanceStory()` moves a beat forward (replays included) |
| `story-keepsake` | 2 more | 0 | The keepsake is earned for the first time |
| `meet-friend` | 1 | 0 | `meetFriend()` returns true |
| `activity-replay` | 1 | 0 | `activity-done` on a spot already in `done` (today this gives nothing) |
| `activity-first` | 0 | (the existing star) | Unchanged: `complete()` |

Hearts stop growing at `HEART_CAP`, and the floating hearts still fly but the number holds. There are no daily caps and no streaks, because zero frustration matters more than scarcity. Balance comes from prices (§3).

### Founder question 1 (two jars or one), shipped behind a default

The default is **two jars**. Hearts buy friendship and world things (scarves, sled ribbons, cocoa toppings, treats, chimes). Stars buy keepsakes (room decor, hats). `src/core/economy/earn.ts` exports `JARS: 'two' | 'one' = 'two'`. With `'one'`, the HUD shows one jar holding hearts plus spendable stars, every price is read as "tokens", and `buy()` spends hearts first, then stars. The data model is the same either way, so switching is a one-line change.

## 3. Cozy Shop (locked)

### Where it is

- It sits in the Dress-Up House: a new prop, `atelier`, the shop counter, run by **Pip** (who already sits `beside-toy-box`). Execute picks the box on the painting, clear of the four seats and the existing props, and keeps 24 px between tap boxes. Tapping it opens `ShopScene`, an overlay panel like `ActivityScene`, and the world pauses.
- Not in v1: a Market stall on the home map (`market` node 1440,1040, tile (1,1)). Not verified yet: whether children walk to tile (1,1) today.

### Catalog: `content/shop/catalog.json` (content as config, like `content/numbers/coins.json`)

```json
{ "id": "scarf-berry", "slot": "scarf", "pay": "hearts", "price": 2, "art": "shop.scarf-berry", "tint": "0xc0446a" }
```

`slot` is one of `hat | scarf | ribbon | topping | decor | treat | chime`. The v1 catalog has 19 items:

| Slot | Items | Pay | Prices | Applies as |
| --- | --- | --- | --- | --- |
| scarf | berry, sky, sunflower | hearts | 1, 2, 2 | `WornLayers.tint.scarf` on the walker (tints the existing winter scarf texture, so no new art) |
| ribbon | red, gold, rainbow | hearts | 1, 2, 3 | A bow on the sled rig (`equip.ribbon`) |
| topping | marshmallows, whipped cream, sprinkles | hearts | 1, 2, 3 | A sprite on the delivery mug (`equip.topping`) |
| treat | cookie, carrot | hearts | 1, 1 | Goes into `pocket` (at most 3 of each). Tap a friend to give one: a munch animation and a happy line |
| chime | bells, wood blocks | hearts | 2, 3 | The sled-route bells' sound set (`equip.chime`) |
| hat | pom-pom, star-knit | stars | 3, 5 | `WornLayers.tint.hat` plus a variant texture (star-knit needs one new sprite) |
| decor | snow globe, star lamp, mini sled, cocoa set | stars | 2, 3, 4, 5 | New `ROOM_PIECES` kinds `room-globe`, `room-starlamp`, `room-minisled`, `room-cocoa`. They show in the My room tray only once owned. |

`WornLayers` gains `tint?: { hat?: string; scarf?: string }` (hex from an owned item only). `parseOutfits` keeps a tint only when it matches an owned catalog item's `tint`.

### Price bubbles that need no reading

- **Cards:** 160×200 px with a tap box of at least 112×112 (README band A asks for 96 px, and this is bigger), 24 px between cards. The shelf is 4 per row, 2 rows a page, so 8 cards on a 712 px wide shelf. Slot tabs are picture buttons (hat, scarf, sled, mug, house, gift, bell) of 96 px.
- **Bubble:** under each card, `price` icons in one row (1 to 5), each 28 px, a heart or a star. There are **no numerals**. When spoken, the price is the number followed by the token word ("three hearts").
- **Can I afford it?** The icons the child has are filled. The ones still missing are hollow outlines. Owned items show a small tick and no bubble.
- **Buy (two taps, so a sibling can't buy by mashing):**
  1. Tap a card. The item hops onto the counter, Pip names it, and the bubble's icons light up one by one while Pip counts them out loud.
  2. Tap the 128 px jar on the counter. The tokens fly one at a time from the HUD jar to the counter, counted out loud, then the item wraps up and goes on straight away (worn, bowed, poured or sent to the room tray). A jar tap within 400 ms of step 1 is ignored.
  - **Short:** the hollow icons pulse once, Pip says "Two more hearts! Taking cocoa to a friend gives hearts.", the jar wiggles, and there is no buzz and no lock icon.
  - **Give back:** while the shop is open, an item bought in this visit has a back arrow on the counter, and tapping it refunds the full price. Closing the shop makes the purchase final. This gives a small child an undo without making shopping feel risky.
- `markState('shop', { slot, picked, jarHearts, jarStars })` for e2e.

### Pacing (balance target that Verify checks)

- The hearts catalog totals 24 hearts and the stars catalog totals 22 stars.
- A typical 15-minute session (assumption, to check with playtests): 3 first finishes (3 stars), 2 deliveries (6 hearts, 0 to 2 stars), 1 story beat (1 heart). That is about 7 hearts and 3 to 5 stars.
- So the hearts catalog takes about 4 sessions and the stars catalog about 5 to 6, there are always 1-cost items, and **after the very first delivery (3 hearts) at least 5 items can be bought**. A brand-new child with 0 tokens still sees cards they can work towards, and Pip points them at the cocoa sled.
- `tests/unit/economy.test.ts` simulates that session 20 times and asserts: the first purchase is possible after one session, nothing in the catalog needs more than 8 sessions, and no price is outside 1 to 5.

## 4. Tandem Sled cocoa delivery (locked)

### Flow

1. **Start.** A new world thing, `COCOA_KETTLE`, a steaming kettle on a stump beside the sled at `sledHill` (art px around 300,560; Execute places it clear of `SLED.area` and the trail). Tapping it starts the delivery when there is no `delivery` yet.
2. **Pick the rider and the friend.** The rider is the travel buddy (`child.buddy`), or Nubbin when there is none. The friend (`to`) comes from `deliveryTargets()`: friends with `where: 'home'` whose `at` has `snowfallAt(at) ≥ 0.25`, minus the rider, **met friends first**, rotated by `dayOf(now)`, so the same day gives the same friend and tomorrow a new one. Fallback: `wick` (home at 465,745). Not verified yet: which home friends' spots are snowy. Execute lists them in the PR.
3. **Load.** The sled rig from PANT-2631 §5 (one `Container`, back seat `(-22,-9)` for the rider, seat frame or its fallback crop) gets the rider holding a mug (a `cocoa.mug` sprite at the rider's paw plus the `equip.topping` sprite). Steam is 3 looping puffs, none in calm mode. The friend shows a shiver (a ±1.2 px jitter at 9 Hz, a little blue puff, and a mug thought-bubble icon above them) and a soft glow ring, so the child knows where to go without words.
4. **Pull.** The child moves the hero exactly as today (tap ahead, or hold and drag). The sled follows on a visible knit rope. With the sled, the hero walks at `0.8 × WALK_SPEED`, so the pull reads as effort.
5. **Arrive.** When the **sled** is within 90 px of the friend's ground point, the hero stops, the rope goes slack and the payoff plays.
6. **Payoff (about 3.6 s, no input needed, a tap does nothing):** the rider hops off and hands the mug over (500 ms), the friend's scarf wraps (the winter scarf layer tweens in, 400 ms), the mugs clink (`Tones.clink`, a new two-partial tone), a group hug (hero, rider and friend squeeze together, `cheer` plus a 0.06 squash, 900 ms), then 3 hearts float up and fly to the HUD heart counter, plus a star to the star counter the first time for this friend. Then `finishDelivery()`. The rider becomes the walking buddy again and the sled stays parked beside the friend until the kettle is tapped again (it then glides back to the kettle off screen, or in a 600 ms fade if on screen).

### One delivery at a time, delivered or put back (founder triage t-036, 2026-12-19)

The founder: "There needs to be a way to stop the hot cocoa delivery. The hot cocoa delivery also has to WORK so that we can take it to characters and not just keep picking up more or swapping." What was broken: a friend tap mid-delivery made that friend the walking buddy (a second friend joined the guide while the rider stayed in the sled), the kettle hid under the sled and the guide so a tap there only giggled, the waiting friend could be off screen with nothing showing where, Bramble and Panda stand ~145 painting px off the trail so the sled (90 px reach) could never get to them, tapping the waiting friend only waved, and walking off before reaching the kettle left a saved delivery with no sled at all. The rules now (`kettleStep`, `friendStep`, `stopStep`, `reachedFriend` in `src/core/lantern/cocoa.ts`):

- **One at a time.** While a delivery is under way the kettle never starts another: it jiggles, says `sled.cocoa-waiting` and the waiting friend's mug bubble pulses. Its tap box sits over the sled and the guide, so a tap on it always reaches it.
- **Friend taps never swap.** During a delivery a friend tap never changes the buddy or the rider. Tapping the friend waiting, or another friend out in the snow (the child chooses who gets the cocoa: `Progress.redirectDelivery`), walks the guide over along the trails and the last steps across the snow, and the payoff plays. Anyone else (not out in the snow) just waves.
- **Clearly marked.** The waiting friend shivers, has the glow ring and a small mug thought-bubble. Off screen, the bubble waits at the screen edge with a pointer toward them; tapping it heads there.
- **Arrival.** The sled within `ARRIVE_REACH` (90) **or the guide within `GUIDE_REACH` (160)** of the friend. Every friend who can be chilly stands within 160 of an open trail (unit-tested), so walking to them always delivers.
- **A way to stop.** A round, wordless "put the sled back" button (sled, mug and a curved back arrow; 88 px, `COCOA_STOP`) sits right of the guide medallion while the guide pulls the sled. Tapping it unhooks the sled in a puff (`Tones.puff`): no penalty, the rider walks with the guide again and the kettle is ready for another go. Taps on the sled itself still only giggle, so a younger sibling poking the sled never cancels anything.
- **Never without a sled.** Walk off before reaching the kettle and the sled hooks on behind the guide where they are.
- Calm and reduced motion: no jiggle, pulse, bob or pop-in (a soft brightening instead); sound plays after the tap.

### Rope and sled physics: path-follow tow

A free physics rope would let the sled cut through trees and fences. Instead, **the sled follows the hero's own path**:

- **Breadcrumbs.** While carrying, `HomeScene` pushes the hero's ground point to a ring buffer every 6 px walked (at most 256 points, allocated once). `trail.s` is the arc length walked so far.
- **Sled position.** `sledS = max(sledS, trail.s - ROPE_LEN)` with `ROPE_LEN = 70 × HOME_MAP.scale`. The sled sits at the breadcrumb at `sledS` (linear between points), so it only ever moves forward along where the hero walked, and stays on trails.
- **Smoothing.** The shown sled position eases toward that point with τ 90 ms, so a sudden hero turn doesn't jerk it. Its heading is the breadcrumb tangent, smoothed over 40 px, and shown as `scaleX = ±1` facing plus a tilt of up to 6° (2.5D, no top-down rotation). Depth follows the PANT-2631 rule: `container.depth = sled ground y`.
- **Coasting.** When the hero stops, the sled keeps moving at its last speed and slows at 900 px/s² until it reaches `trail.s - ROPE_LEN`. It never passes the hero.
- **Hero walks back toward the sled:** `sledS` never goes backwards, so the rope goes slack and the sled waits. Pulling resumes once `trail.s - ROPE_LEN` passes `sledS` again.
- **Rope drawing.** One `Graphics`, redrawn each frame (pre-allocated, no per-frame `add.*`), as a quadratic curve from the hero's paw anchor to the sled's front ring. Sag = `clamp(ROPE_LEN - straightDist, 0, 40) × 0.6` px downward, so it is taut when pulling and droops when slack. Two strokes (a 5 px yarn color under a 2 px lighter knit dash) give the knitted look. In calm mode the sag is the same but there is no wobble. In Rich, add a ±1 px wobble at 3 Hz while moving.
- **The mug never spills.** The mug counter-rotates against the sled tilt (it stays upright) and the cocoa level is fixed. There is no failure state of any kind.
- Runner tracks: if PANT-2632's footprint pool has landed, the sled stamps twin runner prints every 30 px (Rich only), as that plan says.

### Founder question 2 (drag the rope, or tap ahead), answered by doing both

Both already move the hero today, and the tow only follows the hero, so **both work with no mode switch**: tap ahead and the hero walks there with the sled gliding behind, or hold and drag and the hero follows the finger. There is no separate "grab the rope" gesture in v1. Dragging a rope is a hard skill for a 2-year-old, and the hero already is the rope's end. If the founder wants a rope grab later, it fits behind the same tow (the grab point becomes the hero's walk target).

### Sibling co-play (ages 2 and 5) without breaking the delivery

- **Sled toys.** New `SLED_TOYS` world things along the trails around `sledHill` and the delivery routes: 6 snowdrifts (pop into `FX_PUFF`, regrow after `REGROW_MS`) and 4 bells (one pentatonic note each from the `equip.chime` set). Tap boxes are at least 96 px. They work any time, not only during a delivery.
- **A toy tap never moves the hero.** `pickAt` gives toys priority over open snow, and a tap that hits a toy is used up by it.
- **Two fingers.** `this.input.addPointer(1)`. The **first pointer down owns walking** until it lifts. While it is down, a second pointer can only tap toys and friends, and its taps on open snow are ignored, so the younger sibling can pop drifts while the older one drags the sled. When no pointer owns walking, any tap walks as today.
- **Doors and places while carrying.** Tapping a door or place sign walks the hero there, but instead of entering, the guide says `sled.cocoa-first` ("Let's bring the cocoa first!") and the friend's glow ring pulses once. The ways out of a delivery are the "put the sled back" button (t-036, above) and the HUD map (below), never a trap.
- **Taps on the sled or the rider** play a giggle and a steam puff and never cancel anything.

### Resume after an interruption (persisted)

- `startDelivery` saves `{ rider, to }` straight away, and the save goes through `changed()`. The breadcrumbs are **not** saved.
- **On reload, or on returning to the home map** (map jump, world door, app killed, child switched and back): if `delivery` is set, the sled rig appears loaded 70 px behind the hero (on the trail toward the junction the hero came from), the friend shivers again, and the delivery carries on. Nothing is lost and nothing restarts.
- **The map or a door while carrying** leaves the delivery saved. **Switching the child** keeps each child's own delivery, because it is per child.
- **The grown-up's reset** clears it. `cancelDelivery()` is only for code paths (for example, the target friend becoming the buddy). There is no child-facing cancel, because tapping the kettle again just says the friend is waiting.
- Calm mode: no steam, no rope wobble, no hug squash, and a payoff of 2.4 s. The sled and the hearts still show, because they tell the child what happened.

## 5. HUD jar (locked)

- `HUD.hearts = { x: 600, y: 70 }`: past `HUD.breathe` (470, hub only) with the same 48 px box margin. Execute adds it to `HUD_BOXES` and checks the existing layout unit test still passes. It shows a heart icon at scale 0.5 and the number, styled like the star counter.
- **Star number:** the HUD shows `starJar` (what can be spent). `markState('stars')` keeps `totalStars` (lifetime, read as `data-stars` by 18 e2e specs), and a new `markState('starJar')` and `markState('hearts')` are added. Spending counts down in step with the tokens flying to the counter. Earning counts up after the flight lands (700 ms, as today).
- Both counters stay visible while `areaLock` is locked (like stars today).
- **With `JARS = 'one'`:** one jar icon at `HUD.stars` holds `hearts + starJar`, and `HUD.hearts` is hidden.

## 6. Grown-ups area

The per-child Progress page (`src/parent/parentArea.ts`) adds one line: hearts now, stars to spend, and how many shop things are owned. It is read-only. The reset line names hearts and shop things. The existing `.p-stars` line ("Ada: 1 star earned so far.", asserted in `foundation.spec.ts:178`) keeps counting lifetime stars.

## 7. Acceptance for Execute (PANT-2641, PANT-2642) and Verify (PANT-2643)

1. **Wallet (Vitest, `tests/unit/progress.test.ts` and `economy.test.ts`):** round trip through `parseProgress(JSON.stringify(snapshot()))` keeps hearts, bonusStars, starsSpent, owned, equip, pocket, delivered and delivery. Junk (negative, huge, float, unknown id, equip not owned, rider equal to `to`) is dropped or clamped and never throws. A v2 save with no wallet loads with `hearts 0`, `starJar = done.length`. `buy` returns `short` without changing anything when the child can't afford it. `starJar` can never go negative, including after `reset()` with stars spent. `totalStars` never changes on a purchase.
2. **Catalog (Vitest):** ids are unique, every `price` is an integer from 1 to 5, every `pay` is hearts or stars, every `art` key has a file, every decor id is in `ROOM_PIECES`, and the pacing simulation in §3 passes.
3. **Tow (Vitest, `src/core/lantern/tow.ts` is Phaser-free):** for a recorded hero path, the sled point is always on the path, `sledS` never goes down, the sled never comes within `ROPE_LEN` of the hero along the path, and walking back gives slack with no backward motion. No allocations per step after warm-up (spy).
4. **Sibling input (Playwright):** with pointer 1 held and dragging, 10 taps from pointer 2 on snowdrifts and open snow leave the hero's target unchanged (a new `markState('walkTarget')` reading `PuppetView.walkTarget`). Every drift pops and the delivery finishes.
5. **Interrupt (Playwright):** start a delivery, reload mid-route, and the sled is back loaded with `markState('delivery')` unchanged. Map-jump to a world and back gives the same. Finish, and hearts go up by 3 and `starJar` by 1 (first time for that friend). A second delivery to the same friend gives 3 hearts and no star.
6. **Shop (Playwright):** with 3 hearts, buy the berry scarf in two taps and the walker wears the tint at once. A double-tap within 400 ms does not buy. Give back in the same visit refunds the price. After closing and reopening, there is no back arrow and the item stays owned. Short of tokens: hollow icons, no state change.
7. **Webgl frames (Playwright webgl):** the rope is taut while pulling and sags when stopped, and the rider is seated with the mug upright at 0.3 / 1.2 / 2.4 s. Do this for 3 riders (Nubbin, Bramble, Pip).
8. **Performance:** 60 fps on Rich and Lite on the gate machine (dragon) while towing with steam and two pointers.
9. `npx tsc --noEmit`, `npm run lint`, `npx vitest run` and `npm run build` are green. The existing e2e specs that read `stars` are unchanged and green.

### As built in PANT-2642 (Verify checks these, not the lines above they replace)

- **Selected price.** Cards are 160×184 with 28 px previews. Picking one shows the price in 112 px tokens below the shelf before the jar tap.
- **Colour, not tint.** Catalog items and `WornLayers` carry `color` (`WornLayers.color?: { hat?, scarf? }`), not `tint`: the art test forbids the `tint` token in `src`. The colour is painted onto canvas copies of the winter hat and scarf (`src/scenes/lantern/wool.ts`). Star-knit is a recolour only; there is no new sprite.
- **No `shop.*` art files.** Card pictures reuse existing art (wool recolours, the My room pieces, the carrot and bell textures) and small Graphics drawings in palette colours (`src/scenes/shopArt.ts`). Item 2's "every `art` key has a file" is replaced by "every catalog item draws a picture" until shop art is painted.
- **Decor is in `ROOM_DECOR`, not `ROOM_PIECES`** (`src/core/activities/maker/room.ts`). The tray shows a decor piece only once it is owned (`roomTray`); `validRoom` accepts both lists. Item 2's decor check reads `ROOM_DECOR`.
- **The HUD heart counter hides while an activity is open**, because the activity name plate sits where it is.
- **The HUD count drops at once on a purchase**, not in step with the flying tokens (§5).
- **Leda voice coverage floor is 0.85** (`tests/unit/voicePack.test.ts`) until the next voice run records the 56 lines in `content/lines/shop.json`; the device voice speaks them meanwhile.
- **Shop e2e:** `tests/e2e/shop.spec.ts` covers item 6. The double-tap check sends the card and jar presses in one browser task, so the game sees 0 ms between them however busy the machine is.

## 8. Execute order (small PRs, each resumable)

PANT-2642 goes first, because the sled pays into the wallet.

1. **Wallet in `Progress`:** types, parse, clone, reset, the API and `earn.ts`, with tests. No UI. (PANT-2642)
2. **HUD heart counter and `starJar`,** the new `markState` keys, and the earn hooks for story beats, meeting friends and activity replays. (PANT-2642)
3. **`catalog.json`,** the catalog tests and the pacing simulation. (PANT-2642)
4. **`ShopScene`** and the `atelier` prop: cards, bubbles, two-tap buy, give back, short. (PANT-2642)
5. **Apply bought items:** scarf and hat tints, room decor in the tray, the treat pocket, chime and topping equips. (PANT-2642)
6. **`tow.ts`** with tests, and the `COCOA_KETTLE`, rope drawing and target pick (uses the PANT-2631 rig, or the fallback crop until it lands). (PANT-2641)
7. **Payoff sequence,** `finishDelivery`, and resume on load and on return. (PANT-2641)
8. **`SLED_TOYS`,** the two-pointer ownership and the cocoa-first door line. (PANT-2641)

## 9. Questions for Grill or the founder

- **Founder:** two jars (the default) or one jar for 2 to 4 year olds? `JARS` switches it in one line (§2).
- **Founder:** is tap ahead or hold and drag enough, or do you want a separate grab-the-rope gesture? The default has no rope grab (§4).
- **Grill:** the HUD star number now shows what can be spent, not lifetime stars, so it goes down after a purchase. Is that fine next to door star rows that never go down, or should the HUD keep lifetime stars and show spendable stars only in the shop?
- **Grill:** `activity-replay` pays 1 heart for every replay. A child could farm hearts by replaying the easiest spot. Accept that (it is still practice), or pay only once a day per spot?
- **Grill:** the shop is in the Dress-Up House only. Should a Market stall come in v1, once walking to tile (1,1) is confirmed?
