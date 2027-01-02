# Ramble Hollow — Full Project Breakdown, Engineering Story & Launch Campaign

> **Ready-to-ingest handoff pack** for **LifeOS (`life-o`)**, **Fama / Flayr**, press, community launches, and social campaigns.
> Machine-readable JSON feed: [`website/data/ramble-hollow.json`](../website/data/ramble-hollow.json) · Live JSON endpoint: `https://ramblehollow.com/data/ramble-hollow.json`

---

## 1. Executive Summary (What It Is & Why It Matters)

**Ramble Hollow** (`github.com/mdostal/kids-learning-app`) is an open-source, MIT-licensed, 100% free learning world for children ages **3 to 7**.

Instead of paywalled flashcards, noisy ads, or dark-pattern subscriptions, kids explore a painted winter village inhabited by **12 original 3D plushie creatures**, walk through cozy doors into **10 themed worlds**, and play **118 voice-guided learning activities** covering phonics & reading, math & number sense, print & cursive handwriting, calm art & music, creative building, nature walks, and culturally researched winter holidays (Christmas, Hanukkah, and Kwanzaa).

### Core Positioning Pillars
1. **\$0 Forever, Zero Extraction:** No ads, no subscriptions, no accounts, no in-app purchases, no upsells.
2. **Zero-Network Kids-Safety Architecture (CI-Enforced):** `tests/unit/privacy.test.ts` statically scans all 307 files in `src/` on every PR and fails the build if `fetch()`, `XMLHttpRequest`, `WebSocket`, `window.open()`, `_blank`, or any external URL appears. Progress, stars, stickers, and drawings stay 100% on-device.
3. **Playable Without Reading & Zero Failure Screens:** Every prompt is spoken aloud (`2,141` spoken lines, `1,839` recorded voice clips packed into `16` offline bundles) and demonstrated with universal animated tutorials (`?` replay button). Wrong answers give gentle visual hints—never harsh buzzers.
4. **Sustainable Forever-Free Model:** The app and source code stay 100% free and MIT-licensed forever; optional physical plushies of the original 12-character cast fund ongoing worlds, translations, and maintenance.

### Live Links
- **Play Now (Production PWA):** `https://ramblehollow.app`
- **Latest `dev` Preview (3D Fly-In + Full Plushie Cast):** `https://ramblehollow.dev`
- **Interactive Dev Map Editor Preview:** `https://ramblehollow.dev/?devmap=1`
- **Official Website (GitHub Pages):** `https://ramblehollow.com/`
- **Open-Source Repository (MIT):** `https://github.com/mdostal/kids-learning-app`
- **Machine-Readable Data Feed:** `https://ramblehollow.com/data/ramble-hollow.json`

---

## 2. What Was Built (Complete Inventory)

### A. Verified Numbers Snapshot (`2026-11-28` → `2026-12-15`)

| Dimension | Verified Count | Source / Proof |
| :--- | :---: | :--- |
| Build Window | **18 days** | `Nov 28, 2026` → `Dec 15, 2026` |
| Total Commits | **896** | `git rev-list --count origin/dev` |
| Merged Pull Requests | **175** | GitHub PRs `#1`–`#187` |
| Playable Worlds | **10** | `src/core/worlds.ts` |
| Playable Activities | **113** (`112` unique kinds) | `src/core/worlds.ts` |
| Collectible Stickers | **113** | `src/core/worlds.ts` |
| Original 3D Plushie Characters | **12** (+ **3** wearable outfit variants) | `src/core/lantern/cast.ts` & `public/assets/lantern/plush/` |
| Spoken Dialogue Lines | **2,141** | `content/lines/*.json` (`27` files) |
| Recorded Voice Clips | **1,839** (packed into **16** offline bundles) | `public/audio/voice/leda/` + `tools/voice/pack.py` |
| Original Music Tracks | **3** | `public/audio/music/` + synthesized Web Audio instruments |
| TypeScript Source Code | **61,836 LOC** (`307` files) | `src/` |
| Automated Test Code | **32,727 LOC** (`223` files) | `tests/` |
| Passing Unit Tests | **1,578 tests** across **99 suites** | `npx vitest run` |
| Network Requests in `src/` | **0** | `tests/unit/privacy.test.ts` |

