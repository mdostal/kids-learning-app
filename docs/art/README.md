# The default look

Founder, 2026-11-28: "the kids app should have a default look to just get started, no reason to over complicate a toddler's experience."

So the app has **one** look: one guide character and one world style, used in every scene. Nothing to pick or customize at first launch. A customizable character may come later as an optional extra; it is not part of the default.

Everything here is original, drawn for this app. Nothing is traced or adapted from any show, book or app.

![Style sheet](style-sheet.png)

## These files are the art

The game loads the SVG files in this folder directly (`src/scenes/textures.ts`), so this folder and the game can't drift apart. To change the look, edit a file here. A unit test (`tests/unit/art.test.ts`) checks that:

- every SVG here is loaded by the app, and the app draws no second look in code;
- every color in every SVG comes from `palette.json`;
- there is exactly one guide.

Re-render the style sheet after a change: `node scripts/art-sheet.mjs docs/art docs/art/style-sheet.png`.

## The guide: Nubbin

Nubbin is a round, teal seed-buddy with a two-leaf sprout on top, big friendly eyes, rosy cheeks, stubby arms and two little feet. Nubbin walks where the child taps, talks through every instruction, and bounces when tapped.

| File | Use |
| --- | --- |
| `guide.svg` | Nubbin, resting (140 x 170). |
| `guide-talk.svg` | Nubbin talking: open mouth, arms up. The game flips between the two while a line plays. |
| `bubble.svg` | Speech bubble over Nubbin while a line plays. Colored dots, never words. |

Nubbin's voice is in `content/lines/guide.json` (placeholder text to speech for now).

## World style

Bright, simple, rounded, readable on a tablet at arm's length.

