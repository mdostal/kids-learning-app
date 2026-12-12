# Kids learning app (working name)

A tablet app for little kids (about 3 to 7). You walk around a world, step through doors into other worlds, and play short learning activities in each one. The name, the characters and the world are ours and get chosen later. This README is the spec. Keep it current as the work goes.

Founder brief, 2026-11-28 (his words): "you can move around a world and enter other worlds and things and activities. We will start with fun learning activities for christmas, hanukkah and kwanzaa and stuff so that you can learn about each of them separately and enjoy them and the different areas. Then we will add solid learning, spelling activities where we give you the object with the letters in easy mode, and you match the letters by spinning blocks to find the right letter and spelling it, then you do the addition and subtraction with some animated counting and then once you get the check and earn points you are solid. The hard version doesn't show the letters so you have to spell yourself ... a few other cool games, mazes, and other things for little kids to do as well as color and we'll make it a solid tablet app for kids."

## Originality rule

The reference is the *feel* of hub-world learning apps: walk around, go through portals, every place has things to do. Everything we ship is our own: characters, art, music, names, worlds and levels. No characters, number-block designs, songs, names or look copied from any existing show or app.

## Platform and stack (recommendation, change only with a reason in docs/decisions.md)

- TypeScript, Vite, Phaser 3 for the worlds and games. Plain DOM/CSS only for parent screens.
- Installable PWA first (works offline), then wrapped with Capacitor for iPad and Android tablets. Done (PANT-1551): Android builds on dragon (docs/android.md), the iPad path is in docs/ios.md, the store checklist in docs/store.md.
- Landscape, touch first, big targets (at least 64 px), no reading needed to play: every instruction is spoken and shown as a picture.
- Runs and is tested on dragon (under /pantheon) through Pantheon. Never build or test on the founder's Mac.

## Free, no money (founder 2026-11-28)

"we aren't trying to make money on it at all, just releasing a free app to kids". Free to download, no purchases, no subscriptions, no ads, no upsells, no sign-up.

## Kids-safety rules (non-negotiable)

- No accounts for kids, no ads, no in-app purchases in kid screens, no chat, no outside links in kid screens.
- No analytics or data collection about the child. Progress is stored on the device only. (COPPA and app-store kids-category rules.)
- Parent area behind a simple grown-up gate (for example "hold for 3 seconds" plus a sum).
- Sound starts only after a tap; a mute button is always on screen.

## Structure