### B. The 10 Worlds & 113-Activity Curriculum

1. **Letter Garden (Phonics, Reading & Spelling — 4 zones, 19 activities):**
   - *Sprout Patch:* Find the Letter, Letter Pairs, Letter Sounds, ABC Train, Look & Find.
   - *Block Bridge:* Spin Blocks (Easy), Alphabet Wheel (Hard), Holiday Words, Bigger Words (4–5 letters).
   - *Picture Pond* (*Word Beach*, out on the map, from the version after 1.1): Picture & Word, Missing Letter, First Sound, Rhyme Time, Syllable Clap, Blend It.
   - *Word Tree:* Word Families, Dolch Sight Word Pop, Sight Word Memory, Compound Word Puzzles, Sentence Builder, Spelling Bee.
2. **Counting Cove (Math & Number Sense — 4 zones, 19 activities):**
   - *Tide Pools:* Count & Tap, Match the Amount, Ten-Frame Boats, More or Less, Quick Look (subitizing).
   - *Hop Dock:* Hop In (animated frog addition), Fly Away (bird subtraction), Make 5 / Make 10, Heavier or Lighter.
   - *Number Pier* (out on the map, by the islands, from the version after 1.1): Number Line Jumps, Missing Numbers, Hungry Fish (greater/less), Small to Big, Skip Counting.
   - *Shape Shop:* Find the Shape, Shape Sorting, What Comes Next (patterns), Play Coins, Shopkeeper Change, Measuring.
3. **Doodle Path (Print & Cursive Handwriting — 4 zones, 16 activities):**
   - *Big Letters:* Warm-Up Lines, Trace Shapes, Print Capitals (Straight, Slants, Curves), Trace Numbers 0–9.
   - *Little Letters:* Print Lowercase (4 stroke families), Letter Partners.
   - *Loop Lane:* Custom-stroke modern school cursive (`content/letters/cursive.json` — no font tricks!), cursive warm-ups, lowercase, capitals, and cursive joins.
   - *Paper Porch:* Free Write (gentle point-cloud check, zero wrong buzzers), Write Words, My Name (stays 100% on-device), Make a Greeting Card (printable behind parent gate).
