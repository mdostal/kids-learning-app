# Ramble Hollow — Full Build History & Content Stories Pack

> **Free Fall OSS · Drop #1** (`ramblehollow.com` · `ramblehollow.app` · `github.com/mdostal/kids-learning-app`)
> **Verified Repo Telemetry (Nov 28 – Dec 15, 2026):** 18 calendar days · **898+ commits** · **177+ merged PRs** · **10 painted worlds** · **113 voice-guided learning activities** · **12 named 3D plushie friends across 9 creature species** · **2,141 spoken lines (1,839 clips packed into 16 offline PWA bundles)** · **99 unit test suites (1,579 passing tests)** · **0 app-initiated network calls (CI-enforced)** · **\$0 forever (MIT)**.

This document is the canonical story library for Ramble Hollow: **6 complete, data-backed editorial stories** covering the full build arc—including the **two-part Ariadne UI complexity & accessibility cleanup** (both inside the kids' app and across `ramblehollow.com`)—followed by ready-to-ship channel adaptations (Show HN, LinkedIn, X/Threads, Reddit, and 60-second short-form video scripts).

All stories are also live on the web at **[ramblehollow.com/stories.html](https://ramblehollow.com/stories.html)** and mirrored in structured JSON at **[ramblehollow.com/data/ramble-hollow.json](https://ramblehollow.com/data/ramble-hollow.json)**.

---

## Story 1: From Blank Repo to 113 Voice-Guided Kids' Games in 18 Days

**Angle:** *Founder story / Multi-agent engineering retrospective / Show HN & LinkedIn flagship*
**Key Numbers:** Nov 28 – Dec 15, 2026 · 898 commits (peaking at **225 commits on Dec 3**) · 177 merged PRs · 61.8k LOC TypeScript + 32.7k LOC tests · 99 suites / 1,579 unit tests.

### The Full Story
On November 28, 2026, Ramble Hollow started with two commits and one non-negotiable sentence in the founder spec:

> *"We aren't trying to make money on it at all — just releasing a free app to kids."*

Anyone who has handed an iPad to a 3-to-7-year-old knows the trap: "free" phonics and counting apps greet toddlers with \$12/month paywalls, flashing loot boxes, dark-pattern streak timers, and ad SDKs quietly phoning home from a child's tablet.

Instead of complaining, Mathew Dostal scaffolded a TypeScript + Vite + Phaser 3 + PWA repository on Day 2 (`eb1a534`) and set up a Pantheon multi-agent workflow—pairing human creative direction and taste with parallel build, art-pipeline, QA, and review agents across 6 model families—where every pull request was gated by TypeScript, ESLint, Vitest, Playwright, and visual verification.

- **Days 1–2 (Nov 28–29):** Locked the founding rules (original characters, respectful separate holiday worlds, zero money, zero network calls) and landed the CI privacy gate (`tests/unit/privacy.test.ts`) before building a single world.
- **Days 3–6 (Nov 30 – Dec 3, peak 225 commits/day):** Shipped 10 complete learning worlds and **113 voice-guided activities** spanning **Letter Garden** (19 phonics/reading/spelling games), **Counting Cove** (19 math/logic/coins games), **Doodle Path** (16 print + custom-stroke school cursive games), **Cloud Meadow & Music Pond** (coloring book, free draw, puzzles, xylophone, drums, breathing buddy), **Maker Barn** (house builder, live village-window room designer, 6×6 symmetry quilts), **Christmas Village**, **Hanukkah Cove**, **Kwanzaa Meadow**, **Whisper Woods**, and **Shell Shore**.
- **Days 7–13 (Dec 4–10):** Recorded 1,839 voice clips, wrapped native Capacitor tablet builds, and hit our most important creative inflection point: **rejecting flat 2D placeholders** to pivot to a painted isometric storybook world.
- **Days 14–18 (Dec 12–16):** Audited visual complexity with **Ariadne**, shipped the 4-tab Adult Menu + 9-tile town spread + universal `?` tutorials + 16-pack offline voice bundler + 12 cohesive 3D plushies across 9 species + the opening village fly-in + built-in `?devmap=1` Dev Map Editor + 5 clean `ramblehollow.*` domains + MIT open-source launch as **Free Fall OSS · Drop #1**.

**The Real Lesson:** Multi-agent coding makes implementation velocity almost free—898 commits in 18 days proves it. What didn't get automated was **taste**: rejecting flat sprites that looked "good enough for a demo," catching a floppy-eared bunny that accidentally wore the guide's scarf, or noticing when a village screen felt visually noisy to a 4-year-old. Human taste + automated quality gates (Vitest + Ariadne) is the multiplier.

---

## Story 2: Two Ariadne Audits, 28 Contrast Failures, and How Objective UI Cleanup Transformed Both the App and the Website

**Angle:** *Design engineering / Accessibility / Visual complexity case study (Flagship Ariadne Story!)*
**Key Numbers:**
- **In-App Adult Menu (Dec 13):** `168–171` controls (HEAVY) → 4-Tab Dialog (`<=35` controls/tab, PR #160); `2.11:1` WCAG AA contrast failure (`#fff` on `#3cc7a8`) & clipped Age Band `A`/`E` buttons fixed.
- **In-App Village Center `(0,0)` (Dec 13):** **92.5 / 100 (HEAVY)** — `57.1%` of map objects (`28/49`) and `10/11` signposts crammed on one tile while 5 of 9 tiles were empty → spread across all 9 launch tiles + automated `home-map-spacing.test.ts` (PR #164, #166, #167).
- **Launch Website (`ramblehollow.com`, Dec 15–16):** v1 Baseline **41.3 Desktop / 39.3 Mobile (HEAVY)**, **28 WCAG contrast failures**, **2,108 visible words**, **53 sectioning nodes**, **deleted mobile nav** → 30-Agent Judgment + 3 iterative rebuild passes → **< 30 CLEAR**, **0 contrast failures across all 5 pages**, **0 heavy screens**.

### The Full Story
When you ship fast, complexity hides in plain sight. A feature that felt helpful in isolation—one more setting toggle, one more village signpost, one more landing-page section—quietly piles up into cognitive overload.

Instead of relying on vibes, we ran **Ariadne** (an automated Playwright + axe-core/APCA + DOM visual-complexity crawler) at two decisive moments in Ramble Hollow's history:

#### Part A: Inside the Kids' App (Dec 13, 2026)
Ariadne crawled the Grown-Up Area (`src/parent/parentArea.ts`) across desktop (`1440×900`) and tablet (`1024×768`) and paired it with a spatial complexity audit of all 16 live WebGL screens:
1. **The 171-Control Settings Wall:** Ariadne flagged `/settings` as **HEAVY** (`168–171` controls against a `100` ceiling, `20` sections) because all 10 worlds and ~120 quick-jump game buttons dumped into one scroll modal. Worse, screenshot inspection caught **Age Band buttons `A` and `E` horizontally clipping outside the card**, and `ariadne contrast` caught **`2.11:1` WCAG AA failures** on every active teal button (`#ffffff` over `#3cc7a8`).
   - **Shipped Fix (PR #160):** Redesigned the Grown-Up dialog into **4 focused tabs** (*Kids & Learning*, *Quick Jump* with collapsed world accordions, *Safety & Area Lock*, *Progress & Device*), fixed every contrast token to WCAG AA/AAA, and eliminated horizontal clipping.
2. **The 92.5 / 100 Village Pile-Up:** Spatial metrics exposed why the village plaza felt busy: **`28 of 49` interactive objects (57.1%) and `10 of 11` signposts** were stacked onto Center Tile `(0,0)` while **5 of the 9 launch tiles sat completely empty**, causing `11` simultaneous skill pills, `2` direct hitbox overlaps, and `5` viewport-edge label clips.
   - **Shipped Fix (PR #164, #166, #167):** Spread towns, signs, and friends cleanly across all 9 painted launch tiles, cleaned up the 2-row Picture Map overlay, and added an automated `home-map-spacing.test.ts` guard so crowding can never regress.

#### Part B: On the Launch Website (`ramblehollow.com`, Dec 15–16, 2026)
Right after shipping v1 of the website, we turned Ariadne on `ramblehollow.com` itself:
- **v1 Baseline:** Desktop **41.3 (HEAVY)** · Mobile **39.3 (HEAVY)** · **28 WCAG/APCA contrast failures** (`.pillar-metric` at `3.11:1`, `.eyebrow` at `3.34–3.74:1`, `.cast-footer` & `.campaign-channel` at `3.92:1`) · **2,108 visible words** · **53 sectioning nodes** (`43 <article>` cards!) · and `.nav-links { display: none; }` completely deleting navigation on mobile.
- **30-Agent Judgment + 3 Measured Optimization Passes:** We convened 6 specialized critique panels (30 expert judges: Parents & Educators, Visual & Motion Design, Ariadne/A11y/COPPA, Species Lore & Toy Strategy, Engineering/OSS Critics, and Free Fall Launch Growth), split the 2,108-word monolith into 5 focused pages (`/`, `/stories.html`, `/engineering.html`, `/press.html`, `/privacy.html`), replaced every failing color token with AAA/AA ink (`#185a68` at `6.63–7.78:1`, `#17593b` at `7.30:1`, `#9e2a38` at `7.38:1`), replaced 43 `<article>` wrappers with semantic `<ul><li>` lists, built a real accessible mobile drawer + WAI-ARIA tabs + WCAG 2.2.2 snow pause control, and ran **3 iterative visual + Ariadne refinement passes**:
  - **v2 Rebuild:** `/` Desktop **29.7 CLEAR** · Mobile **28.3 CLEAR** · **0 contrast fails** · **0 heavy screens**.
  - **Pass 1 (+Stories Hub, unclipped hero, side-by-side CTAs, plushie accents):** `/` Desktop **29.9** · Mobile **28.3** · `/stories.html` **26.7 Desktop / 26.1 Mobile** · **0 contrast fails**.
  - **Pass 2 (3-col iPad install strip, unified worlds filter/directory cutting 13 controls, pill mobile trust row, framed Before/After slider):** `/` Desktop **28.8** · Mobile **27.1** · `53` controls · **0 contrast fails**.
  - **Pass 3 Final (mobile Before/After badge overlap fix, eager plushie thumbnails, tightened safety/world prose):** `/` Desktop **28.3 CLEAR** · Mobile **26.7 CLEAR** · `1,084` words (-48.6% vs v1) · **0 contrast fails**, **0 heavy screens**, **0 broken images**, **0px horizontal overflow** across all 5 HTML pages.

**Takeaway:** Running Ariadne before launch turned subjective "does this look clean?" debates into an unmistakable scoreboard—both for a 4-year-old tapping an iPad and for a parent deciding in 5 seconds whether to trust `ramblehollow.com`.

---

## Story 3: "Wait, That Was a Bunny?!" — Killing Flat Placeholders & Designing 12 Named Plushies Across 9 Creature Species

**Angle:** *Art direction / Character design / Toy-line sustainability model*
**Key Numbers:** 12 named plushies · 9 distinct creature species · 4×2 chroma-matted WebP sprite sheets · 3 full-body wearable outfits (`nubbin-mittens`, `nubbin-winter`, `bramble-boots`).

### The Full Story
Halfway through the 18-day sprint, the games worked—but the flat 2D placeholder sprites didn't feel like a place a child wanted to live. So we threw out the flat look and rebuilt the visual identity around **warm, tactile 3D felt-and-plush creatures** rendered into feather-edged 4×2 sprite sheets (idle, blink, stride, wave, cheer-hop) standing on painted snowy cobblestones.

Then came one of the funniest—and most important—creative moments of the build. During live review, Nubbin popped up next to the village guide wearing the exact same knit teal scarf, and the founder reacted immediately: *"Wait — that was a BUNNY character?!"* And right next to them were three golden glowing-antennae friends (`Lantern Sprite`, `Wick`, `Glim`, `Pipkin`), making the cast feel oddly mixed between *species names* ("Lantern Sprite", "Cloud Puff", "Leaf Sprout") and *personal names* ("Nubbin", "Wick", "Bramble", "Ember").

That single observation unlocked our **Worldbuilding & Toy-Line Taxonomy (`src/core/lantern/cast.ts`)**:
- **Every resident now has BOTH a Personal Name and a Creature Species** (**12 friends across 9 species**, grouped cleanly 4 / 4 / 4):
  - **Lantern Sprites (4):** **Luma** (Village Guide · teal scarf), **Wick** (cranberry), **Glim** (pine-green), **Pipkin** (plum)
  - **Hollow Spirits (4):** **Mallow** (*Cloud Puff*), **Fern** (*Leaf Sprout*), **Plum** (*Pom-Pom Sprite*), **Pip** (*Coral Critter*)
  - **Meadow & Woodland Friends (4):** **Nubbin** (*Lop-Eared Bunny* — who wears a matching teal scarf *gifted by Luma!*), **Bramble** (*Red Fox*), **Rocket** (*Panda Cub*), **Ember** (*Hearth Dragon*)

Now whole neighborhoods of Leaf Sprouts, Cloud Puffs, and Lantern Sprites can inhabit Ramble Hollow as the world expands—while Luma, Nubbin, Mallow, and Fern are the specific best friends you meet first. Better still, the **Name + Species** hangtag directly powers our forever-free sustainability plan: software stays **\$0 forever**, while optional physical plushies (starting with 1-pattern / 4-scarf Lantern Sprites) fund future worlds and translations—without ever placing a single store link or ad inside the kids' app.

---

## Story 4: The Village Fly-In → 60fps Phaser 3 + Building a Live `?devmap=1` Editor Inside the Game

**Angle:** *Game dev / WebGL engineering / Tooling*
**Key Numbers:** An opening swoop, first live Three.js (`PR #180`), then a pre-rendered film · 2 quality levels (`Rich / Lite`) · Interactive Dev Map Editor (`?devmap=1`, `PR #187`, zero prod overhead).

### The Full Story
We wanted the opening 3 seconds of Ramble Hollow to feel like opening a pop-up winter storybook—a sweeping 3D camera gliding over snowy 3D pine trees down into the cobblestone village where Luma, Nubbin, and Bramble wave hello—while keeping 113 mini-games rock-solid at 60 fps on older family iPads.

- **The opening swoop (`PR #180`, then the film):** The first version drew the swoop live with Three.js, loaded only when needed. The same week it was replaced by a short film rendered ahead of time in Blender (`tools/arrival/`): the painting is projected onto simple 3D shapes, and the film's last frame is the exact frame the map shows, so the cut to Phaser 3 is a 150 ms fade. The game no longer loads Three.js. A quality level picked for the device (`?quality=rich|lite|auto`) plays the film (Rich) or zooms four painted layers (Lite). A real-time 3D fly-in is planned and not built.
- **Built-In `?devmap=1` Interactive Map Editor (`PR #187`):** Placing cottages, signs, 3D pines, and plushies by editing pixel coordinates in TypeScript is painful. So we built a dev/preview-only overlay right inside the live Phaser scene: drag any building, signpost, tree, or character, trace walkable cobblestone paths, drop review pins, sketch art-direction notes directly onto the canvas, and export clean JSON coordinates or an annotated PNG in one click—stripped completely from production gameplay.

---

## Story 5: Enforcing Zero Network Calls in a Kids' App With 15 Lines of CI Code (Plus 16 Offline Voice Packs)

**Angle:** *Privacy engineering / Offline PWA architecture / COPPA by design*
**Key Numbers:** 2,141 spoken lines · 1,839 recorded clips → **16 binary precache packs** (`PR #175`, cutting precache entries from 2,300+ down to ~534) · **15-line CI test** (`tests/unit/privacy.test.ts`).

### The Full Story
Privacy promises in marketing copy rot the moment a busy developer drops in an analytics snippet or an external font link. In Ramble Hollow, privacy is a **unit test**:

`tests/unit/privacy.test.ts` recursively reads every `.ts` file under `src/` on every pull request and fails CI if `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `window.open(`, `_blank`, `location.href =`, or any external `http(s)://` / `ws(s)://` URL ever appears.

Going 100% offline created a real PWA engineering snag: **2,300+ individual voice and art files** choked Safari/Workbox service-worker precaching on iPads. In **PR #175**, we built a build-time binary voice packer (`scripts/pack-voice.mjs`) that collapses all **1,839 recorded clips** into **16 compact precache packs**, slicing total precache entries to ~534 so families tap *Add to Home Screen* once and hand their child an airplane-mode iPad for a 5-hour flight.

---

## Story 6: Free Fall OSS · Drop #1 — Buying 5 Clean Domains and Giving Everything Away Forever

**Angle:** *Launch announcement / Open-source philosophy*
**Key Numbers:** 5 domains (`ramblehollow.com`, `ramblehollow.app`, `ramblehollow.dev`, `ramblehollow.org`, `ramblehollow.kids`) · MIT code license · Free Fall OSS Drop #1.

### The Full Story
Ramble Hollow kicks off **Free Fall OSS**—a release series of genuinely useful, thoughtfully designed open-source software built to stay free forever.

To make Ramble Hollow effortless for parents, teachers, and contributors to remember (no cryptic `*.vercel.app` or `username.github.io` URLs), we wired all five clean domains:
- **`ramblehollow.com`** — Parent & educator storybook home, cast showcase, build stories, press kit & school IT checklist.
- **`ramblehollow.app`** — Direct 1-tap offline PWA (also reachable via **`ramblehollow.org`** and **`ramblehollow.kids`**).
- **`ramblehollow.dev`** — Live `dev` branch sandbox for contributors and `?devmap=1` layout testing.

The code (`src/`, `scripts/`, `tests/`, `website/`) is **MIT licensed**—any school district, library, or homeschool co-op can self-host it on an intranet behind strict firewalls with zero vendor data agreements.

---

## Ready-to-Publish Distribution Pack (Free Fall OSS · Drop #1)

### 1. Show HN Post (Hacker News)
- **Title:** `Show HN: Ramble Hollow – Open-source, zero-network 3D plushie learning world for kids 3–7 (113 games, Phaser 3 + TypeScript)`
- **URL:** `https://ramblehollow.com/`
- **First Comment:**
  > Hi HN — I built Ramble Hollow (MIT) over 18 days because every learning app for my kids' age group (3–7) either gated phonics behind \$12/month subscriptions or streamed telemetry from a toddler's tablet.
  >
  > A few engineering details you might find interesting:
  > - **CI-enforced zero network calls:** `tests/unit/privacy.test.ts` scans all `.ts` files in `src/` and fails the build if `fetch`, `WebSocket`, `window.open`, or any external URL appears.
  > - **Offline PWA voice packing:** 1,839 recorded clips (2,141 spoken lines) are binary-packed at build time into 16 Workbox precache packs so iPads work in airplane mode.
  > - **Opening film → Phaser 3:** A short pre-rendered film swoops into the snowy village and ends on the exact frame the game starts on, so 60 fps Phaser 3 gameplay takes over with no flash (with `?quality=lite` and `?voice=device` flags).
  > - **Ariadne UI cleanup:** We ran automated DOM/contrast complexity audits both inside the app (turning a 171-control Adult Menu into 4 tabs and spreading a 92.5/100 crowded village across 9 tiles) and on `ramblehollow.com` (dropping 28 WCAG contrast fails to 0 across 3 rebuild passes).
  >
  > Play instantly at `https://ramblehollow.app`, read the full build & Ariadne cleanup stories at `https://ramblehollow.com/stories.html`, or inspect the code at `https://github.com/mdostal/kids-learning-app`. Happy to answer questions on the film-to-Phaser handoff, voice packing, or multi-agent workflow!

### 2. X / LinkedIn Thread — "The Ariadne UI Cleanup Story" (6 Posts)
1. **Hook:** We shipped 113 kids' learning games in 18 days — then ran an automated UI complexity & accessibility audit (Ariadne) on our own work. It humbled us fast. Here's what broke, what we fixed, and the exact before/after numbers 🧵
2. **Inside the app (Adult Menu):** Ariadne flagged our Grown-Up Settings screen as HEAVY: **171 controls** in one scroll wall, **2.11:1** contrast failures on active teal buttons, and Age Band buttons literally clipping off the card edges. Fix (PR #160): 4 clean tabs (`<=35` controls), WCAG AA/AAA tokens, zero clipping.
3. **Inside the app (Village Map):** Spatial audit scored Village Center `(0,0)` at **92.5 / 100 (HEAVY)**: 57% of objects and 10/11 signs were jammed on one tile while 5 of 9 tiles were empty. Fix (PR #164/#166): spread towns across all 9 painted tiles + added an automated spacing test so crowding can't come back.
4. **On the launch site (`ramblehollow.com`):** v1 looked cozy to us, yet Ariadne scored it **41.3 HEAVY** with **28 WCAG contrast failures**, **2,108 visible words**, **53 sectioning nodes**, and hidden mobile navigation.
5. **The 30-Agent + 3-Pass Rebuild:** We ran 6 expert panels (parents, teachers, a11y, COPPA, motion design, OSS critics), split the monolith into focused pages, fixed every contrast token, added living plushie animations + Web Audio chimes + 15-sec iPad install QR, and iterated 3 times. Result: **0 contrast fails, 0 heavy screens, <30 CLEAR** across desktop & mobile.
6. **CTA:** Ramble Hollow is **Free Fall OSS · Drop #1** — 100% free, zero tracking, MIT open source. Play at `ramblehollow.app` or read the full stories & before/after breakdown at `ramblehollow.com/stories.html`.

### 3. Reddit Post (`r/parenting`, `r/homeschool`, `r/opensource`)
- **Title:** `I built a 100% free, zero-ads, zero-tracking learning world for ages 3–7 with 113 phonics, math, cursive, and holiday games — works offline on an iPad and is open source forever`
- **Body Highlights:** Focus on plain-English parent peace of mind: 15-second iPad install (`ramblehollow.app` → Share → Add to Home Screen), works on airplane mode, 12 named 3D plushie friends (Luma the Lantern Sprite, Nubbin the Lop-Eared Bunny, Mallow the Cloud Puff, Fern the Leaf Sprout...), zero reading required, no harsh buzzers or streak timers, respectful separate Christmas/Hanukkah/Kwanzaa worlds, and MIT source code + privacy proof at `ramblehollow.com`.

### 4. 60-Second Short / Reel / TikTok Script
- **0–8s (Hook):** *"Every kids' learning app wanted \$12/month and tracked toddlers. So we built 113 games in a 3D plushie village and made it free forever."* (Visual: the opening film swooping over snowy pines.)
- **8–22s (Play & Cast):** Show Luma the Lantern Sprite & Nubbin the Lop-Eared Bunny walking across the snowy village, opening Letter Garden's animated `?` phonics tutorial, Counting Cove math, and Doodle Path cursive.
- **22–38s (The Ariadne UI Cleanup Twist):** Flash the real "Before" 171-control settings wall & crowded 92.5/100 village → wipe to the clean 4-tab menu, spread-out 9-tile map, and `ramblehollow.com` dropping from 28 contrast fails to 0.
- **38–50s (Zero-Network Proof):** Show `tests/unit/privacy.test.ts` failing CI if `fetch` ever enters `src/` + turning on iPad Airplane Mode while voice-guided games keep playing.
- **50–60s (CTA):** *"Free Fall OSS Drop #1. No accounts, no ads, \$0 forever. Open `ramblehollow.app` on any iPad or grab the code at `ramblehollow.com`."*
