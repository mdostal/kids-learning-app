# The cast: who lives in the core spot (proposal, 2026-12-02)

Founder 2026-12-02: "thinking about ember in there is one we can probably visit, but maybe we should make new ones to move around?! you deep dive and see on that what you think".

**Status:** decided 2026-12-02: all three families (A original creatures, B round baby animals, C living plush/knit toys) coexist across biomes (winter village, forests, desert, etc.); the playable character is switchable on one shared Puppet v2 skeleton, starting with one signature default hero (`lantern`, original warm lantern-sprite inspired by Ember's glow — like Numberblocks starts with 1) and rolling out additional playable skins (including Kid-Ember, Red Fox, Patchwork Bear, Pillow Dino, etc.) over time.

## What we know about Ember

- Ember is the founder's dragon: the glowing, expressive cartoon dragon built from the DammitDostal logo for the welcome short and the shorts that followed it. flayr's Character Studio epic (`firefly-events/flayr`, `.pHive/epics/character-studio/`) uses it as its dogfood character ("Talking to: Ember").
- It was made for 9:16 social video for grown-ups, through the generated-clip path (Gemini keyframes, then Veo clips). It also has a 2D code puppet (`c20-character-rig-2d-puppet`: rig.json with parts and bones, a canvas `renderFrame(t)` renderer, and a jaw driven by word timings).
- The limits noted on that puppet: one jaw channel (no mouth shapes), no head turns, no wings or legs moving. The dragon shorts also lost 1 shot in 9 to drift (its body markings changed).

## Recommendation

**Make a new, original cast designed for this app, and make Ember a friend you go and visit.**

1. **A new guide plus 4 movable friends** live in the core spot all year, and they dress for each season.
2. **Ember gets a kid-styled version** (a small, round, friendly baby-dragon redesign approved by the founder) and lives in a world of its own that kids visit through a door. Ember can also pop into the core spot as a guest on special days. Mini Dostal and the founder's other characters work the same way: they visit, but they aren't part of the core cast.
3. **Seasonal residents** are extras that belong to one season. In winter, the snowman a child builds comes alive: it wobbles, waves, and can be moved around like the others. That payoff is the heart of snow play.

### Why not Ember as the guide

- **The success test is moving characters around.** The founder's daughter "enjoys moving the characters and things around". That needs characters built to be picked up, dangled, dropped, seated, dressed and paired with each other. Ember was designed for video. Reworking a winged, tailed dragon into a toddler toy rig is more work than designing a cast for it from the start, and it is still one character.
- **It keeps the kid screens free of brands.** Ember is the face of an adult tech brand ("DammitDostal") and a commercial product's dogfood mascot. The app's promise is no ads, no upsells and nothing to sell. A guide who is also a brand mascot blurs that for parents and for app-store kids-category review. As a guest who lives in its own world, Ember is a friend kids meet, not a brand they are steered to.
- **The app owns its cast.** Ember's art and rig live in flayr (Firefly Events). A cast made for this app belongs to this app, with no licensing question if either side changes later.
- **The holiday houses need neutral visitors.** The cast explores the Christmas, Hanukkah and Kwanzaa houses as guests who learn. Made-up creatures with no holiday identity of their own keep the three houses equal and factual. A dragon is also the wrong guest next to candles.

### Why a cast, and why this size

- 3- to 7-year-olds tell characters apart by **shape and color, not names**. Five is enough for variety and few enough to remember. Every character must be recognizable from its silhouette alone.
- One guide who talks; the friends are **nonverbal** (giggles, hums, little sounds). That keeps the spoken lines, re-voicing work and reading load small, and it suits pretend play, where the child supplies the story.
- Friends who already exist in every season give the seasons continuity: same friends, new clothes, new things to do.

## Design rules for a movable cast

**One body plan, shared by all.** Every cast member uses the same skeleton (or two at most, for example "round" and "tall"), with different heads, ears, tails, colors and accessories on top. One animation library then works for all of them. Each new animation is made once and every character gets it. That is the biggest cost and consistency win in the whole pipeline, and it keeps everyone on-model.

**Interactions every character supports:**

| Moment | What it does |
|--------|--------------|
| idle | breathes, blinks, looks around, sometimes wanders a few steps (alive, not frozen) |
| tap | giggle or squish, a different reaction for each character |
| pick up | surprised face, legs dangle and swing with the finger's movement |
| carry | follows the finger with a slight lag and a tilt in the direction of motion |
| drop | squash on landing, a little bounce, a dust or snow puff |
| seat | snaps onto nearby seats: a sled, a bench, a swing, a window, beside the snowman |
| hold | takes a prop the child gives it (snowball, ornament, latke, ear of corn) |
| together | two friends set side by side react to each other (wave, hug, high-five) |
| dress | outfit layers (hat, scarf, mittens) swap with the season or by the child's choice later |
| celebrate | the whole cast cheers or dances when an activity is finished |
| sleepy | yawns and curls up if left alone a long time (a gentle cue to take a break) |

**Touch rules for small hands:** one-finger drag only, hit areas larger than the character (at least 64 px plus padding), no pinch or multi-touch needed, seats snap from a generous distance, and nothing can be lost off-screen (a dropped character walks back into view). Where you leave the characters is remembered on the device.

**Readability:** chunky, round shapes, big eyes, a clear silhouette, a distinct main color for each character, no text on clothes, and nothing scary (no sharp teeth or claws, no frowns).

## Cast directions to explore (Stage 3 of docs/art-pipeline.md)

One contact sheet with three directions, each showing the guide plus 4 friends as a lineup, plus a silhouette test (all-black versions that should still be easy to tell apart):

- **A. Made-up little creatures.** Original species (fluffy, round, with different ears, tails and markings). The most ownable and least likely to look like anything else; kids love made-up creatures.
- **B. Round animal friends.** Baby animals (fox, bear, bunny, owl and similar) in our own chunky style. The most familiar, and the hardest to make distinctive.
- **C. Living toys.** Knitted, felt and button creatures (sock, mitten and button-eyed plush). They fit "moving things around" like a toy box and wear seasonal clothes naturally, at the risk of looking like craft decor.

My pick going in is **A**, with B and C there to compare. A reaches the originality rule most easily and ages best across seasons and worlds. No names until the founder picks a direction; names are part of the naming pass with the app name.

## How the pipeline changes

- docs/art-pipeline.md Stage 3 becomes: cast exploration contact sheet (F), then one model sheet per cast member, all on the shared body plan.
- Stage 4–5 rig the shared skeleton once; each character is a "skin" (part set) on it. The animation library above is built once.
- **Animation tool:** flayr's c20 puppet (parts + bones as data, a deterministic renderer, a jaw driven by word timings) shows the founder already has a working data-driven rig. A Phaser port of that idea is the free option. But c20 has no mouth shapes, limbs or head turns, and dangling, squashing and walking need those. Spine Professional (meshes and IK, an official Phaser runtime) is still the recommended tool for the cast.
- **Generation budget:** about 60 to 80 images per character (exploration, model sheet, parts and fixes). 5 characters plus the snowman plus a kid-styled Ember come to about 450 to 550 images. At current high-quality prices that is well inside the few-hundred-dollar budget, leaving room for environments and props.

## Decisions for the founder

1. **Guide:** a new original guide with Ember as a visiting friend (recommended), or Ember as the guide.
2. **Cast directions to explore:** A, B, C (recommended: all three on one contact sheet, A favored).
3. **Ember's kid redesign and visit world:** now, or after the winter core spot ships (recommended: after).