4. **Cloud Meadow & Music Pond (Calm Play, Art & Music — 2 zones, 10 activities):**
   - *The painting orchard* (from the version after 1.1, out on the map): 20-Page Tap-to-Color Book, Free Draw (crayon, marker, glitter, stamps, undo), Dot-to-Dot.
   - *Puzzle Clouds* ("Crayon Hill" up to 1.1): Finger-Trace Mazes, Memory Match, 4/9/16-Piece Jigsaw Puzzles (even from the child's own drawings!).
   - *Music Pond:* Rainbow Xylophone, Sound Match, Rhythm Drums, Breathing Buddy (balloon inhale/exhale pacer accessible right from the hub).
5. **Maker Barn (Creative Building & Spatial Logic — 2 zones, 4 activities):**
   - Build a House, My Room (saved per child and visible through the village window!), 6×6 Mirror-Symmetry Pattern Quilt, Seasonal Tree (auto-follows date or parent override).
6. **Christmas Village (3 zones, 11 activities):** Trim the Tree, Count Ornaments, Wrap & Match Presents, Snowy Maze, Gingerbread House, Snow Friend, Sticker Scene, Ornament Hunt, Wreath Walk, Coloring.
7. **Hanukkah Cove (2 zones, 7 activities):** Light the Menorah (1–8 + shamash), Spin the Dreidel (nun, gimel, hei, shin), Make Latkes, Hanukkah Window, Gelt Hunt, Dreidel Letter Hunt, Coloring.
8. **Kwanzaa Meadow (2 zones, 7 activities):** Seven Principles Kinara (3 red, 1 black, 3 green), Harvest Basket (mazao) & Corn (muhindi) Counting, Mkeka Patterns, Kwanzaa Table, Harvest Walk, Corn Count, Coloring.
9. **Whisper Woods (2 zones, 7 activities):** Leaf Sort, Firefly Numbers, Letter Leaves, Shape Walk, Sound Hunt, Four Seasons, Multi-Zone Scavenger Hunt.
10. **Shell Shore (2 zones, 5 activities):** Shell Sort, Color Hunt, Tide Pool Count, Rhyme Basket, Left/Right Treasure Map.

### C. The 12-Character Original 3D Plushie Cast
- **Lantern Sprite** (Guide, teal knit scarf, glowing antennae)
- **Nubbin** (First Friend, floppy amber ears — plus `nubbin-winter` and `nubbin-mittens` full-body wearable plushie sheets)
- **Wick** (Cranberry scarf Lantern Kin), **Glim** (Pine-green scarf Lantern Kin), **Pipkin** (Plum scarf Lantern Kin)
- **Cloud Puff**, **Leaf Sprout**, **Pom-Pom Plum**, **Coral Pip** (Dress-Up House core residents)
- **Bramble** (Red woodland fox — plus `bramble-boots` rain-boots variant)
- **Rocket Panda** (Panda with stitched red-and-silver toy rocket backpack)
- **Ember** (Friendly plush dragon with felt wings & golden flame-tuft tail)

### D. Platform & Creator Tools
- **Hybrid 2.5D/3D Engine:** Opens with a cinematic **Three.js** perspective camera swoop into the snowy village and seamlessly hands off to **60 fps Phaser 3** isometric diorama play, with **Adaptive Quality Tiers** (`high` / `balanced` / `lite`) so older tablets stay smooth.
- **Offline PWA + Capacitor Native Wrappers:** Installable straight from Safari/Chrome to an iPad or Android home screen, plus native Android (`android/`) and iOS (`ios/`) Capacitor 8 projects.
- **Built-In Dev Map Editor (`?devmap=1`):** Dev/preview-only level editor (`src/core/lantern/devMapEditor.ts` + `src/scenes/lantern/devMapOverlay.ts`) for dragging buildings, signs, friends, and 3D pines, tracing paths, dropping pins, sketching notes on canvas, and exporting clean JSON coordinates or annotated PNGs.

---

## 3. How We Built It (Process, Architecture & Real Pivots)

This is the core **behind-the-scenes narrative** for technical blogs, Show HN, LinkedIn, and YouTube:

### 1. Pantheon Multi-Agent Engineering Pipeline
- Built in **18 calendar days** (`Nov 28` → `Dec 15, 2026`) by one founder directing **Pantheon**, a multi-agent engineering system running parallel git worktrees across **6 LLM families** (`Claude`, `Gemini`, `Grok`, `Kimi`, `Qwen`, `GLM`).
- Every feature flowed through isolated branches targeting `dev` with strict automated gates:
  1. `tsc --noEmit` (strict TypeScript)
  2. `eslint`
  3. `vitest` (`99` suites / `1,578` unit tests — including privacy & asset-manifest contracts)
  4. Playwright Canvas & WebGL E2E checks
  5. Automated visual QA (`SimMan` + live deploy-check screenshots)

### 2. Five Honest Pivots That Made the Product Real
1. **Rejecting Flat 2D Placeholders (Dec 2 & Dec 12):** Early functional prototypes used flat 2D vector scenes. The founder drew a hard line: *"this is NOT the game we want"*—so we spun off the flat version as Classic, painted a seamless **3×3 storybook world**, and rebuilt every character as a cohesive **3D felt-and-plush sprite** with grounded contact shadows and 3D snowy pines.
2. **Solving the 2,300-File PWA Precache Bottleneck (PR #175):** Shipping `1,839` individual `.ogg` voice files choked mobile service-worker installation. Building `tools/voice/pack.py` collapsed them into **16 binary precache packs**, cutting precache file counts by ~80% for instant offline tablet installs.
3. **Making Privacy Unbreakable in CI:** Instead of trusting future contributors (or AI agents!) not to sneak in a CDN font or analytics ping, `tests/unit/privacy.test.ts` regex-audits every file in `src/`.
4. **Hybrid 3D Fly-In Without Killing Low-End Tablets (PR #180):** Rather than forcing full heavy WebGL 3D everywhere, we paired a real **Three.js** opening fly-in with an ultra-lightweight **Phaser 3** painted diorama and adaptive quality tiers (`high` / `balanced` / `lite`).
5. **Building Visual Authoring Tools Directly Inside the Game (PR #187):** Editing world coordinates in code was slow and error-prone, so we built a dev/preview-only **Interactive Map Editor (`?devmap=1`)** right on top of the live game canvas.

---

## 4. What It Resulted In (Outcomes & Proof)

- **A complete, shippable, offline-first educational product** ready for iPads, Android tablets, and desktop browsers with zero external backend costs (`\$0/month` static hosting).
- **1,578 passing unit tests** and **0 runtime network dependencies**, making it safe to recommend in classrooms, homeschools, and pediatric waiting rooms.
- **Full open-source release under MIT** with contributor docs, issue templates, automated GitHub Pages deployment, and a machine-readable JSON feed for press and partner apps.
- **Reusable art & engineering blueprints**: 4×2 3D plushie sprite-sheet pipeline, custom-stroke handwriting/cursive recognizer, binary PWA voice packer, and in-canvas map editor.

---

## 5. Ready-to-Run Multi-Channel Launch Campaign

### Channel 1: Show HN (Hacker News)
- **Title:** `Show HN: Ramble Hollow – Open-source, zero-network 3D plushie learning world for kids 3–7 (Phaser 3 + Three.js)`
- **URL:** `https://ramblehollow.com/`
- **First Comment (Author Story):**
  > Hi HN! Over the last 18 days I built **Ramble Hollow**, a free, open-source (MIT) tablet learning world for kids ages 3–7 — no accounts, no ads, no subscriptions, and zero network calls.
  >
  > Live playable PWA: https://ramblehollow.app
  > Repo: https://github.com/mdostal/kids-learning-app
  >
  > A few engineering choices I thought HN might find interesting:
  > 1. **CI-enforced zero-network privacy (`tests/unit/privacy.test.ts`):** Every PR scans all 307 files in `src/` and fails if `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `window.open`, `_blank`, or any external `http(s)://` URL appears. All 4 child profiles, stickers, and drawings stay strictly in `localStorage`.
  > 2. **16-pack offline voice bundler:** The game has 2,141 spoken lines and 1,839 recorded OGG clips so kids never need to read. Pre-caching ~2,300 individual files stalled mobile PWA installs, so we pack them at build time into 16 bundles.
  > 3. **Hybrid Three.js → Phaser 3 with adaptive quality:** On launch, a Three.js camera swoops down into the painted 3×3 winter village before handing off to 60 fps Phaser 3 gameplay with 12 original 3D plushie sprite sheets. Older tablets drop cleanly to `balanced` or `lite` tiers.
  > 4. **113 activities & custom-stroke cursive:** Covers phonics/reading (Letter Garden), concrete math (Counting Cove), print + custom-stroke school cursive (Doodle Path), music/calm (Cloud Meadow), creative building (Maker Barn), nature walks, and respectful Christmas/Hanukkah/Kwanzaa worlds.
  > 5. **Built-in Dev Map Editor (`?devmap=1`):** In dev/preview builds, toggle Dev Mode to drag buildings/characters/trees, draw paths, annotate feedback on canvas, and export JSON coordinates.
  >
  > Built in 18 days (896 commits, 175 PRs, 1,578 unit tests) using a multi-agent workflow (Pantheon) with human creative direction and visual QA gates. Would love feedback from parents, teachers, and game/PWA engineers!

---

### Channel 2: Reddit Playbook
- **r/opensource & r/webdev & r/gamedev:**
  - *Headline:* `I open-sourced Ramble Hollow — a 100% free, zero-network 3D-plushie learning world for ages 3–7 (118 games, Phaser 3 + Three.js, 1,578 unit tests, MIT)`
  - *Visual:* Attach `website/assets/flyin-3d.webp` + `website/assets/hero-village.webp` + `website/assets/dev-map-editor.webp`.
  - *Key angle:* Show the `privacy.test.ts` static-check snippet + Dev Map Editor + 16-pack offline voice solution.
- **r/parenting & r/homeschool & r/ECEProfessionals:**
  - *Headline:* `Made a 100% free, offline, zero-ads learning world for ages 3–7 (phonics, math, print + cursive writing, Christmas/Hanukkah/Kwanzaa) — plays right on an iPad browser`
  - *Key angle:* Zero subscriptions, airplane-mode friendly, up to 4 kids per tablet, no failure screens, gentle voice narration, respectful separate holiday worlds.

---

### Channel 3: Product Hunt
- **Tagline (<=60 chars):** `Free, zero-tracking 3D plushie learning world for ages 3–7`
- **Short Description:** `10 cozy worlds, 113 voice-guided phonics, math, writing, music & winter-holiday games, 12 original 3D plushie friends, 100% offline PWA, MIT open source, \$0 forever.`
- **Maker Comment:** Share the founder's Nov 28 origin quote (*"just releasing a free app to kids"*), the 18-day build story, and the optional physical plushie sustainability model.

---

### Channel 4: X / Twitter Launch Thread (6 Posts)
1. **Post 1 (Hook + 3D Fly-In Video/Image):**
   > Every kids' learning app wanted \$12/mo and tracked toddlers.
   > So over the last 18 days we built **Ramble Hollow**: a cozy 3D-plushie learning world with **118 voice-guided games** across 10 worlds — and just open-sourced the entire thing under MIT.
   > \$0 forever. 0 ads. 0 accounts. 0 network calls.
   > Play free right now: https://ramblehollow.app
2. **Post 2 (Cast Visual):** Meet the 12 original 3D plushie friends — Lantern Sprite, Nubbin, Wick, Glim, Pipkin, Bramble, Rocket Panda, Ember, and the Dress-Up House crew (plus wearable winter scarves, mittens & rain boots).
3. **Post 3 (Curriculum):** 113 activities with zero reading required and zero failure screens: full phonics progression, animated math, custom-stroke print & cursive, xylophone & breathing buddy, nature walks, and fact-checked Christmas, Hanukkah & Kwanzaa worlds.
4. **Post 4 (Privacy Engineering):** Our kids-safety promise isn't a PDF—it's a CI gate (`tests/unit/privacy.test.ts`). Zero `fetch`, zero `WebSocket`, zero external URLs in `src/`. Plays completely offline in airplane mode with 1,839 voice clips packed into 16 PWA bundles.
5. **Post 5 (How We Built It):** Built in 18 days: 896 commits, 175 merged PRs, 61.8k LOC TypeScript, 1,578 unit tests, hybrid Three.js → Phaser 3 fly-in, and an in-game Dev Map Editor (`?devmap=1`) orchestrated via Pantheon across 6 AI model families.
6. **Post 6 (CTA):** Fork it, translate it, install it on your kid's iPad, or contribute a new world! Website & build story: https://ramblehollow.com/ · Repo: https://github.com/mdostal/kids-learning-app

---

### Channel 5: LinkedIn Founder Post (Long-Form)
- **Angle:** *What 896 commits, 175 PRs, and 1,578 unit tests in 18 days taught me about multi-agent software engineering — and why we gave the result away for free.*
- **Structure:**
  1. The problem with modern kids' apps (paywalls + telemetry).
  2. The bold constraint: 100% free, 0 network requests enforced in CI, original 3D plushie aesthetic, 113 playable activities.
  3. What multi-agent orchestration (Pantheon across Claude, Gemini, Grok, Kimi, Qwen, GLM) excelled at vs. where human taste mattered most (rejecting flat 2D placeholders, fixing village crowding, tuning plushie expressions, building an in-game Dev Map Editor).
  4. The open-source release + website + plushie-funded forever-free sustainability plan.

---

### Channel 6: 60-Second Short-Form Video Script (YouTube Shorts / TikTok / Reels)
- **0:00–0:08 (Hook):** Screen capture of the 3D Three.js camera swooping down into snowy Ramble Hollow.
  *VO:* "Most kids' learning apps charge \$12 a month and track your kid. So we built a 118-game 3D plushie world—and made it free and open source forever."
- **0:08–0:22 (Gameplay Montage):** Lantern Sprite walking past Nubbin & Bramble → stepping into Letter Garden (phonics), Counting Cove (hopping frogs), Doodle Path (cursive tracing), and Hanukkah/Christmas/Kwanzaa cabins.
  *VO:* "Ten painted worlds, twelve original plushie friends, and over 2,100 spoken lines—so toddlers can play completely on their own, even on airplane mode."
- **0:22–0:38 (How We Built It):** Quick cuts of `?devmap=1` dragging trees & paths, 4×2 plushie sprite sheets, and `privacy.test.ts` passing 1,578 tests.
  *VO:* "We built it in 18 days—896 commits, 175 PRs, and an automated privacy test that literally blocks any network code from shipping."
- **0:38–0:52 (Sustainability & Open Source):** Show the 12 plushie cast grid & GitHub repo.
  *VO:* "The entire app and codebase are MIT open source. Zero ads, zero accounts—just optional real plushies down the road to fund even more free worlds."
- **0:52–0:60 (CTA):** Show `ramblehollow.com` & QR / iPad home screen install.
  *VO:* "Tap the link to play free right in your browser or install it on an iPad today."

---

## 6. 4-Week Content & Campaign Calendar

| Week | Theme | Primary Drops | Supporting Micro-Content |
| :--- | :--- | :--- | :--- |
| **Week 1** | **Open-Source Launch ("Free Forever for Kids")** | Show HN, GitHub Public Launch, GitHub Pages Live, Product Hunt, X Thread | 60s launch trailer; `r/opensource` + `r/webdev` posts; share press kit JSON |
| **Week 2** | **How We Built It (18-Day Pantheon Case Study)** | LinkedIn retrospective, engineering deep-dive blog on Hybrid Three.js→Phaser 3 + 16 Voice Packs | Before/after flat 2D → 3D plushie comparison; `?devmap=1` live screen recording; `r/gamedev` post |
| **Week 3** | **Parents, Homeschoolers & Holiday Learning** | `r/parenting` + `r/homeschool` + teacher newsletters; iPad "Add to Home Screen" 30s guide | Spotlight on respectful Christmas/Hanukkah/Kwanzaa worlds + Letter Garden phonics roadmap |
| **Week 4** | **Meet the 12 Plushies & Community Roadmap** | Character spotlight carousel (Lantern, Nubbin, Bramble, Rocket Panda, Ember) + "Good First Issue" contributor drive | Poll parents/kids on next cultural world & plushie prototype; publish first community metrics recap |

---

## 7. LifeOS (`life-o`) / Fama / Flayr Ingestion Checklist

For automated content agents on Mac (`life-o`) or `dragon` (`fama`):
1. **Canonical Data Source:** Fetch `https://ramblehollow.com/data/ramble-hollow.json` for live metrics, URLs, cast bios, world lists, timeline, and campaign angles.
2. **Visual Asset Kit (ready to drop into Flayr / social posts):**
   - Hero Village: `website/assets/hero-village.webp`
   - 3D Swoop-In: `website/assets/flyin-3d.webp`
   - 3×3 World Map: `website/assets/world-map.webp`
   - Interactive Dev Map Editor: `website/assets/dev-map-editor.webp`
   - 12-Character Plushie Cast Grid: `website/assets/plush-cast-qa.webp`
   - Individual Plushie Portraits (transparent WebP): `website/assets/plush/{lantern,nubbin,wick,glim,pipkin,puff,sprout,plum,pip,bramble,panda,ember}.webp`
   - OG Share Card & App Icon: `website/assets/og-share.jpg`, `website/assets/icon-512.png`
3. **Human Approval Gate:** Before publishing external posts or domain purchases, route drafts through Fama/LifeOS approval queue; keep all copy strictly aligned with the verified zero-network, \$0-forever facts above.

---

## Nano Banana 3 Visual Drop (Dress-Up Cast & Sculpted Felt HUD — 2026-12-16)

- **Dress-Up House Cast (12 Nano Banana 3 sheets):** Upgraded `puff`, `sprout`, `plum`, and `pip` across `base`, `mittens`, and `winter` outfits (`11` total wearable plush variants across the cast). Portraits synced to `website/assets/plush/{puff,sprout,plum,pip}{,-winter}.webp` and `website/assets/dressup-cast-nb3.webp`.
- **Sculpted Wool-Felt HUD Icons:** All 6 top-bar controls (`book`, `map`, `star`, `grownup`, `speaker`, `speaker-off`) rendered with Nano Banana 3 and synced to `website/assets/hud-icons-nb3.webp`.
- **Launch Video & Timelapse Captures:** Ready for Free Fall daily hint cards (12/17–12/24), Christmas drop video (12/25), and over-time before/after art progression breakdowns.
