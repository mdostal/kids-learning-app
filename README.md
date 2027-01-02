<div align="center">

<img src="website/assets/icon-512.png" alt="Ramble Hollow Logo" width="120" />

# Ramble Hollow

### A cozy, 100% free, zero-tracking 3D-plushie learning world for kids ages 3–7

**Free Fall OSS · Drop #1 · 10 Worlds · 118 Learning Activities · 12 Named 3D Plushie Friends (9 Species) · 3,300+ Spoken Lines · Offline PWA**

[![Play Now](https://img.shields.io/badge/Play%20Free-ramblehollow.app-2F7D57?style=for-the-badge)](https://ramblehollow.app)
[![Website](https://img.shields.io/badge/Website-ramblehollow.com-F2C14E?style=for-the-badge&logoColor=13262F)](https://ramblehollow.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-1E6B7B?style=for-the-badge)](LICENSE)
[![No network APIs in src](https://img.shields.io/badge/Network%20APIs%20in%20src-0-B93E4A?style=for-the-badge)](tests/unit/privacy.test.ts)
[![Tests](https://img.shields.io/badge/Unit%20Tests-2%2C500%2B-3B82F6?style=for-the-badge)](tests/unit)

<br />

<img src="website/assets/hero-village.webp" alt="Ramble Hollow Snowy Village with 3D Plushie Characters" width="880" />

</div>

---

## Why Ramble Hollow Exists

> *"We aren't trying to make money on it at all — just releasing a free app to kids."*

Most kids' learning apps hide phonics behind subscriptions, lock basic games behind paywalls, or silently stream behavioral telemetry off a toddler's tablet.

**Ramble Hollow** (**Free Fall OSS · Drop #1**) is an open-source, MIT-licensed alternative built from scratch (first playable in 18 days): a warm, painted winter village populated by tactile 3D plushie creatures where children ages 3–7 walk around, step through cozy doors, and play **118 voice-guided learning activities** with **no reading required, no failure screens, no accounts, no ads, and zero app-initiated network requests**.

- **Play right now, in a browser (the game itself):** [ramblehollow.app](https://ramblehollow.app) *(also reachable via [ramblehollow.org](https://ramblehollow.org) & [ramblehollow.kids](https://ramblehollow.kids))*
- **Android (Google Play):** [Ramble Hollow: Learn and Play](https://play.google.com/store/apps/details?id=app.ramblehollow), on Google Play since 2026-12-25
- **iPad (App Store):** in review at Apple since 2026-12-23
- **Overview for grown-ups (what it is, the three ways to get it, the cast, how to install):** [ramblehollow.com](https://ramblehollow.com/)
- **Under the Hood & Dev Sandbox (`?devmap=1`):** [ramblehollow.com/engineering.html](https://ramblehollow.com/engineering.html) · `ramblehollow.dev`
- **Press Kit, School IT Checklist & Live JSON Feed:** [ramblehollow.com/press.html](https://ramblehollow.com/press.html) · [ramblehollow.com/data/ramble-hollow.json](https://ramblehollow.com/data/ramble-hollow.json)
- **Full Launch Campaign & Architecture Breakdown:** [docs/LAUNCH_CAMPAIGN.md](docs/LAUNCH_CAMPAIGN.md)

---

## Visual Tour

| Village Fly-In (opening film → Phaser 3) | Painted 3×3 World Map & Fast-Hop |
| :---: | :---: |
| <img src="website/assets/flyin-3d.webp" alt="The village plaza where the opening film lands" width="440" /> | <img src="website/assets/world-map.webp" alt="Painted 3x3 World Map" width="440" /> |

| Built-In Interactive Dev Map Editor (`?devmap=1`) | 12-Character Original 3D Plushie Cast |
| :---: | :---: |
| <img src="website/assets/dev-map-editor.webp" alt="Interactive Dev Map Editor" width="440" /> | <img src="website/assets/plush-cast-qa.webp" alt="3D Plushie Cast" width="440" /> |

---

## What's Inside: 10 Worlds & 118 Learning Activities

Every activity works **without reading** (full spoken voice narration + visual animated tutorials with a `?` replay button), scales from **Easy to Hard**, adapts gently per child, and rewards completion with a star and collectible sticker — never a harsh buzz or failure screen.

| World | Focus Area | Highlights |
| :--- | :--- | :--- |
| **Letter Garden** | Phonics, Reading & Spelling | Find the Letter, Letter Pairs, Letter Sounds, ABC Train, Spin Blocks (Easy), Alphabet Wheel (Hard), Word Families, Dolch Sight Words, Compound Words, Sentence Builder, Spelling Bee |
| **Counting Cove** | Math & Number Sense | Count & Tap, Match the Amount, Ten-Frame Boats, Quick Look, Hop In (Addition), Fly Away (Subtraction), Make 5 / Make 10, Shape Hunt & Sort, Play Coins, Shopkeeper & Measuring |
| **Doodle Path** | Print & Cursive Handwriting | Warm-Up Lines, Trace Shapes, Print Capitals (3 stroke families), Trace Numbers 0–9, Print Lowercase (4 families), Letter Partners, School Cursive & Joins (custom stroke engine), Write Words, My Name, Make a Card |
| **Cloud Meadow & Music Pond** | Calm Play, Puzzles & Music | Finger-Trace Mazes, Memory Match, Jigsaw Puzzles (4/9/16 pcs), Rainbow Xylophone, Sound Match, Rhythm Drums, Breathing Buddy |
| **The Painting Orchard** (outdoors, west of the village) | Drawing & Painting | 20-Page Coloring Book, Free Draw (crayon/marker/glitter/stamps), Dot-to-Dot; the last drawing hangs on the easel. In the first (flat) look these three are in Cloud Meadow |
| **Word Beach** (outdoors, east of the village) | Hearing & Building Words | First Sound, Rhyme Time, Picture & Word, Blend It, Missing Letter, Syllable Clap, each by its own beach hut or chair. In the first (flat) look these six are in the Letter Garden |
| **Number Pier** (outdoors, by the bay past Word Beach) | Number Order & Counting On | Number Line Jumps, Small to Big, Missing Numbers, Hungry Fish, Skip Counting, each by its own post, toy or stone. In the first (flat) look these five are in Counting Cove |
| **Maker Barn** | Creative Building & Logic | Build a House, My Room (saved per child and visible through the village window!), Pattern Quilt (mirror symmetry), Seasonal Tree |
| **Christmas Village** | Winter Holiday Learning | Trim the Tree, Count Ornaments, Wrap & Match Presents, Snowy Maze, Gingerbread House, Snow Friend, Ornament & Wreath Finds, Coloring |
| **Hanukkah Cove** | Winter Holiday Learning | Light the Menorah (1–8 + shamash), Spin the Dreidel (nun, gimel, hei, shin), Make Latkes, Hanukkah Window, Gelt & Dreidel Hunts, Coloring |
| **Kwanzaa Meadow** | Winter Holiday Learning | Seven Principles Kinara (3 red, 1 black, 3 green), Harvest Basket (mazao) & Corn (muhindi) Counting, Mkeka Patterns, Kwanzaa Table, Coloring |
| **Whisper Woods** | Nature Exploration | Leaf Sort, Firefly Numbers, Letter Leaves, Shape Walk, Sound Hunt, Four Seasons, Multi-Zone Scavenger Hunt |
| **Shell Shore** | Coastal Exploration | Shell Sort, Color Hunt, Tide Pool Count, Rhyme Basket, Treasure Map (left/right listening & digging) |

Cultural and holiday facts are researched and documented in [docs/sources.md](docs/sources.md).

---

## Meet the 12 Named Plushie Friends (Across 9 Creature Species)

Every resident has both a **Personal Name** and a **Creature Species** (defined in [`src/core/lantern/cast.ts`](src/core/lantern/cast.ts)) so whole neighborhoods of Lantern Sprites, Cloud Puffs, and Leaf Sprouts can inhabit the world while these 12 are the friends your child meets first — rendered as transparent 4×2 3D sprite sheets plus full-body wearable outfits (`nubbin-mittens`, `nubbin-winter`, `bramble-boots`):

- **Lantern Sprites (4):** **Luma** (Village Guide · teal scarf), **Wick** (cranberry scarf), **Glim** (pine-green scarf), **Pipkin** (plum scarf)
- **Hollow Spirits (4):** **Mallow** (*Cloud Puff*), **Fern** (*Leaf Sprout*), **Plum** (*Pom-Pom Sprite*), **Pip** (*Coral Critter*)
- **Meadow & Woodland Friends (4):** **Nubbin** (*Lop-Eared Bunny* · First Friend wearing Luma's gifted teal scarf + Winter & Mittens variants), **Bramble** (*Red Fox* + Rain Boots variant), **Rocket** (*Panda Cub* · stitched toy rocket backpack), **Ember** (*Hearth Dragon*)

---

## Kids-Safety & Privacy Architecture (Enforced in CI)

Our privacy guarantee isn't just marketing copy — it is **unit-tested on every single commit** by [`tests/unit/privacy.test.ts`](tests/unit/privacy.test.ts):

- **Zero network calls in `src/`:** The source test fails if `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `window.open(`, `_blank`, `location.href =`, or any external `http(s)://` URL ever enters `src/`.
- **100% On-Device Storage:** Up to 4 child profiles per tablet, each with an animal badge, progress, stars, sticker book, drawings, and adaptive difficulty stored strictly in `localStorage`. No account and no sync: in the tablet apps the progress is also mirrored to the app's own settings store so the family's own device backup can carry it, and a grown-up can save the progress as a file and bring it back on another device (docs/decisions.md, 2026-12-23).
- **Grown-Up Gate:** Parent settings, per-child progress reports, and print/export controls sit behind a hold-and-solve adult gate.
- **100% Offline PWA:** **2,581 pre-generated synthetic narration clips** are packed at build time into voice packs. The first voice run (1,843 clips) is in the install's **precache voice packs** (16 per voice), so the entire game installs cleanly onto an iPad or Android tablet and plays on airplane mode; the 738 clips made since arrive in 16 more packs from the same site right after the install, and until then the tablet's own voice speaks those lines.

---

## Architecture & Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **2D World & 118 Activities** | [Phaser 3](https://phaser.io/) + TypeScript | 60 fps tablet-first gameplay, painted 3×3 diorama, touch physics, plushie animation |
| **Village Fly-In** | A film rendered ahead of time in [Blender](https://www.blender.org/) (`tools/arrival/`) | A short opening film that swoops into the painted village and ends on the exact frame the game starts on; `lite` devices zoom four painted layers instead (`?quality=rich\|lite\|auto`). A real-time 3D fly-in is planned, not built |
| **Build & Offline PWA** | [Vite 8](https://vite.dev/) + `vite-plugin-pwa` | Sub-second builds, Workbox service worker, 16-bundle voice precaching |
| **Native Tablet Packaging** | [Capacitor 8](https://capacitorjs.com/) | iOS (iPad) & Android tablet builds ([docs/ios.md](docs/ios.md), [docs/android.md](docs/android.md)) |
| **Testing & Visual QA** | Vitest + Playwright + SimMan | **229 test files / 2,500+ unit tests** + Canvas/WebGL E2E + automated visual inspection |
| **Level Authoring** | Built-in Dev Map Editor (`?devmap=1`) | Drag/drop village props, trace paths, drop pins, annotate screenshots & export clean JSON |

---

## Quick Start

```bash
# 1. Clone the repo
git clone https://github.com/mdostal/kids-learning-app.git
cd kids-learning-app

# 2. Install dependencies (Node.js 20+)
npm install

# 3. Run the local dev server (landscape tablet 1180x820 recommended)
npm run dev

# 4. Run the full verification suite
npm run typecheck
npm run lint
npm test
npm run build
```

### Try Developer Mode
Append `?devmap=1` to any local or preview URL to unlock the **Interactive Dev Map Editor** (`🛠 Dev Mode`), allowing you to drag buildings, signs, plushie friends, and 3D pines, trace walkable paths, draw feedback directly on the map, and export JSON coordinates or annotated PNGs.

---

## How We Built It (1,700+ Commits, 330+ Merged PRs)

As of `2026-12-26` the repo holds **1,700+ commits**, **330+ merged pull requests**, and **2,500+ unit tests** in 229 files. The first playable build, below, came together from `2026-11-28` to `2026-12-15` using **Pantheon**, a multi-agent engineering workflow pairing human product/creative direction with specialized coding, art-pipeline, and review agents across **Claude, Gemini, Grok, Kimi, Qwen, and GLM**:

- **61,836 lines of TypeScript** (`src/`, 307 files) by 2026-12-15
- **32,727 lines of automated tests** (`tests/`, 223 files) by 2026-12-15
- **896 commits** across **175 merged pull requests** in those first 18 days
- **100% open source under MIT**

Read the complete behind-the-scenes breakdown, architecture decisions, and launch playbook in **[docs/LAUNCH_CAMPAIGN.md](docs/LAUNCH_CAMPAIGN.md)** or browse the interactive timeline at **[mdostal.github.io/kids-learning-app](https://mdostal.github.io/kids-learning-app/)**.

*(The original Nov 28 founder specification and build log is archived in [docs/SPEC.md](docs/SPEC.md).)*

---

Read [how the art and voices were made, the licence we give, and the provider terms checked](website/licenses.html#how-made). The guide narration is synthetic; the founder separately recorded the phonics sounds. Our [privacy test](tests/unit/privacy.test.ts) checks `src/` for network APIs and external URLs. Web installation, asset loading and updates still download files; this check is not a COPPA certification.

## Contributing & License

We welcome contributors — educators, parents, artists, voice actors, translators, and engineers! Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) to get started.

Released under the **[MIT License](LICENSE)** — free to play, fork, translate, self-host, and share with classrooms and families everywhere.