- **Hub world:** a small walkable place. Tap to walk there, or drag. Doors and portals lead to the other worlds. A friendly guide character speaks.
- **Worlds:** each has 3 to 6 activity spots. Finishing one gives a star and opens a little surprise in the world (decorations appear, a character dances).
- **Points and progress:** stars per activity, a sticker book, no failure screens. Wrong answers get a gentle hint and retry.
- **Modes:** Easy and Hard per activity (see below), chosen in the parent area or by the child at the door.
- **Hub lanes and map (v2):** the hub is two screens: Winter Lane (the three holiday doors; snow and lights Dec 1 to Jan 6) and Learning Lane (the Letter Garden and the places still to come). A map button opens a picture map, with no words (each place shows its own picture; Counting Cove's is a numeral), that walks or jumps Nubbin to any place.
- **Children (v2):** up to 4 children per tablet, each with an animal badge and their own stars, levels and settings (age band, print or cursive, Easy/Hard, hand, fewer animations). With more than one child, a wordless badge picker asks who is playing at launch. Levels adapt per activity, and grown-ups see a per-child Progress page behind the gate. All of it stays on the device.

## Phase 1: Winter holidays pack (first release)

Three separate worlds, each about its own holiday, accurate and respectful, so a child learns what each one is and enjoys it. Facts checked against reliable sources (docs/sources.md); nothing mixed together or stereotyped.

- **Christmas world:** decorate a tree, count ornaments, wrap and match presents, a snowy maze, a coloring page. Built in PANT-1545 (see docs/dev.md, facts in docs/sources.md).
- **Hanukkah world:** light the menorah one candle per night (counting 1 to 8 plus the shamash), spin the dreidel (the letters nun, gimel, hei, shin and what they mean in the game), make latkes, a coloring page. *Built (PANT-1546): four activities, each with Easy and Hard; facts and sources in docs/sources.md.*
- **Kwanzaa world:** the seven principles as seven candles on the kinara (three red, one black, three green), the harvest basket (mazao) and ear of corn (muhindi) counting, a pattern-making game, a coloring page. Built in PANT-1547 (see docs/dev.md, facts in docs/sources.md).
- **Holiday finds (PANT-1658):** each world has a second zone (Gingerbread Lane, Window Street, Harvest Yard) with walk-and-collect finds: Nubbin walks to what the child taps and collects it. Christmas: ornament hunt, wreath walk. Hanukkah: gelt hunt, dreidel letter hunt. Kwanzaa: harvest walk, corn for each child. The field changes every day (see docs/plan/activities.md, CO-01 to CO-06). Each kind of thing collected goes on the "My finds" shelf, the sticker book's second page.
- **Holiday decorating (PANT-1659):** one decorate engine (a tray, free placement, grow, shrink and turn, undo, a camera that saves to My pictures on the device, and done for the star once 5 pieces are placed) runs six activities: trim the tree and the gingerbread house (Gingerbread Lane), the snow friend and the sticker scene (the new Snow Yard, the Christmas world's third zone), the Hanukkah window (Window Street) and the Kwanzaa table (Harvest Yard). See docs/plan/activities.md, BD-01 to BD-05 and BD-08; facts in docs/sources.md. *Updated 2026-12-02.*
- *Finds everywhere built (PANT-1663): the Whisper Woods door (Leafy Trail: leaf sort; Firefly Glen: firefly numbers) and the Shell Shore door (Sandy Bay: shell sort and color hunt; Tide Rocks: tide pool count) open. Three new things lie about the hub each day (daily finds, the magnifier sticker), and a shy critter peeks out in every zone (the critter parade sticker). The sticker book's "My finds" side turns pages. See docs/plan/activities.md, CO-07, CO-08, CO-10 to CO-13 and CO-18; facts in docs/sources.md.*
- *Learning walks built (PANT-1669): Leafy Trail gets letter leaves (catch letters to spell the sign's word), the shape walk, the sound hunt and four seasons; Firefly Glen gets the scavenger hunt (a picture list across the trail, glen, bay and rocks); Sandy Bay gets the rhyme basket; Tide Rocks gets the treasure map (read the map, or listen for left and right, and dig). Each has a sticker. See docs/plan/activities.md, CO-09, CO-14 to CO-17, CO-19 and CO-20; facts in docs/sources.md.*
- A **"winter around the world"** door can come later for other celebrations.

Hanukkah 2026 runs Dec 4 to 12 and Kwanzaa Dec 26 to Jan 1. Target: a playable PWA of the hub plus the three worlds by Dec 10, polished by Dec 20.

## Phase 2: Solid learning

- **Spelling, Easy:** show an object (picture plus spoken word, e.g. "cat"). Under it, one spinning block per letter. The child spins each block to find the right letter. Right letters lock in with a sound; a full word gives the check and points.
- **Spelling, Hard:** same object, no letters shown on the blocks to copy from. The child picks letters from a full alphabet wheel to spell it.
- *Spelling built (PANT-1548): the Letter Garden door in the hub (it replaced the stub world) has six activities: find the letter, spin blocks (Easy), the letter wheel (Hard), picture and word, missing letter, and holiday words. Word lists and levels are JSON in `content/words/` and `content/letters/`; see docs/dev.md.*
- *Letter sounds and phonics built (PANT-1662): the Letter Garden now has three zones. The Sprout Patch has find the letter, letter pairs (plant the seed in the pot with its partner letter), letter sounds (the bee buzzes a sound; tap its letter) and the ABC train (put the missing letters on in order); Block Bridge has the three spelling block games; Picture Pond has picture and word, missing letter, first sound (hop to the stone with the picture's first letter), rhyme time, syllable clap (tap the drum once per beat) and blend it (the robot says a word sound by sound; tap its picture). Letter sounds use the device voice until the recorded voice (founder question 2) arrives, so letter sounds, first sound and blend it stay at their first level until then.*
- *Word families, sight words and bigger spelling built (PANT-1666): the Letter Garden's fourth zone, the Word Tree, has word families (turn one block to make the next word in the family; each word grows a fruit), sight word pop and sight word memory (the Dolch pre-primer and primer words) and word puzzles (join two words into one, like sun + flower). Block Bridge gets bigger words (spin blocks with 4 and 5 letters). See docs/plan/activities.md, SP-11 to SP-13, SP-17 and SP-19.*
- **Adding and taking away:** animated counting. Objects hop in (add) or fly away (subtract) while the guide counts out loud. The child answers by tapping a number or dragging the right number of objects. Easy is to 5 with pictures; Hard is to 20 and number-only answers.
- *Adding and taking away built (PANT-1549): the Counting Cove door on Learning Lane opens. Tide Pools has count and tap, match the amount, ten-frame boats and more or less; the Hop Dock has hop in (frogs hop onto a log) and fly away (birds fly off a wire) on one hop-counting engine. Levels are JSON in `content/numbers/levels.json`; see docs/dev.md.*
- *Number sense built (PANT-1667): quick look joins Tide Pools and make five, make ten joins the Hop Dock; a third zone, the Number Pier, has number line jumps, missing numbers, the hungry fish (bigger number), small to big and skip counting. Levels are in `content/numbers/levels.json`; see docs/dev.md.*
- *Shape Shop built (PANT-1668, 2026-12-03): a fourth Counting Cove zone, the Shape Shop, has find the shape, shape sorting, what comes next, play coins, shopkeeper and measuring; heavier or lighter joins the Hop Dock. Coin values and the currency word are in `content/numbers/coins.json` (generic cents until founder question 3); see docs/dev.md.*
- Word and number lists grow by level; data-driven (JSON), not hard-coded.
- *Doodle Path built (PANT-1661): the writing door on Learning Lane opens onto Big Letters, with warm-up lines (pull the ladybug home along a path), trace shapes (a circle becomes a sun, a cross a twinkle, a square a present, a triangle a sailboat), print capitals in three sets (straight lines L T I E F H stamp onto a banner, slants A K M N V W X Y Z, curves B C D G J O P Q R S U with C and O counterclockwise) and trace numbers 0 to 9 (fish swim into a bowl while Nubbin counts). Free writing at the top level never plays a wrong sound: the model fades in under the child's letter and shows the way once. Levels are JSON in `content/writing/levels.json`; see docs/dev.md.*
- *Little Letters and Paper Porch built (PANT-1664): past Big Letters, Doodle Path's Little Letters zone has print lowercase in four sets (c a d g o q, the down letters l i t j u y k f, the humps h n m r b p, and e s v w x z) and letter partners (trace the capital, then write its small partner beside it; each pair fills a heart). Paper Porch has write it yourself: Nubbin names a letter, the child writes it with no gray line, and a gentle point-cloud check shines or shows the model once, never a wrong sound; after three tries the model writes itself and the letter counts.*
- *Loop Lane built (PANT-1665): between Little Letters and Paper Porch, Doodle Path's Loop Lane teaches a plain modern school cursive drawn from our own stroke data (`content/letters/cursive.json`, no font): a cursive warm-up of swings, arches and loops, small cursive letters in two sets, cursive capitals, and joins, where each joined word grows a caterpillar. Letter partners and write it yourself follow the child's print or cursive setting.*
- *Writing words built (PANT-1672): Paper Porch gains write words (hear a word, see its picture, write it on the lines; the picture comes to life), my name (find the name's first letter, trace the name letter by letter, see it on a door sign) and make a card (pick a front, including Christmas, Hanukkah and Kwanzaa ones, and a word: love, joy, hi or the child's name; write it, add stickers and keep it in My pictures). The child's name stays on the device: the device's own voice says it and nothing stores it again or sends it. Printing or saving a card as an image is in the grown-up area, behind the gate. The Word Tree gains the sentence builder (put word tiles in order to make a sentence about a picture, which is read and acted out) and the spelling bee (hear a word and a sentence, tap its letters on a letter board). See docs/plan/activities.md, SP-14, SP-18 and WR-18 to WR-20.*

## Phase 3: More play

- Mazes (finger-trace), coloring (tap-fill and free draw, save to the device), matching and memory, shape sorting, simple patterns.
- *Cloud Meadow built (PANT-1550): the calm door on Learning Lane opens onto Crayon Hill, with tap to color (a 20-page picture book), free draw (crayon, marker, glitter, eraser, stamps, undo, a clear that asks first), finger-trace mazes, dot to dot (ones, twos, letters) and memory match. Finished pages and drawings go to My pictures on this device only. Levels are JSON in `content/calm/levels.json`; see docs/dev.md.*
- *Maker Barn, the jigsaw and Nubbin's corner built (PANT-1670, story K16): the Maker Barn door on Learning Lane opens onto the Workbench, with build a house (blocks from a picture card, then windows, a door, a chimney and a garden; L3 adds where-does-it-go words), my room (furnish a room with a bed, rug, shelves, lamp and pets; saved for each child and seen through Nubbin's window in the hub) and the pattern quilt (colors that each carry a mark; copy a row, then a 6 x 6 quilt with a mirror line). Cloud Meadow gets the jigsaw (4, 9 or 16 pieces that snap in when close, from the worlds' pictures and My pictures). Past the last door of Learning Lane, Nubbin's corner has the house with the window and the seasonal tree: it follows the device date (a grown-up can pick the season), and decorating it earns that season's badge. In December Winter Lane's trees stay the Christmas world's. See docs/plan/activities.md, BD-06, BD-07, BD-09, BD-10 and CA-10; facts in docs/sources.md.*
- *Music Pond built (PANT-1671): an arrow sign in Cloud Meadow leads to Music Pond, with the rainbow xylophone (free play, then copy a short tune), sound match (hear a sound, tap its picture; then sound memory), rhythm drums (tap along with the frog, copy even beats, then long and short beats) and the breathing buddy (a balloon grows for "breathe in" and shrinks for "and out"; 3, 5 or 10 breaths). The cloud button on the hub opens the breathing buddy straight away. Every sound is made in code (`src/core/tune.ts`), no samples; nothing flashes. Levels are JSON in `content/calm/levels.json`; see docs/dev.md.*

## Content and voice

- Every spoken line is in a lines file (`content/lines/*.json`) so it can be re-voiced, and all speech goes through one helper (`LinePlayer`). Every line is spoken by a recorded voice, Leda (founder, 2026-12-05), from clips in the install (`public/audio/voice/leda`, made by `tools/voice/pack.py`; `src/core/voicePack.ts`). A clip is tied to its exact words, so a new or changed line is spoken by the device until the voice is run again. A line's own `audio` (a person's recording) wins over the voice; `?voice=device` switches a device to its own speech. See docs/dev.md.
- Art style: bright, simple, rounded, readable on a tablet. Original characters only.
- **One default look (founder 2026-11-28):** shipped as Nubbin, a teal seed-buddy guide, and one bright rounded world style; see `docs/art/README.md`. Founder: "the kids app should have a default look to just get started, no reason to over complicate a toddler's experience". Ship one fixed guide character and world look; no choosing or customizing at first launch. A customizable character is a later, optional extra (parent or kid tools), not a first goal.

## Branches and releases (founder 2026-12-05)

- `dev` is where work lands. Every feature pull request targets `dev` (it is the GitHub default branch) and is merged once its checks pass: typecheck, lint, unit tests, the browser tests (Canvas, then WebGL), and a review.
- `main` is production (Vercel deploys it). It only moves by a release pull request from `dev` to `main` when a major epic is done, after the full checks pass on `dev`.
- Vercel builds a preview of `dev` on every merge, so the next release can be tried before it ships.

## Done means

- Plays offline on an iPad-size screen in landscape, at 60 fps on a mid tablet.
- Every activity works without reading, has Easy and Hard where listed, and has a test for its rules (right answer, wrong answer, hint, points).
- Parent area: mode, sound, reset progress.
- A short screen recording of each world goes on the review page before anything is released.