- **Shapes:** soft and round. No sharp corners, no thin details; anything tappable is at least 64 px.
- **Outlines:** one dark ink color (`ink`, #2b3a55), about 5 to 6 px at 1x on characters and props. Clouds and the sun have no outline.
- **Fills:** flat colors from `palette.json`, one small highlight dot at most. No gradients, no texture, no text in the art.
- **Scene layout:** flat sky, a sun, two soft clouds, a darker back hill and a big rounded front ground where Nubbin walks. Props stand on the ground; flowers near the bottom sit in front of Nubbin.
- **Worlds by color:** each world gets its own sky and ground from the palette and a colored glow behind its door in the hub, so a child can tell doors apart without reading.

| File | Use |
| --- | --- |
| `door.svg` | A world door: wooden arch around a swirly portal. |
| `home-door.svg` | The way back to the hub: a little house. |
| `star.svg` | An activity spot: a plump smiling star. |
| `heart.svg` | The HUD heart counter and Cozy Shop prices (PANT-2640): a plump smiling heart, the star's partner (128 x 124). |
| `tree.svg`, `bush.svg`, `flower.svg` | Props placed per scene (`src/core/worlds.ts`). |
| `cloud.svg` | Sky decoration. |
| `speaker.svg`, `speaker-off.svg` | The always-on-screen mute button. |
| `book.svg` | The sticker book button (top left) and the book's corner. |
| `sticker.svg` | The puffy white backing of an earned sticker; the sticker's own art sits on top. |
| `sticker-slot.svg` | A sticker still to find: a dashed spot with a faint star. |
| `close.svg` | The close button on the sticker book. |
| `grownup.svg` | The small grown-ups padlock beside the mute button. It only opens the gate. |
| `fir-tree.svg` | Christmas world: an evergreen fir (prop, maze walls, and the tree to decorate). Loaded large and scaled down. |
| `ornament.svg` | Christmas world: a red ornament (prop and sticker). Ornaments in the activities are drawn in code in the round's color, same style. |
| `present.svg` | Christmas world: a wrapped present (prop, maze goal, sticker). |
| `snowman.svg` | Christmas world: a smiling snowman with a blue scarf (prop, sticker). |
| `sled.svg` | Christmas world: the sled the child moves through the snowy maze (sticker). |
| `kinara.svg` | Kwanzaa world: a wooden kinara with seven lit candles, three red, black in the middle, three green (prop, sticker). The kinara in the activity is drawn in code so candles can light one by one. |
| `corn.svg` | Kwanzaa world: an ear of corn, muhindi (prop, and the corn on the harvest mat). |
| `basket.svg` | Kwanzaa world: a harvest basket of crops, mazao (prop, sticker). |
| `unity-cup.svg` | Kwanzaa world: the unity cup, kikombe cha umoja (sticker). |
| `mkeka.svg` | Kwanzaa world: the woven mkeka mat in red, black and green (prop, sticker). |
| `palette.json` | Every color in the look. Scenes use it through `src/core/palette.ts`. |
| `style-sheet.png` | All of the above on one page, for review. |

## Hanukkah world

Night colors (`night`, `nightHigh`, `star`) for the sky, `gold` for the menorah and gelt, `flame` and `flameCore` for candle light, `potato`, `latke`, `latkeDark` and `applesauce` for the kitchen. Facts behind each picture, with links: `docs/sources.md`. Nothing here is a religious text or a symbol from another holiday.

| File | Use |
| --- | --- |
| `menorah.svg` | The menorah in the candle activity: 8 cups in a row and the shamash cup raised in the middle. |
| `menorah-silver.svg` | The same menorah in silver: the second choice in the Hanukkah window (BD-03). Its own picture, not a tint, so it looks silver on every device. |
| `candle.svg` | One of the 8 candles. |
| `shamash.svg` | The shamash, the helper candle: white with gold stripes, so it stands out. |
| `flame.svg` | A candle flame (no outline, like the sun). |
| `menorah-lit.svg` | A small, fully lit menorah: sticker and world decoration. |
| `dreidel.svg` | The dreidel, with a blank front face for the letter. |
| `letter-nun.svg`, `letter-gimel.svg`, `letter-hei.svg`, `letter-shin.svg` | The four Hebrew letters on a dreidel, drawn as thick strokes (no font). These are the only letters in the art, because the activity teaches them. |
| `gelt.svg` | A chocolate coin (gelt) for the dreidel game and decorations. |
| `hand.svg` | Nubbin's open hand: the dreidel answer pictures show how many coins it gets. |
| `bowl.svg` | The latke mixing bowl, and the pot in the dreidel game. |
| `arrow.svg` | "Put one in": an arrow from a coin to the pot. |
| `potato.svg`, `shreds.svg`, `spoon.svg`, `pan.svg` | The latke kitchen: potato to grate, grated potato, spoon to scoop, the (pretend) pan. |
| `latke-pale.svg`, `latke.svg` | A latke before and after it turns golden. |
| `latke-plate.svg` | A plate of hot latkes with applesauce and rising steam: sticker and world decoration. Steam added in PANT-1836 (the tester read "round treats"). |
| `applesauce.svg`, `sour-cream.svg` | The two toppings to choose from. |
| `crayon.svg` | The coloring page sticker. The crayons in the activity are drawn in palette colors. |

## Letter Garden (spelling)

Word pictures for the spelling words in `content/words/` (each word's `picture` is one of these texture keys). Every picture is a single plain object a small child can name, drawn from scratch in the palette. Holiday words reuse the holiday worlds' art (`fir-tree`, `present`, `star`, `candle`, `gelt`, `corn`, `unity-cup`). Letters on screen are not art files: they are drawn from the stroke data in `content/letters/print.json` (`src/scenes/activities/letters/draw.ts`).

| File | Use |
| --- | --- |
| `word-cat.svg` | "cat": an orange tabby cat sitting, facing front, with whiskers and a curly tail. |
| `word-dog.svg` | "dog": a brown puppy sitting, with floppy ears and its tongue out. |
| `word-sun.svg` | "sun": a round yellow sun with eight rays and a happy face. |
| `word-hat.svg` | "hat": a red knitted winter hat with a cream pom-pom (also the Christmas word "hat"). |
| `word-pig.svg` | "pig": a pink pig from the side, with a round snout and a curly tail. |
| `word-bus.svg` | "bus": a yellow school bus from the side. |
| `word-bed.svg` | "bed": a wooden bed with a pillow and a blue blanket. |
| `word-fox.svg` | "fox": an orange fox sitting, with a bushy white-tipped tail. |
| `word-hen.svg` | "hen": a brown hen with a red comb. |
| `word-box.svg` | "box": a cardboard box with its flaps open. |
| `word-bug.svg` | "bug": a red ladybug seen from above. |
| `word-cup.svg` | "cup": a blue mug of cocoa. |
| `word-map.svg` | "map": a folded treasure map with a dashed trail. |
| `word-net.svg` | "net": a butterfly net. |
| `word-pot.svg` | "pot": a red cooking pot with a lid. |
| `word-web.svg` | "web": a round spider web with a tiny smiling spider. |
| `word-jam.svg` | "jam": a jar of red jam with a strawberry label. |
| `word-log.svg` | "log": a wooden log with tree rings on the cut end. |
| `word-van.svg` | "van": a blue van from the side. |
| `word-mop.svg` | "mop": a leaning mop with a floppy head. |
| `word-pan.svg` | "pan": a frying pan with a fried egg (not the Hanukkah `pan.svg`). |
| `word-pen.svg` | "pen": a blue pen with a cap and clip. |
| `word-pin.svg` | "pin": a red push pin. |
| `word-bag.svg` | "bag": an orange tote bag with a heart. |
| `word-bog.svg` | "bog": a muddy puddle with reeds and cattails. |
| `word-fish.svg` | "fish": a round orange fish. |
| `word-duck.svg` | "duck": a yellow duck on a little wave. |
| `word-drum.svg` | "drum": a red drum with two drumsticks. |
| `word-ship.svg` | "ship": a wooden sailing ship on a wave. |
| `word-cake.svg` | "cake": a birthday cake with three candles. |
| `word-tap.svg` | "tap": a silver water tap on a wall with a blue handle and a blue drop falling from the spout. |
| `word-nap.svg` | "nap": a teddy bear asleep on a white pillow under a lilac blanket, with two blue "z" shapes (drawn, not lettered). |
| `word-tin.svg` | "tin": a shiny silver tin can with ribbed sides and an open top. |
| `word-ant.svg` | "ant": a red ant from the side with three round body parts, six legs and two feelers. |
| `word-sit.svg` | "sit": a lilac plush bunny sitting on a wooden stool, feet dangling. |
| `word-tip.svg` | "tip": a close-up of a yellow pencil's sharp tip with a short blue line drawn from it. |
| `word-pit.svg` | "pit": a hole dug in the grass with a dirt pile beside it and a shovel stuck in the pile. |
| `word-sip.svg` | "sip": a coral paper cup with a lid and a bendy red straw, a blue drop popping from the straw. |
| `word-pat.svg` | "pat": a hand in a blue sleeve patting a happy brown puppy on the head. |
| `frog.svg` | A friendly green frog: word picture "frog" and the picture-word sticker. |
| `letter-flower.svg` | Sticker (find the letter): a pink flower with a capital A in its center. |
| `letter-block.svg` | Sticker (spin the blocks): a wooden toy block with a lowercase a. |
| `letter-wheel.svg` | Sticker (letter wheel): a letter wheel with a ring of colored dots. |
| `bubble-letter.svg` | Sticker (missing letter): a soap bubble with a lowercase b inside. |
| `holiday-block.svg` | Sticker (holiday words): a toy block with a gift bow and a star. |
| `word-caterpillar.svg` | "caterpillar" (syllable clap, four beats): a green caterpillar of round segments on a leaf. |
| `word-watermelon.svg` | "watermelon" (syllable clap, four beats): a half-moon slice with a green rind and seeds. |
| `seed-pot.svg` | Sticker (letter pairs): a clay pot with a sprout and a capital B. |
| `bee.svg` | Sticker (letter sounds), and the bee you tap to hear the sound again. |
| `lily-pad.svg` | Sticker (first sound), and the pad the picture sits on in Picture Pond. |
| `train.svg` | Sticker (ABC train): a toy engine with a chimney and a puff of smoke. |
| `drum-sticks.svg` | Sticker (syllable clap): two crossed drumsticks with music notes. Rhyme time's sticker reuses `word-drum.svg`. |
| `robot.svg` | Sticker (blend it), and the robot that says a word's sounds slowly. |

## Zones and holiday finds (walk-and-collect)

Each holiday world has a second zone, joined to the first by an arrow-sign path. The finds activities are walk-and-collect: Nubbin walks to each thing the child taps and it flies into a basket or pouch.

| File | Use |
| --- | --- |
| `arrow-sign.svg` | The path sign at a zone's edge: a wooden post with a fat arrow (flipped to point back). No words. |
| `gingerbread-house.svg`, `lamp-post.svg` | Gingerbread Lane (Christmas zone 2) props. The lamp post also stands on Window Street. |
| `window-house.svg` | Window Street (Hanukkah zone 2): a house with a lit menorah in its front window. |
| `fence.svg` | Harvest Yard (Kwanzaa zone 2): a low garden fence. |
| `collect-basket.svg` | The empty basket found things fly into. |
| `pinecone.svg`, `holly.svg`, `wreath.svg` | Wreath walk: the pinecones and holly to collect, and the wreath they go on (also its sticker). |
| `pouch.svg` | Gelt hunt: the drawstring bag coins fly into, tied with a red cord, coins in front (also its sticker). Redrawn in PANT-1836: the tester read the old one as a cup with a lemon. |
| `apple.svg`, `banana.svg`, `carrot.svg`, `greens.svg`, `wheat.svg` | Harvest walk: fruit, vegetables and a grain to sort into baskets. |
| `child-a.svg`, `child-b.svg`, `child-c.svg`, `child-d.svg`, `parent-a.svg`, `parent-b.svg` | Corn for each child: simple family figures in palette skin tones. Original shapes, no real people. |
| `ornament-basket.svg`, `dreidel-letters.svg`, `mazao.svg`, `muhindi.svg` | Stickers for the ornament hunt, dreidel letter hunt, harvest walk and corn for each child. |

## Holiday decorating (story K2)

The decorate activities (plan 5.5) put pieces on a scene. The scenes and most pieces are drawn in palette colors with the ink outline (`src/scenes/activities/maker/`), like the ornaments; the files here are the stickers, one Kwanzaa gift and the toolbar buttons. All are our own designs.

| File | Use |
| --- | --- |
| `big-tree.svg` | Trim the big tree (BD-01) sticker: a fir with a star, a garland and ornaments. |
| `window.svg` | Hanukkah window (BD-03) sticker: a four-pane night window with curtains, a lit menorah and paper stars. Panes and curtains added in PANT-1836: the tester read the old one as a picture of a menorah. |
| `kwanzaa-table.svg` | Kwanzaa table (BD-04) sticker: the mat, the kinara with seven candles, corn and the unity cup. |
| `scene-frame.svg` | Sticker scene (BD-05) sticker, and the My pictures button and book tab: a picture frame. |
| `snow-friend.svg` | Snow friend (BD-08) sticker: three snowballs, biggest at the bottom, with a hat and scarf. |
| `zawadi.svg` | Kwanzaa table piece: zawadi, a wrapped gift and a hand-made book. |
| `camera.svg`, `undo.svg`, `done.svg`, `grow.svg`, `shrink.svg`, `turn.svg` | Decorate toolbar buttons (88 x 88, no words): save to My pictures, undo, done (dimmed until five pieces), bigger, smaller, turn. |

## Children, the two-screen hub and the map (story K4)

Up to four children share the tablet (plan section 3). Each picks an animal badge once, so a child who can't read finds their own picture on the badge picker at launch. The badges are all our own designs, one per child, from the same palette and ink outline.

| File | Use |
| --- | --- |
| `badge-fox.svg`, `badge-owl.svg`, `badge-bear.svg`, `badge-bunny.svg`, `badge-hedgehog.svg`, `badge-turtle.svg`, `badge-cat.svg`, `badge-duck.svg` | Child badges (120 x 120): the badge picker, the grown-ups' child list and the Progress page. |
| `big-kid.svg` | Big-kid mark (48 x 48): a star-yellow ring with two chevrons pointing up. Worn on the lower-right of a band D or E child's badge, on the who-is-playing picker and the grown-ups' badge buttons. Wordless, no numbers, not a score. |
| `door-closed.svg` | A Learning Lane door that is not open yet: a shut plank door in a wooden arch with a little sprout sign ("coming soon", no words). Drawn smaller than an open door. |
| `map.svg` | The map button (top bar, 96 x 88): a folded map with a dotted path and a red spot. |
| `crab.svg` | Counting Cove: a little round coral crab, claws up (160 x 140). Counted in count and tap; also its sticker. |
| `shell.svg` | Counting Cove: a cream scallop shell with pink ridges (96 x 88). Shells in the match-the-amount buckets. |
| `bucket.svg` | Counting Cove: a blue sand bucket with a handle (200 x 200). The match-the-amount buckets; also its sticker. |
| `passenger.svg` | Counting Cove: a round little grey sea pup (100 x 100), one passenger in a ten-frame boat seat. |
| `ten-boat.svg` | Sticker (ten-frame boats): a sailboat with two rows of five round seats. |
| `bird.svg` | Counting Cove: a round little blue bird perched, facing left (120 x 120). Birds on the wire in fly away; also its sticker. |
| `fish-net.svg` | Sticker (more or less): a round fishing net on a pole with two little fish. |
| `frog-log.svg` | Sticker (hop in): two little frogs on a floating log. |
| `rock-pool.svg` | Counting Cove scenery: a tide pool ringed by smooth rocks, with a starfish (220 x 120). |
| `dock.svg` | Counting Cove scenery (Hop Dock): a wooden dock on posts at the water's edge, with a coiled rope (320 x 140). |
| `shop-awning.svg` | Sticker (find the shape): a shop window under a striped awning, with a circle, a square and a triangle on the shelf. |
| `sorter-box.svg` | Sticker (shape sorting): a wooden sorter box with three holes, and a star block beside it. |
| `bead-string.svg` | Sticker (what comes next): a string of beads, red circle, blue square, red circle, blue square. |
| `coin-purse.svg` | Sticker (play coins): a purple coin purse, clasp open, full of gold coins, with a stack of coins beside it. Redrawn in PANT-1836: the tester read the old coins at its corners as wheels ("purple stroller"). |
| `shop-bell.svg` | Sticker (shopkeeper): a round counter bell, ringing, on a wooden counter. |
| `ruler-ribbon.svg` | Sticker (measuring): a ribbon with a bow lying along a row of measuring blocks. |
| `weigh-scale.svg` | Sticker (heavier or lighter): a balance tipped down under a stone, with a feather up high. |
| `shop-stall.svg` | Counting Cove scenery (Shape Shop): a seaside stall with a striped awning, shapes on the shelf and coins on the counter (300 x 220). |
| `reading-medallion.svg` | Letter Garden scenery (Sprout Patch): a round gold badge on a post with an open storybook; tapping it walks Nubbin to the Reading Cabin (120 x 120). |
| `turtle.svg` | Counting Cove: a round green sea turtle with a wide plain shell (200 x 140). Quick look shows its dots on the shell; also its sticker. |
| `apple-basket.svg` | Sticker (make five, make ten): a level balance with a basket of apples on each pan. |
| `pier.svg` | Sticker (number line jumps): pier planks over the water and a frog mid-jump. |
| `buoy.svg` | Counting Cove: a red and white life ring (120 x 120) a number sits on. The missing-number buoys; also its sticker. |
| `hungry-fish.svg` | Counting Cove: a round orange fish facing right, mouth open (180 x 130). Hungry fish turns it to the bigger number; also its sticker. |
| `seal.svg` | Counting Cove: a grey seal lying on its belly side-on with a red ball on its nose (160 x 150). Seals hold the number balls in put in order; also its sticker. Redrawn in PANT-1836: the tester read the old sitting-up front view as a penguin. |
| `stepping-stones.svg` | Sticker (skip count): stepping stones across a river between grassy banks, footprints on every other stone. Redrawn in PANT-1836 without the frame: the tester read the old one as a blue pool with circles. |

## Cloud Meadow (story K17)

Cloud Meadow's first zone is Crayon Hill: coloring, drawing, mazes, dot to dot and memory. The coloring pages, the free-draw tools, the maze walls and the dot pictures are drawn in code from palette colors (the paint engine, `src/core/activities/paint.ts`). Memory cards show stickers already in the book, so the files below are the five new stickers.

| File | Use |
| --- | --- |
| `crayon-box.svg` | Sticker (tap to color): an open coral crayon box with five crayon tips (128 x 128). |
| `paintbrush.svg` | Sticker (free draw): a fat paintbrush painting a wavy blue stroke (128 x 128). Redrawn in PANT-1836: the tester could not name the old one. |
| `maze.svg` | Sticker (mazes): a square maze whose dotted path winds between the walls from Nubbin's green dot to a star (128 x 128). Redrawn in PANT-1836: the tester could not name the old one. |
| `dot-picture.svg` | Sticker (dot to dot): a star outline on dots, half joined in red (128 x 128). |
| `cards.svg` | Sticker (memory match): a face-down card and two matching flower cards (128 x 128). |

### Music Pond (story K18)

Cloud Meadow's second zone. The xylophone bars, the drum, the frog, the balloon and the sound captions are drawn in code from palette colors; the sound-match pictures reuse pictures already here (`word-cat.svg`, `frog.svg`, `bird.svg`, `bee.svg`, `train.svg` and others). Every sound is synthesized in code (`src/core/tune.ts`), so there are no sound files. The files below are the four new stickers.

| File | Use |
| --- | --- |
| `xylophone.svg` | Sticker (rainbow xylophone): five rainbow bars on wooden rails, with a lilac mallet (128 x 128). |
| `ear.svg` | Sticker (sound match): a round ear listening to blue sound waves (128 x 128). |
| `frog-drum.svg` | Sticker (rhythm drums): a little green frog on top of a red drum (128 x 128). Named `frog-drum` because `drum` is already the Picture Pond sticker. |
| `breath-cloud.svg` | Sticker (breathing buddy): a sleepy sky-blue cloud breathing out a puff (128 x 128). Blue, not white, so it shows on the sticker backing. |

## Doodle Path (story K6)

Doodle Path's first zone is Big Letters (Loop Lane, K8, adds cursive: its letters come from our own `content/letters/cursive.json`, a plain modern school cursive, never a font): warm-up lines, shapes, capitals and numerals. Letters and numerals are drawn in code from our own stroke data (`content/letters/print.json`), never from a font; the warm-up paths, the shape-to-object changes (circle to sun, cross to twinkle, square to present, triangle to sailboat), the banner flags and the handwriting lines are drawn in code from palette colors too. The fish that swim into the bowl reuse `word-fish.svg`.

| File | Use |
| --- | --- |
| `ladybug.svg` | Sticker (warm-up lines), and the ladybug that walks the traced path: a round red ladybug from above (128 x 128). |
| `bug-home.svg` | The ladybug's home at the end of each warm-up path: a leaf-roofed little house with a door (160 x 160). |
| `sun-shape.svg` | Sticker (trace shapes): a traced circle turned into a smiling sun (128 x 128). |
| `banner.svg` | Sticker (capitals with lines): three pennant flags on a string (128 x 128). |
| `kite.svg` | Sticker (capitals with slants): a diamond kite with a bow tail (128 x 128). |
| `rainbow.svg` | Sticker (capitals with curves): a rainbow on two clouds (128 x 128). |
| `fishbowl.svg` | Sticker (trace numbers): a round glass bowl with one fish (128 x 128). |
| `fishbowl-empty.svg` | The same bowl with no fish, shown bigger in trace numbers: the fish that are counted swim into it, so it starts empty (128 x 128). |
| `ladder.svg` | Sticker (little letters: down lines): a wooden ladder of straight rails and rungs with a leaf at the top (128 x 128). |
| `camel-hills.svg` | Sticker (little letters: humps): two big rolling green hills on open ground under a sun, hump after hump like n and m; hills, not an animal (128 x 128). Frame removed in PANT-1836: the tester read the old one as a picture in a frame. |
| `zigzag-ribbon.svg` | Sticker (little letters: the rest): a ribbon lying sideways in a many-fold zigzag like z, v and w, with a bow on its end (128 x 128). Redrawn in PANT-1836: the tester read the old upright two-fold one as the letter W. |
| `two-hearts.svg` | Sticker (letter partners): a big heart and a little heart side by side, like a capital and its small letter (128 x 128). |
| `pencil.svg` | Sticker (write it yourself): a yellow pencil writing a little loop (128 x 128). |
| `loop-ribbon.svg` | Sticker (cursive warm-up, Loop Lane): a pink dancing ribbon on a stick, swinging in two big loops (128 x 128). Redrawn in PANT-1836: three tight loops read as "a coiled spring". |
| `quill.svg` | Sticker (cursive swing-up letters): a feather pen writing a swing-up loop (128 x 128). |
| `ink-pot.svg` | Sticker (cursive over-and-around letters): a round ink pot with a curly drip (128 x 128). |
| `crown.svg` | Sticker (cursive capitals): a golden crown with curled points (128 x 128). |
| `join-caterpillar.svg` | Sticker (cursive joins): a caterpillar of joined round segments (128 x 128). In WR-17 the caterpillar that grows a segment per letter is drawn in code from palette colors. |

## Whisper Woods, Shell Shore and the hub's finds (K14)

Whisper Woods and Shell Shore stickers, the things a child finds and counts, and the shy little critters that peek out in each zone. All are our own designs, in palette colors with the ink outline. Numbers are drawn in code on a badge beside a find, never in the art.

| File | Use |
| --- | --- |
| `firefly-jar.svg` | Sticker: a round glass jar with a wooden lid and three glowing fireflies inside (128 x 128). |
| `leaf-basket.svg` | Sticker: a woven basket with three leaves poking out, one round, one pointy, one three-part (128 x 128). |
| `letter-leaf.svg` | Sticker (learning walks, K15): a big round green leaf on its stem with a cream circle showing the letter A. (128 x 128). |
| `shape-sign.svg` | Sticker (learning walks, K15): a wooden trail sign on a post with a red circle, a blue square and a yellow triangle. (128 x 128). |
| `rhyme-basket.svg` | Sticker (learning walks, K15): a beach basket with a coral rim and two matching lilac music notes above it, for words that sound alike. (128 x 128). |
| `sound-basket.svg` | Sticker (learning walks, K15): a woven basket with an ear shape and blue sound waves over it. (128 x 128). |
| `checklist.svg` | Sticker (learning walks, K15): a clipboard list with three ticked boxes. (128 x 128). |
| `season-tree.svg` | Sticker (learning walks, K15): a leafy tree on a trunk whose bumpy crown is in four clumps: pink blossom, summer green, orange fall (one leaf falling) and snowy white. (128 x 128). Redrawn in PANT-1836: the tester read the old round quartered one as a colour wheel. |
| `treasure-chest.svg` | Sticker (learning walks, K15): an open wooden chest with gold coins and a pink shell inside. (128 x 128). |
| `speech-bubble.svg` | Sticker (sentence builder, K9): a light blue speech bubble with a big tail holding three word tiles. (128 x 128). Filled in PANT-1836: the white bubble vanished on the white sign and the tester saw only three coloured squares. |
| `bee-badge.svg` | Sticker (spelling bee, K9): a round gold badge with a smiling striped bee and two ribbons. (128 x 128). |
| `letter-tiles.svg` | Sticker (letter tiles, W10): three square letter tiles in a row, cream, coral and light blue, with the letters c, a and t on them. (128 x 128). |
| `letter-dice.svg` | Sticker (letter dice, W10): one big toy die seen from a corner, a red capital A on its cream front face where the pips would be, a yellow top with three dots and a coral side with two. (128 x 128). |
| `look-find.svg` | Sticker (look and find, W10): a little painted meadow in a round wooden frame, a ladybug on the grass under a white cloud. (128 x 128). |
| `owlet-nest.svg` | Sticker (Sleepy Owlet's Hush-Song, PANT-2637): a sleeping owlet in its twig nest under a moon, a gold music note beside it, on a dusk-blue disc (128 x 128). |
| `leaf.svg` | Find (look and find, W10): a round green leaf on a short stem, with its middle vein (96 x 96). |
| `look-cloud.svg` | Find (look and find, W10): a plain white cloud with an ink outline, so it reads on the cream panel and the sky alike (128 x 128). Not the sky decoration `cloud.svg`, which has no outline. |
| `look-rain-cloud.svg` | Find (look and find, W10): a silver rain cloud with three blue drops, the white cloud's look-alike at L3 (128 x 128). |
| `notebook.svg` | Sticker (write words, K9): an open spiral notebook with handwriting lines and a short word scribble. (128 x 128). |
| `name-sign.svg` | Sticker (my name, K9): a name badge on a red lanyard with a blue top band, a smiling face and blank name lines (128 x 128). Redrawn in PANT-1836: the tester read the old wooden door sign as a picture frame. |
| `card-envelope.svg` | Sticker (greeting card, K9): a folded card with a star peeking out of an open envelope. (128 x 128). |
| `field-book.svg` | Sticker: an open field notebook with a starfish drawing and a crab drawing (128 x 128). |
| `color-bucket.svg` | Sticker: a sand bucket holding a red ball, a blue flag and a yellow star (128 x 128). |
| `magnifier.svg` | Sticker: a magnifying glass with a wood handle, silver rim and sky-blue lens (128 x 128). |
| `critter-parade.svg` | Sticker: three tiny round critters in a row on the grass, a mouse, a chick and a beetle (128 x 128). |
| `firefly.svg` | Find: a round firefly from the side with two small wings and a big glowing tail; its middle stays plain, the number goes on a badge drawn in code beside it (96 x 96). |
| `starfish.svg` | Find: a plump five-armed coral starfish with cream dots (96 x 96). |
| `snail.svg` | Find, and the sticker for little letters: round (its shell curls like c and o): a snail with a spiral earth shell, a lilac body and eye stalks (96 x 96). |
| `butterfly.svg` | Find: a butterfly with lilac top wings, coral bottom wings and sunny spots (96 x 96). |
| `pebble.svg` | Find: a smooth shiny silver pebble with a white shine (96 x 96). |
| `feather.svg` | Find: a soft blue feather, tilted (96 x 96). |
| `acorn.svg` | Find: a round acorn with a bumpy brown cap (96 x 96). |
| `mushroom.svg` | Find: a mushroom with a red cap, white dots and a cream stem (96 x 96). |
| `bee.svg` | Find: the Letter Garden bee (K10, above) doubles as a hub find; the hub draws it at 96 px. |
| `sea-glass.svg` | Find: a rounded piece of teal sea glass with a shine (96 x 96). |
| `dandelion.svg` | Find: a white dandelion puff on a green stem (96 x 96). |
| `berries.svg` | Find: a sprig with a leaf and three round red berries (96 x 96). |
| `clover.svg` | Find: a three-leaf clover with heart-shaped leaves (96 x 96). |
| `button.svg` | Find: a round coral sewing button with four holes (96 x 96). |
| `marble.svg` | Find: a glass marble with a blue and white swirl (96 x 96). |
| `critter-mouse.svg` | Shy critter: a round grey mouse with big ears and a curly tail (96 x 96). |
| `critter-beetle.svg` | Shy critter: a round lilac beetle seen from above (96 x 96). |
| `critter-chick.svg` | Shy critter: a round fluffy yellow chick (96 x 96). |
| `critter-mole.svg` | Shy critter: a brown mole peeking out of a dirt mound (96 x 96). |
| `critter-caterpillar.svg` | Shy critter: a green caterpillar with four segments and a big head (96 x 96). |
| `critter-owlet.svg` | Shy critter: a fluffy owlet on a branch (96 x 96). |
| `critter-lizard.svg` | Shy critter: a green lizard with a curly tail and sunny spots (96 x 96). |
| `critter-bat.svg` | Shy critter: a round lilac bat with navy wings (96 x 96). |

## Words: families, sight words, bigger spelling (story K11)

The Word Tree zone's sticker and big tree, the stickers for its word-family, sight-word memory and bigger-spelling activities, the memory card back, and the new word pictures. No letters are drawn in any of them; the app says every word.

| File | What it is |
| --- | --- |
| `word-tree.svg` | Word Tree zone sticker and the big tree in its activities (drawn up to about 420 px): a round leafy tree with a brown trunk and three red fruits (128 x 128). |
| `bubble-wand.svg` | Sticker (word families): a bubble wand with a coral handle and three soap bubbles (128 x 128). |
| `word-card.svg` | Sticker (sight-word memory): one tilted playing card with a smiling star on its face (128 x 128). |
| `big-block.svg` | Sticker (bigger spelling): a tower of three toy blocks, a dot, a stripe and a star on their cream faces (128 x 128). Redrawn in PANT-1836: the tester read the old two tall blocks as books. |
| `puzzle-piece.svg` | Sticker (jigsaw): one coral jigsaw puzzle piece with knobs and a socket (128 x 128). |
| `word-pieces.svg` | Sticker (word puzzles, the compound words game): two puzzle pieces clicked together, a sun on one and a flower on the other, sun + flower (128 x 128). Its own picture since PANT-2042, so a puzzle game and a reading game no longer share one sign. |
| `card-back.svg` | Game piece: the back of a sight-word memory card, sky blue with a white inner border and a four-leaf pattern in the middle (160 x 200). |
| `word-milk.svg` | "milk" (bigger words): a white milk carton with a blue band and a milk drop. |
| `word-stop.svg` | "stop": a red eight-sided stop sign with a white rim on a grey pole, no writing. |
| `word-flag.svg` | "flag": a coral flag waving on a wooden pole. |
| `word-truck.svg` | "truck": a small toy truck with a blue cab, a wooden box and round wheels. |
| `word-sunflower.svg` | "sunflower": a sunflower with yellow petals, a brown middle, a green stem and two leaves. |
| `word-cupcake.svg` | "cupcake": a cupcake in a striped blue cup with pink frosting, sprinkles and a cherry. |
| `word-pancake.svg` | "pancake": a stack of three pancakes on a plate with a butter pat on top. |
| `word-pigpen.svg` | "pigpen": a pink pig smiling over a short wooden fence. |
| `word-hatbox.svg` | "hatbox": a round lilac hat box with a lid, a pink ribbon and a bow. |
| `word-catfish.svg` | "catfish": a silver-blue fish with long curly cat-like whiskers. |
| `word-house.svg` | "house": a cream house with a red roof, a chimney, a blue door and a window. |
| `word-doghouse.svg` | "doghouse": a wooden dog house with an arched door, a puppy peeking out and a bone above the door. |
| `word-birdhouse.svg` | "birdhouse": a teal birdhouse on a post with a round hole and a little perch. |
| `word-beehive.svg` | "beehive": a gold dome beehive of stacked rings with a small round door and a bee flying by. |
| `word-fly.svg` | "fly": a friendly round blue fly with big red eyes and see-through wings. |
| `word-flowerpot.svg` | "flowerpot": a clay flower pot holding a pink flower with two leaves. |
| `word-henhouse.svg` | "henhouse": a small red wooden henhouse on legs with a ramp and a hen peeking out the door. |

## Maker Barn's Workbench, the seasonal hub tree and the jigsaw (story K16)

The Workbench prop and the stickers for building a house, furnishing a room, the pattern quilt and the seasonal hub tree. The jigsaw uses `puzzle-piece.svg` (the compound-words game has its own `word-pieces.svg`, PANT-2042). Season pieces that are not stickers already (icicle, blossom, raindrop, leaves, acorn) are drawn in `src/scenes/activities/maker/pieces.ts` from palette colors.

| File | What it is |
| --- | --- |
| `workbench.svg` | Prop: the Maker Barn workbench, a wooden table with a shelf, shape blocks and a crayon cup on top (240 x 160). |
| `block-house.svg` | Sticker (build a house): a toy house of shape blocks, a blue square wall, a red triangle roof, a round window and a door (128 x 128). |
| `my-room.svg` | Sticker (my room): a cozy lilac room with a bed, a round rug and a lamp beside the bed (128 x 128). |
| `quilt.svg` | Sticker (pattern quilt): a three by three patchwork quilt with stitched seams and a folded corner; each patch has its own mark (hearts, dots, flowers, stripes) so color is never the only cue (128 x 128). Redrawn in PANT-1836: the tester read the old X-and-O one as tic-tac-toe. |
| `season-badge.svg` | Sticker (seasonal hub tree, one per season): a round badge with a tree whose crown is split in four, snow, blossom, green and orange (128 x 128). |

## Game kinds and their icon families (playtest Epic 2, check C7; PANT-2042)

Every game has a kind (`kind` in `content/lines/games.json`), and every kind has its own icon family: an emblem and a ring color (`kinds` in the same file). The emblem sits in a small white badge, ringed in the kind's color, at the bottom left of the game's round sign, on the "shall we?" card and on the name plate inside the game (`src/scenes/spotSign.ts`). So games of one kind look alike everywhere, while each game keeps its own picture to tell it apart from its neighbours. `tests/unit/gameIcons.test.ts` holds every game to a kind, every kind to an emblem of its own, and every sign to its kind's badge. Emblems are drawn bold and simple: they are shown at about 30 to 70 px.

| File | Kind | What it is (128 x 128) |
| --- | --- | --- |
| `kind-letters.svg` | letters | two letter blocks stacked, a big A and a little b. |
| `kind-phonics.svg` | sounds | an open singing mouth with three sound waves. |
| `kind-spell.svg` | spelling | three letter tiles on a wooden tray, the last one waiting for its letter. |
| `kind-read.svg` | reading | an open book with lines of words. |
| `kind-trace.svg` | writing | a notepad with a dashed line traced over in pencil, and the pencil. |
| `kind-count.svg` | counting | a pile of number blocks, 1, 2 and 3. |
| `kind-numbers.svg` | numbers (order, compare, number line) | a number line with a hop from one mark to the next. |
| `kind-add.svg` | adding and taking away | a plus counter and a minus counter. |
| `kind-money.svg` | money | a stack of gold coins and one standing coin. |
| `kind-measure.svg` | measuring and sizes | a slanted ruler. |
| `kind-shapes.svg` | shapes | a circle, a triangle and a square. |
| `kind-patterns.svg` | patterns | a bead string going round, square, round, square. |
| `kind-sort.svg` | sorting | two bins, red balls into one and green leaves into the other. |
| `kind-match.svg` | matching | two cards showing the same heart. |
| `kind-hunt.svg` | finding | a magnifying glass. |
| `kind-build.svg` | building and decorating | a hammer. |
| `kind-art.svg` | coloring and drawing | a painter's palette. |
| `kind-puzzle.svg` | puzzles and mazes | a small maze with its path. |
| `kind-music.svg` | music | two joined music notes. |
| `kind-calm.svg` | calm | a soft heart with a slow breath. |
## Game signs that show the task (PANT-2044)

The founder's playtest (2026-12-05) found signs that did not match their games: a kite on a tracing game in the Big Letters cabin, a turtle on quick look, a seal on putting numbers in order. These signs show what the game asks instead. Tracing games share one look: a white card or blue writing lines, the letter, number or shape still to trace as a grey dotted lane, the first stroke traced in red from a green start dot. Generated by `tools/signs/make_signs.py` (run `python3 tools/signs/make_signs.py` from the repo root after a change). The old pictures stay for the places that still use them (jigsaws, finds, beats).

| File | What it is |
| --- | --- |
| `trace-zigzag.svg` | Sign (warm-up lines, WR-01): a tracing card with a zigzag path in pale, its first leg traced from the green start dot. (128 x 128) |
| `trace-triangle.svg` | Sign (trace shapes, WR-02): a tracing card with a triangle in pale, one side traced from the green start dot. (128 x 128) |
| `trace-big-e.svg` | Sign (big letters with lines, WR-03): a capital E in pale on writing lines, its down stroke traced from the green start dot. (128 x 128) |
| `trace-big-a.svg` | Sign (big letters with slants, WR-04): a capital A in pale on writing lines, its first slant traced from the green start dot. (128 x 128) |
| `trace-big-d.svg` | Sign (big letters with curves, WR-05): a capital D in pale on writing lines, its down stroke traced from the green start dot. (128 x 128) |
| `trace-two.svg` | Sign (trace numbers, WR-06): the number 2 in pale on writing lines, its top curve traced from the green start dot. (128 x 128) |
| `trace-small-a.svg` | Sign (round little letters, WR-07): a small a in pale on writing lines, its round c stroke traced from the green start dot. (128 x 128) |
| `trace-small-t.svg` | Sign (little letters going down, WR-08): a small t in pale on writing lines, its down stroke traced from the green start dot. (128 x 128) |
| `trace-small-n.svg` | Sign (little letters with humps, WR-09): a small n in pale on writing lines, its down stroke traced from the green start dot. (128 x 128) |
| `trace-small-e.svg` | Sign (more little letters, WR-10): a small e in pale on writing lines, its middle bar traced from the green start dot. (128 x 128) |
| `trace-big-small.svg` | Sign (letter partners, WR-11): a big A traced in red beside a small a still in pale: write big, then small. (128 x 128) |
| `trace-loops.svg` | Sign (loops and swings, WR-13): a tracing card with a row of joined loops in pale, the first loop traced from the green start dot. (128 x 128) |
| `trace-cursive-u.svg` | Sign (swing-up letters, WR-14): a joined-up small u in pale on writing lines, its swing up traced from the green start dot. (128 x 128) |
| `trace-cursive-a.svg` | Sign (over and around letters, WR-15): a joined-up small a in pale on writing lines, its round part traced from the green start dot. (128 x 128) |
| `trace-cursive-c.svg` | Sign (joined-up big letters, WR-16): a joined-up capital C with its little top curl, in pale on writing lines, the curl traced from the green start dot. (128 x 128) |
| `trace-cursive-join.svg` | Sign (join the letters, WR-17): two joined-up small e letters in a row, the first traced from the green start dot and the join and second e in pale. (128 x 128) |
| `letter-pair-tiles.svg` | Sign (big and little letters): a big A tile and a small a tile side by side, joined by a red link: they go together. (128 x 128) |
| `letter-sound.svg` | Sign (letter sounds): a small m tile with sound waves coming out of it: the letter makes a sound. (128 x 128) |
| `first-sound-apple.svg` | Sign (first sound): a small a tile and a red apple, an arrow from the letter to the apple: apple starts with a. (128 x 128) |
| `dot-flash.svg` | Sign (quick look): a card with five dots, like a dice face, and a wide-open eye above it: look quickly, how many? (128 x 128) |
| `number-gap.svg` | Sign (missing numbers): number tiles 1 and 3 with an empty dashed tile between them: which number goes in the gap? (128 x 128) |
| `number-steps.svg` | Sign (small to big): number tiles 1, 2 and 3 standing as steps, each one taller: put the numbers in order. (128 x 128) |
| `skip-stones.svg` | Sign (skip counting): three stepping stones marked 2, 4 and 6 in the water, with hop arcs over the numbers in between. (128 x 128) |
