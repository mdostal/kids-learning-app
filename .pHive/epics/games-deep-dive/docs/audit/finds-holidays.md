# Hunts, walks and holiday games: game audit

Family `finds-holidays`, 21 games, read on branch `feat/games-deep-dive` (1.1.2 rules in place). Rubric: `RUBRIC.md` in this folder.

## How to read this

- **Measured** means a throwaway unit probe ran the real rule classes (300 seeded games a level unless said). Its numbers are in `/pantheon/scratch/kids-learning-app/games-deep-dive/finds-holidays-probe.txt`. The probe test file is deleted.
- **Read** means taken from the code, not run. Nothing here was run in a browser, so nothing about timing on a real tablet, sound, or how a picture looks was checked. No existing test was run.
- Paths are short. Rules are under `src/core/activities/` (`finds/`, `maker/`, `numbers/`, `letters/`) and `src/core/hanukkah/`. Views are under `src/scenes/activities/` (`maker/`, `numbers/`, `letters/`). The shared panel is `src/scenes/activities/ActivityScene.ts` (below: `ActivityScene.ts`). `worlds.ts`, `skills.ts`, `progress.ts`, `listen.ts` are in `src/core/`. Lines are in `content/lines/<world>.json`. Each section gives the game's two full paths.
- **Random taps** is a child who taps any answer on screen, the same one again if it comes up. **Each in turn** is a child who tries every thing once, left to right. **Same thing** is tapping one thing 200 times.

How `finds-holidays.json` fills its fields:

- `choices` is the number of things on screen that can be tapped as an answer when the game (or a round) starts. `null` for a level that does not exist (the two-level games have no L3) and for a level with no right answer.
- `eliminates` is true when trying each thing in turn reaches the answer and a wrong try costs nothing but the wait. False for the two games with no right answer.
- `sameTapFinishes` is measured, except hanukkah-coloring and latkes (read from the rules) and trim-tree ("not checked").
- `randomTapsToFinish` is the measured mean at L1 (Easy), or `null` where L1 has no right answer.
- `questionSpoken` is true when every question is said without the child asking for it.
- `questionHeld` is true when every question that is asked is held. A game that asks once, in the opening, counts as held.
- `playModeAcceptsAnything` is `null` for games with no right answer.
- `tooHardFor3` is true for look-find (as built she is not told what to find) and kwanzaa-table (its only level with a right answer is too hard). Top levels that are hard at 3 (treasure-map L3, scavenger-list L3, menorah Hard) are named in each section and left false.
- `teachingHint` is true when the hint line says something about the thing or the rule, not only "look again" or the ask repeated.

## What every game in this family shares

These hold for each game below unless its section says otherwise.

1. **Two kinds of wrong try.** Fifteen games answer a wrong tap through `feedback` (`ActivityScene.ts:909-930`): a soft sound, a spoken hint, the next tap waits up to 2.2 s, and from the third wrong try the answer is lit (`rules.ts:37`, `rules.ts:47-64`). Measured: the same wrong answer four times returns `say, say, show, show` in shape-hunt, look-find, presents, kinara, harvest, ornament-hunt, gelt-hunt, scavenger-list and gingerbread's build step; the other walk games share ornament-hunt's rule class, and treasure-map and kwanzaa-table use the same ladder (read, `rules.ts:74-93`). trim-tree has no wrong try. Five games (menorah, dreidel, latkes, hanukkah-coloring, and the candle step of hanukkah-window) answer through `react` (`ActivityScene.ts:859-885`): a soft sound, a spoken hint, a shake, **no wait and no lit answer**. Measured: the same wrong tap four or five times returns the same hint every time. `react` asks for the quiet ring on the third miss (`ActivityScene.ts:867`), but the ring needs a target and a world that allows it (point 5), and none of the five has both, so nothing is ever shown.
2. **A wrong try costs nothing and changes nothing.** The wrong thing stays where it is and stays tappable, the round is not dealt again, no point is lost (`rules.ts:69-70`). So every game here with a right answer can be finished by trying each thing in turn.
3. **The wait after a wrong tap is tied to the voice.** It ends 0.3 s after the hint stops, or at 2.2 s (`ActivityScene.ts:691-712`, `listen.ts:29-32`). Read, not run: when no line is being said (voice off) the wait is 0.3 s (`ActivityScene.ts:698-699`).
4. **Only the opening is held.** The intro and the first question are said before a tap counts (`ActivityScene.ts:409-419`). **None of the 21 views calls `hear`** (`ActivityScene.ts:733-737`), so every later question is said with `say`, `sayChain` or `sayThen`, and a tap can land before it or cut it off. Each section says which games ask more than once.
5. **The quiet ring gives the answer for waiting.** In the worlds `numbers`, `woods`, `shore`, `maker`, and in `harvest` and `harvest-walk` by name, a gold ring appears on the right answer after 8 seconds with no progress. No wrong try is needed and nothing is recorded (`ActivityScene.ts:974-982`, restarted after a wait at `ActivityScene.ts:722-726`, drawn at `ActivityScene.ts:962-971`). In this family that is seven games: shape-hunt (`numbers`, `worlds.ts:545`, `worlds.ts:751`), shape-walk and scavenger-list (`woods`, `worlds.ts:1664`, `worlds.ts:1714`, `worlds.ts:1763`), color-hunt and treasure-map (`shore`, `worlds.ts:1776`, `worlds.ts:1804`, `worlds.ts:1851`), harvest and harvest-walk (by name, `ActivityScene.ts:977`). The other fourteen sit in `letters`, `christmas`, `hanukkah` and `kwanzaa` (`worlds.ts:174`, `worlds.ts:1279`, `worlds.ts:1442`, `worlds.ts:1554`) and never get it, even where the view sets a target.
6. **Levels.** Two-level games (Easy, Hard): presents, menorah, dreidel, latkes, hanukkah-coloring, kinara, harvest. Three levels: the rest (`skills.ts:144-163`, `skills.ts:193`, `skills.ts:209`, `skills.ts:253-260`). A new game starts at the child's band level or her best in that skill (`progress.ts:1435-1441`). After each round: up when 4 of the last 5 rounds were right first time, down when 3 of the last 5 needed the lit answer (`skills.ts:294-299`). A `react` game never records "needed the lit answer" (`ActivityScene.ts:868`), so those five can go up and never come down.
7. **Play mode.** Level tables are read at the child's level; the Easy/Hard games play their Easy rules (`ActivityScene.ts:362-367`, `progress.ts:60-67`; measured for presents, kinara, harvest, menorah, dreidel). Play never moves the level (`progress.ts:1470-1474`). No rule in this family accepts a wrong answer in Play (measured: the ladder is the same in Play for shape-hunt and ornament-hunt). Differences: the six walk-and-collect games light the first answer once as they open (`CollectView.ts:146`), and the makers hide their spoken goals (`maker/DecorateEngine.ts:486`).
8. **Praise.** Right answer: a tap sound, or a sparkle when a round ends (`ActivityScene.ts:915`), and in most games one of four lines at random: "Yes!", "You got it!", "Great job!", "Hooray!" (`ActivityScene.ts:893-897`, `activity.yes.1` to `.4`). Finish: an "All done!" banner with little stars and a finish sound, a big star, "Good job! All done!" (`activity.all-done`), sometimes a level-up line, then the game's own closing line, which is a fact about the holiday or the skill (`ActivityScene.ts:1000-1115`).
9. **Walking.** In the walk games the guide walks to the thing tapped before it is judged, and taps wait while he walks (`CollectView.ts:263-281`, 950 px a second). So a wrong tap there costs a walk as well as the 2.2 s.
10. **First open.** A how-to card plays once per game and from the "?" button. Not checked.

## Summary

| Game | On screen L1 / L2 / L3 | Right ones L1 / L2 / L3 | Random taps to finish L1 (measured mean) | Verdict |
| --- | --- | --- | --- | --- |
| color-hunt | 8 / 8 / 8 | 4 / 4 / 6 | 12.2 | judge |
| gelt-hunt | 6 / 10 / 14 | 5 / 8 / 12 | 7.2 | choices |
| harvest-walk | 7 / 8 / 9 | 5 / 8 / 9 | 9.5 | judge |
| ornament-hunt | 7 / 10 / 10 | 5 / 8 / 7 of 9 | 9.5 | judge |
| scavenger-list | 5 / 5 a screen, 2 screens / 5 a screen, 4 screens | 4 / 4 / 6 | 6.2 | choices |
| shape-walk | 6 / 6 / 6 | 3 / 3 / 6 | 8.2 | slow |
| treasure-map | 4 / 4 a screen / 8 a screen | 1 dig / 2 digs / 2 digs | 10.0 | choices |
| wreath-walk | 4 / 9 / 5 | 4 / 9 / 5 | 4.0 | choices |
| look-find | 4 / 6 / 8 | 1 at a time | 10.2 | slow |
| shape-hunt | 3 / 4 / 4 | 1 | 11.9 | slow |
| presents | 3 / 4 | 1 | 9.2 | good |
| harvest | 3 / 4 | 1 | 8.8 | slow |
| kinara | 7 / 7 | 1 at a time | 47.1 (any candle), 27.1 (unlit only) | rework |
| menorah | 9 / 9 | 1 to 4 at a time | 66.5 | slow |
| dreidel | 2 / 4 | 1 | 15.6 | choices |
| latkes | 5 tools | 1 at a time | 57.8 | rework |
| hanukkah-coloring | no right answer | | | good |
| trim-tree | no right answer | | | good |
| gingerbread | free / 4 / 4 | 1 at a time at L2, L3 | 11.8 (L2 build) | good |
| hanukkah-window | free / 9 / 9 | 1 at a time at L2, L3 | 24 to 36 (L2) | slow |
| kwanzaa-table | free / free / 7 | 1 at a time at L3 | 48.0 (L3) | easier |

---

## The walk-and-collect games

Six games share one engine: `src/core/activities/finds/collect.ts` and `src/scenes/activities/CollectView.ts`. Things lie on a field. Two styles:

- **In turn** (`collect.ts:97-107`): one basket is open at a time. A tap on a thing of the basket's kind is right and the thing flies in. Any other thing is wrong and stays. When the basket has what it needs it closes **by itself** and the next opens.
- **Sort** (`collect.ts:110-128`): a tap picks a thing up (never wrong), a tap on a basket drops it. The right basket is right; another basket is wrong and the thing stays in hand.

Each tap zone is 116 x 116 px on a 92 px picture (`CollectView.ts:259`). The baskets show a picture of what they want and a dot for each thing needed.

### color-hunt

Rules `src/core/activities/finds/shore.ts` (with `finds/collect.ts`). View `src/scenes/activities/WoodsShoreViews.ts` (with `CollectView.ts`).

1. **Ask.** "Find everything that's red." (`colors.find.<colour>`, `WoodsShoreViews.ts:396`); she taps each beach toy of that colour. At L3 she picks a toy up and taps the bucket of its colour.
2. **Answers on screen.** Measured: L1 8 toys, 4 right, 4 of other colours. L2 the same with the harder colours. L3 8 toys, 6 belong in the two buckets (3 each), **2 belong in no bucket** (`shore.ts:146-150`).
3. **After a wrong try.** The toy stays and stays tappable; nothing is dealt again. L1 and L2 finish by trying each toy: at most 8 taps, 4 wrong (reasoned from the counts). At L3 a wrong bucket leaves the toy in hand and the other bucket is then right.
4. **Know-nothing finish.** (a) Same thing: 0 of 300 (measured). (b) Random: mean 12.2 taps, 8.2 wrong, worst 40 at L1 and L2; L3 mean 78.2 taps, 17.5 wrong, worst 154 (measured, rules only; see row 7 for what the screen does). (c) Fast: the opening is held; nothing later is asked. (d) Not a drawing game.
5. **Listening.** The intro and the ask are said in the opening and held (`CollectView.ts:154-156`). The bucket shows its colour and a mark (`WoodsShoreViews.ts:386-394`), so the ask is pictured. Every colour has its own mark on the toys as well (`shore.color-hunt.intro`, `shore.ts:135-142`), so the game can be done by matching marks. At L3 each pick-up says "This one is red. Find the red bucket." (`colors.this.<colour>`, `CollectView.ts:349-351`), not held.
6. **Help.** L1, L2: each wrong tap says "Look for red. The red things have little dots on them." (`colors.look.<colour>`) and waits 2.2 s; the third lights the next right toy (`CollectView.ts:312`, `CollectView.ts:431-434`). Counts 1 to 4 are said as toys land (`CollectView.ts:393`). The quiet ring points at a right toy after 8 s (shared point 5). Nothing shows why a toy is wrong.
7. **Judging.** L1, L2: right is the bucket's colour; measured, no other colour passes. **L3 is broken for 2 toys in every game** (measured: 2.00 toys a game have no bucket). Picked up, the rules return `{"bin":-1}` for where it goes, and a drop in either bucket is wrong (measured). Read, not run: the pick-up line says "Find the <colour> bucket" for a bucket that is not there (`WoodsShoreViews.ts:397`), and `CollectView.nextPoint` then reads `this.cards[-1].x` (`CollectView.ts:421-429`) inside `refresh()` (`CollectView.ts:346`, `CollectView.ts:352`, `CollectView.ts:445`), which throws. Phaser's frame loop does not ask for the next frame after a thrown callback (`node_modules/phaser/src/dom/RequestAnimationFrame.js:89-95`), so the game most likely freezes. Not checked in a browser. harvest-walk and shape-walk have no such strays (measured: 0).
8. **Levels.** L1 primary colours, L2 secondary, both 4 to find among 4. L3 two buckets and sorting. Up after 4 of 5 baskets right first time; with one basket a game at L1 that takes at least four plays.
9. **Too hard for 3 to 4?** L1 no. L3 needs two steps for each toy and, as built, stops working.
10. **Praise.** Each toy flies to the bucket with a pop and its count is said; shared praise at the end; closing line `shore.color-hunt.done`. No praise line between toys.
11. **Verdict: `judge`.**
    - L3: give every toy a bucket, or let a toy with no bucket be put back down, and make `nextPoint` safe when there is no bucket (S).
    - Do not ring the answer after 8 quiet seconds, or count it as help (S).
    - On a wrong toy say its own colour ("That one is blue. We want red."), as shape-walk does for shapes (S).

### gelt-hunt

Rules `src/core/activities/finds/holiday.ts` (with `finds/collect.ts`). View `src/scenes/activities/FindsViews.ts` (with `CollectView.ts`).

1. **Ask.** "Chocolate coins are hiding on Window Street! Find them and count them into the pouch." (`hanukkah.gelt-hunt.intro`, `FindsViews.ts:137`). She taps coins.
2. **Answers on screen.** Measured: L1 6 things, 5 coins and 1 dreidel. L2 10: 8 coins (3 half hidden) and 2 dreidels. L3 14: 12 coins (5 half hidden) and 2 dreidels (`holiday.ts:55-59`).
3. **After a wrong try.** A dreidel stays and says "That's a dreidel. Look for the shiny gold coins!" (`FindsViews.ts:138`). Tapping every thing in turn finishes with at most 1, 2, 2 wrong taps (reasoned from the counts).
4. **Know-nothing finish.** (a) Same thing: 0 of 300. (b) Random: mean 7.2 / 13.6 / 18.5 taps, worst 15 / 27 / 32 (measured). (c) Fast: opening held, asked once. Random play is almost as good as knowing: 5 of 6 things are right.
5. **Listening.** Asked once, in the opening, held. The pouch shows a dot for each coin wanted (`FindsViews.ts:134-136`).
6. **Help.** The hint line names what she tapped and what to look for; third wrong lights a coin. Measured: the wrong count carries across the whole game (one pouch), so the third dreidel tap of a game lights a coin and so does every one after.
7. **Judging.** Coins right, dreidels wrong. Taught: counting to 5, 8, 12. **Not checked by the game:** the count is said for her as each coin lands (`CollectView.ts:393`) and the pouch closes itself when full. She never says how many.
8. **Levels.** More coins, some half hidden. One round a game, so moving up takes four clean games.
9. **Too hard for 3 to 4?** No. Counting to 12 at L3 is narrated, not asked.
10. **Praise.** Count said per coin; shared end praise; closing fact `hanukkah.gelt-hunt.done`.
11. **Verdict: `choices`.**
    - Too few wrong things: at L1 one in six. Add more things that are not coins as the levels rise (S).
    - Ask the count at the end ("How many coins?", pick the number) so the counting is checked (M).

### harvest-walk

Rules `src/core/activities/finds/holiday.ts` (with `finds/collect.ts`). View `src/scenes/activities/FindsViews.ts` (with `CollectView.ts`).

1. **Ask.** L1: "Find the fruit, like apples and bananas!" (`kwanzaa.harvest-walk.ask.fruit`); tap each fruit. L2, L3: pick each thing up and tap the basket it goes in (`kwanzaa.harvest-walk.sort`).
2. **Answers on screen.** Measured: L1 7 things, 5 fruit, 2 vegetables. L2 8 things (4 fruit, 4 vegetables), 2 baskets. L3 9 things (3 fruit, 3 vegetables, 3 grain), 3 baskets (`holiday.ts:87-92`).
3. **After a wrong try.** L1: the vegetable stays; every thing in turn finishes with at most 2 wrong. L2: a wrong basket leaves the thing in hand and the other basket is the answer, so each thing is a coin flip settled on the second tap. Measured, each in turn: L2 20 taps, 4 wrong; L3 27 taps, 9 wrong.
4. **Know-nothing finish.** (a) Same thing: 0 of 300. (b) Random: L1 mean 9.5 taps (worst 26); L2 56.3 taps, 7.6 wrong (worst 112); L3 77.8 taps, 17.0 wrong (worst 219) (measured; most of those taps are picking things up again). (c) Fast: opening held.
5. **Listening.** Opening held. Baskets show an apple, a carrot, wheat (`FindsViews.ts:220-224`).
6. **Help.** L1 wrong: "Look again. Fruit is sweet, like apples and bananas." then the third lights a fruit. L2, L3: **the answer is said before she chooses.** Picking a thing up says "That's a fruit! It goes in the basket with the apple." (`FindsViews.ts:227`, said at `CollectView.ts:349-351`). The quiet ring also points at the right basket after 8 s (shared point 5).
7. **Judging.** Right kind in the right basket; measured, no thing lacks a basket. Taught: fruit, vegetable, grain. At L2 and L3 the game tells her the kind and the basket, so it checks listening and matching a picture, not sorting. Also read: at L2 and L3 the ask is still "Find the fruit" (`FindsViews.ts:226`), though it is not said there because sort levels say no ask (`CollectView.ts:173-175`).
8. **Levels.** L1 one kind among another; L2 two kinds; L3 three. Rounds are baskets, so L2 and L3 give two or three rounds a game.
9. **Too hard for 3 to 4?** L1 no. "Grain" at L3 is a hard idea, but the game says the answer.
10. **Praise.** A pop as each lands; "Yes!" style line when a basket fills (`CollectView.ts:405-408`); closing fact `kwanzaa.harvest-walk.done`. No count is said (no `count` in the spec).
11. **Verdict: `judge`.**
    - On pick-up say only the name ("An apple!"); keep "That's a fruit, it goes with the apple" for after a wrong basket (S).
    - Do not ring the answer after 8 quiet seconds (S).

### ornament-hunt

Rules `src/core/activities/finds/holiday.ts` (with `finds/collect.ts`). View `src/scenes/activities/FindsViews.ts` (with `CollectView.ts`).

1. **Ask.** "Find the red ornaments for the basket!" (`christmas.ornament-hunt.ask.<colour>`); at L3 a number is said after it ("three" or "four", `FindsViews.ts:83`). She taps ornaments.
2. **Answers on screen.** Measured: L1 7 ornaments, 5 of the asked colour, 2 others. L2 10: two colours asked one after the other, 4 each, 2 others. L3 10: 9 of the two asked colours but only 7 wanted (3 and 4, one spare of each), 1 other (`holiday.ts:20-25`).
3. **After a wrong try.** Stays, stays tappable. Each in turn finishes in one pass a basket: L1 at most 7 taps; L2 and L3 at most two passes (reasoned; the probe's "in turn" run tapped the right ones first and is not used here).
4. **Know-nothing finish.** (a) Same thing: 0 of 300. (b) Random: mean 9.5 / 24.3 / 15.7 taps, worst 26 / 57 / 38 (measured). (c) Fast: the second basket's ask (L2, L3) is not held.
5. **Listening.** First ask held in the opening. Second basket: a "Yes!" line then the new ask, said in a chain that a tap cuts (`CollectView.ts:405-408`). The basket wears the colour it wants (`FindsViews.ts:76-81`).
6. **Help.** Wrong: "Hmm, look again. Red, like a strawberry." (`christmas.tree.again.<colour>`, `FindsViews.ts:84`), 2.2 s wait, third lights a right ornament. Measured: the wrong count starts again with each basket.
7. **Judging.** Right colour only. **L3 claims to teach "stop at the number" and does not check it.** Measured: a child who taps every ornament of the asked colour and never counts makes 0 wrong tries in 300 games; the basket closes itself at the number and 2 spares are left lying. The count is said for her as each lands (`FindsViews.ts:85`).
8. **Levels.** One colour; two colours; two colours with a number. Up after 4 of 5 baskets right first time.
9. **Too hard for 3 to 4?** No.
10. **Praise.** Pop per ornament, the count said at L3, "Yes!" line per basket, closing fact `christmas.ornament-hunt.done`.
11. **Verdict: `judge`.**
    - L3: leave the basket open until she taps it to say "that's enough"; too few or too many is a wrong try with the count said back (M).
    - Hold the second basket's ask with `hear` (S).

### shape-walk

Rules `src/core/activities/finds/walks.ts` (with `finds/collect.ts`). View `src/scenes/activities/WalksViews.ts` (with `CollectView.ts`).

1. **Ask.** "Find the round things. A circle!" (`woods.shape-walk.find.<shape>`); she taps things with the shape on the sign. L3: carry each thing to the sign with its shape.
2. **Answers on screen.** Measured: L1 6 things, 3 right (circle or square), 3 wrong, one of each other shape. L2 the same with triangle or rectangle. L3 6 things, two signs, 3 each (`walks.ts:63-68`).
3. **After a wrong try.** Stays. Each in turn: at most 6 taps, 3 wrong (reasoned). L3: two signs, so each thing is a coin flip settled on the second tap; measured each in turn 15 taps, 3 wrong.
4. **Know-nothing finish.** (a) Same thing: 0 of 300. (b) Random: L1 and L2 mean 8.2 taps, 5.2 wrong, worst 32; L3 37.8 taps, 6.0 wrong, worst 75 (measured). (c) Fast: opening held; asked once.
5. **Listening.** Opening held. The sign shows the shape (`WalksViews.ts:265-274`), so it can be done by matching without the word.
6. **Help.** Wrong at L1, L2: the name of the shape she tapped, then the ask again (`WalksViews.ts:277`). That teaches something: she hears what the wrong thing is. Third wrong lights a right thing. L3 pick-up says the shape's name and "Which sign has that shape?", which does not give the sign away. The quiet ring gives the answer after 8 s (shared point 5).
7. **Judging.** By the thing's kind, so a wrong shape never passes (rules, read at `collect.ts:97-107`). One thing to look at, read from the drawing code and not seen: when "square" is asked at L1 a rectangle is always among the wrong ones (measured: 151 of 300 games ask square, each with circle, rectangle, triangle), and the rectangle "book" is drawn 0.6 x 0.84 beside 0.8 x 0.8 squares (`WalksViews.ts:132-236`). How alike they look was not checked.
8. **Levels.** L1 circle or square; L2 triangle or rectangle; L3 any two of the four shapes, sorting (`walks.ts:63-83`). One round at L1 and L2.
9. **Too hard for 3 to 4?** L1 no. L3 can be square against rectangle, which is hard at 3.
10. **Praise.** Count said per thing at L1, L2 (`WalksViews.ts:278`); pop; closing line `woods.shape-walk.done`.
11. **Verdict: `slow`.**
    - Do not ring the answer after 8 quiet seconds (S).
    - L3: after a wrong sign say why ("A square has four sides the same. This one is longer.") (S).

### wreath-walk

Rules `src/core/activities/finds/holiday.ts` (with `finds/collect.ts`). View `src/scenes/activities/FindsViews.ts` (with `CollectView.ts`).

1. **Ask.** "Let's make a wreath! The dots show how many we need." then "Find pinecones for the wreath!" (`christmas.wreath-walk.intro`, `.ask.pinecone`). L3: "Find ten pinecones. They come in twos, so count by twos!"
2. **Answers on screen.** Measured: L1 4 pinecones, all 4 right, **nothing wrong on screen**. L2 9: 6 pinecones, then 3 holly. L3 5 pairs of pinecones worth 2 each, all right, nothing wrong (`holiday.ts:38-43`).
3. **After a wrong try.** Only L2 has one: holly tapped before the pinecones are done says "Look again. A pinecone is brown and bumpy." and stays.
4. **Know-nothing finish.** (a) Same thing: 0 of 300. (b) Random: L1 exactly 4 taps, L3 exactly 5 taps, no wrong try possible; L2 mean 16.4 taps, 7.4 wrong, worst 35 (measured). (c) Fast: opening held.
5. **Listening.** Opening held. L2's second ask (holly) is not held. The wreath card shows the part and the dots.
6. **Help.** L2 only: hint line, third wrong lights the next part.
7. **Judging.** Taught: counting to 4, to 6 and 3, and by twos to 10. **Not checked:** the count is said for her as each lands (`CollectView.ts:393`, `count: true`) and the wreath closes itself. At L1 and L3 there is no way to be wrong.
8. **Levels.** As row 2. A level with no wrong answer is always "right first time", so L1 moves up after four games whatever she knows.
9. **Too hard for 3 to 4?** No. Counting by twos (L3) is beyond 3 to 4, but it is only heard.
10. **Praise.** The count per thing, pop, "Yes!" between parts at L2, closing fact `christmas.wreath-walk.done`.
11. **Verdict: `choices`.**
    - Put things that are not wanted on the field at every level (S).
    - Ask the number at the end, or let her stop the wreath herself, so a count is checked (M).

---

## The other hunts and walks

### scavenger-list

Rules `src/core/activities/finds/walks.ts` (`ScavengerHunt`, `walks.ts:260-317`). View `src/scenes/activities/WalksViews.ts` (`ScavengerListView`, `WalksViews.ts:547-702`).

1. **Ask.** "Here is our picture list! Find each thing on it and tap it." (`woods.scavenger-list.intro`). A card shows the pictures. At L2 and L3 buttons walk to other places.
2. **Answers on screen.** Measured: L1 one place, 5 things, **4 on the list** (one wrong thing). L2 two places, 5 things each, 2 on the list in each. L3 four places, 5 each, 6 on the list (2, 2, 1, 1) (`walks.ts:245-250`).
3. **After a wrong try.** Stays; "That one is not on our list. Look at the pictures." (`WalksViews.ts:680`). Every thing in every place in turn finishes: mean 4.8 taps (worst 5) at L1, 9.9 (worst 11) at L2, 21.4 (worst 23) at L3 (measured).
4. **Know-nothing finish.** (a) Same thing: 0 of 300. (b) Random over the things and place buttons: mean 6.2 / 25.4 / 80.9 taps, 2.2 / 16.1 / 40.3 wrong (measured). (c) Fast: opening held (`start()`, 12 s at most, `WalksViews.ts:584-587`).
5. **Listening.** The list is a picture, so nothing depends on a later line. At L3 the list hides after 9 s and a tap on it shows it for 3 s (`WalksViews.ts:544-545`, `WalksViews.ts:586`).
6. **Help.** Wrong: the line above, 2.2 s wait. Measured: the wrong count starts again after every find, so the lit answer comes only after three wrong taps in a row. The quiet ring points at a listed thing, or at the place button to walk to, after 8 s (shared point 5, `WalksViews.ts:651-659`).
7. **Judging.** On the list or not. Nothing wrong passes (rules, read at `walks.ts:301-307`).
8. **Levels.** More places; at L3 the list is held in memory. Each find is a round, so one L1 game (4 finds) can move her up.
9. **Too hard for 3 to 4?** L1 and L2 no. L3 yes: six things to remember across four screens.
10. **Praise.** Each find: pop, a tick on the list, "An acorn! Tick it off." (`woods.scavenger-list.found.<thing>`). Closing line `woods.scavenger-list.done`.
11. **Verdict: `choices`.**
    - L1 has one wrong thing in five: show 7 or 8 things for a list of 4 (S).
    - Do not ring the answer after 8 quiet seconds (S).
    - L3: let the list stay up for a child who keeps tapping it (S).

### treasure-map

Rules `src/core/activities/finds/walks.ts` (`TreasureHunt`, `walks.ts:375-447`). View `src/scenes/activities/WalksViews.ts` (`TreasureMapView`, `WalksViews.ts:727-904`).

1. **Ask.** "There's treasure buried on the shore!" "Look at the map. The X shows where to dig." then the step, "Go to the boat." (`shore.treasure-map.*`, `WalksViews.ts:766-768`). She taps a mound of sand.
2. **Answers on screen.** Measured: L1 4 mounds on a screen, **one dig finishes the game**, always on the first screen. L2 4 a screen, two digs, the second on the other screen in 175 of 300 games. L3 8 a screen (left and right of each landmark), two digs, no map: spoken clues and a hand picture (`walks.ts:347-354`).
3. **After a wrong try.** The mound stays and can be dug again (`walks.ts:431-438`). Every mound in turn finishes: mean 2.6 taps (worst 4) at L1, 7.7 (worst 13) at L2, 13.4 (worst 24) at L3 (measured).
4. **Know-nothing finish.** (a) Same mound: finishes 70 of 300 games at L1 **in one tap** (one in four), 0 at L2 and L3 (measured). (b) Random over mounds and the other-screen button: mean 10.0 / 21.2 / 40.7 taps, p95 38 / 57 / 106 (measured; the long tail is walking to the wrong screen). (c) Fast: opening held (12 s at most). After the first dig the next clue is said in a chain a tap can cut (`WalksViews.ts:898-901`).
5. **Listening.** L1, L2: the map card shows an X by a landmark (`WalksViews.ts:807-841`), so no line is needed. L3: the clue is spoken ("Go to the crab." "Dig on the left side.") with a landmark and hand picture (`WalksViews.ts:842-847`); the second clue is not held.
6. **Help.** Wrong: "Nothing here. Let's check the clue." and the step again (`WalksViews.ts:879`); third wrong lights the mound or the place button. The quiet ring gives the mound after 8 s (shared point 5).
7. **Judging.** The step's mound only (`walks.ts:426-438`).
8. **Levels.** As row 2. Each dig is a round.
9. **Too hard for 3 to 4?** L1 no. L3 yes: left and right, two spoken steps, 8 mounds.
10. **Praise.** A note in the hole and the next clue; at the end a chest pops up; closing line `shore.treasure-map.done`.
11. **Verdict: `choices`.**
    - L1 is one tap among four: play three maps in a row before the star (M).
    - Do not ring the answer after 8 quiet seconds (S).
    - Hold the second clue with `hear` (S).

### look-find

Rules `src/core/activities/letters/look-find.ts`. View `src/scenes/activities/letters/LookFindView.ts`. Levels `content/letters/levels.json:440-455`.

1. **Ask.** "Look at the busy meadow! I will name a thing. Tap it when you find it." "Can you find the ladybug?" (`letters.lookfind.intro`, `.ask`, `words.<name>`, `LookFindView.ts:42-49`). She taps one thing in the meadow.
2. **Answers on screen.** Measured: 4 things (96 px) at L1, 6 (80 px) at L2, 8 (80 px, with look-alike pairs) at L3. Every thing is asked once, in a shuffled order (`look-find.ts:83-86`). A found thing fades and stops taking taps (`LookFindView.ts:136-137`), so the choices fall by one each time.
3. **After a wrong try.** Stays. Unfound things in turn finishes: mean 7.0 / 13.5 / 21.9 taps, worst 10 / 21 / 33 (measured).
4. **Know-nothing finish.** (a) Same thing: 0 of 300. (b) Random among the unfound: mean 10.2 / 21.4 / 36.8 taps, worst 25 / 50 / 101 (measured). (c) Fast: see row 5.
5. **Listening.** **Only the first thing is ever asked for.** After a right find the view says "You found it! It goes on your list." and sets the next ask as text only (`LookFindView.ts:147-148`); the next name is not spoken. Nothing on screen marks which thing is wanted: the checklist shows every thing, ticked when found (`LookFindView.ts:72-88`). She hears the next name only by tapping the checklist (`LookFindView.ts:85-87`) or by getting it wrong (row 6). Measured: a child who knows every word, hears the first ask and has to guess the rest finishes with no wrong tap in 16.7% of games at L1, 0.9% at L2, 0.04% at L3.
6. **Help.** Wrong: "Not that one. Listen again, and look closely." and then the word (`LookFindView.ts:125`). So the first wrong tap is how she learns what to find. Third wrong lights the thing. Measured: the whole game is one round (`look-find.ts:107-109`), so the wrong count never starts again: after three wrong taps in a game, every later wrong tap lights the answer. No quiet ring (world `letters`).
7. **Judging.** The asked thing only (`look-find.ts:101-110`).
8. **Levels.** More things, smaller, look-alikes at L3. One round a game, and it counts as "right first time" only with no wrong tap, so as built almost no game at L2 or L3 can count toward moving up unless she taps the checklist before every find.
9. **Too hard for 3 to 4?** As built, yes: she is not told what to find. With the ask spoken, L1 is fine.
10. **Praise.** Pop, a tick on the list, "You found it! It goes on your list." each time (does not vary); closing line `letters.lookfind.done`.
11. **Verdict: `slow`.** One small fix, but the biggest fault in this family.
    - After each find, say the next ask and hold it with `hear` (S).
    - Make each ask its own round, so the wrong count starts again and the level can move (S).

### shape-hunt

Rules `src/core/activities/numbers/shop.ts` (`ShapeHunt`, `shop.ts:83-118`). View `src/scenes/activities/numbers/ShapeHuntView.ts`. Levels `content/numbers/levels.json:68`.

1. **Ask.** "I will name a shape. Tap the thing with that shape." "Can you find this shape? Triangle." (`cove.shape-hunt.intro`, `.ask`, `numbers.shape.<shape>`, `ShapeHuntView.ts:30-33`). She taps one thing on the shelf.
2. **Answers on screen.** Measured: L1 3 things, 4 rounds, from circle, square, triangle. L2 4 things, 4 rounds, 5 shapes. L3 4 things, 5 rounds, 8 shapes, turned. Exactly one right thing in every round (0 of 3,900 rounds otherwise).
3. **After a wrong try.** Stays; round unchanged (measured). Each in turn: mean 8.1 / 10.2 / 12.5 taps, worst 12 / 15 / 19 (measured).
4. **Know-nothing finish.** (a) Same first thing every round: 3, 1, 0 of 300 games (luck). (b) Random: mean 11.9 / 16.0 / 19.8 taps, worst 42 / 47 / 47 (measured). (c) Fast: rounds 2 on are open to taps before and while the question is said (row 5).
5. **Listening.** Round 1 is held in the opening. Later rounds say the ask with `sayChain` after taps are open again (`ShapeHuntView.ts:63`, `ShapeHuntView.ts:92-96`). The sign shows the wanted shape's outline at every level (`ShapeHuntView.ts:47-49`), so the game can be done by matching the outline without knowing the name.
6. **Help.** Wrong: "Look again. Here is a clue." then a line that teaches, such as "A triangle has three sides and three corners." (`ShapeHuntView.ts:72-78`, `numbers.shape.hint.<shape>`). Third wrong lights the answer. After a right tap the shape's name is said again (`ShapeHuntView.ts:87`). The quiet ring gives the answer after 8 s (shared point 5, `ShapeHuntView.ts:60`).
7. **Judging.** The target shape only. Measured: a wrong shape was accepted 0 of 4,500 times at L3 (the "circle for a triangle" fault is not in this game).
8. **Levels.** More shapes, a fourth thing, shapes turned at L3. Up after 4 of 5 rounds right first time, so one clean L1 game moves her up.
9. **Too hard for 3 to 4?** L1 no. L3 (oval, diamond, turned) is hard at 3.
10. **Praise.** A tick, the shape's name, then a "Yes!" line; closing line `cove.shape-hunt.done`.
11. **Verdict: `slow`.**
    - Ask each round with `hear` (S).
    - Do not ring the answer after 8 quiet seconds (S).
    - At L2 and L3 leave the outline off the sign until the first wrong try, so the name is what is tested (S).

---

## The holiday games

### presents

Rules `src/core/activities/presents.ts`. View `src/scenes/activities/PresentsView.ts`.

1. **Ask.** Easy: "Find the present with the same paper as the one on the table." Hard: "Find the twin present. Same paper and same bow!" (`christmas.presents.intro`, `.intro-hard`, `PresentsView.ts:28-30`). She taps one present.
2. **Answers on screen.** Measured: Easy and Play 3 presents, 3 rounds. Hard 4 presents, 4 rounds, with decoys that share the paper and differ in the bow (`presents.ts:21-24`, `presents.ts:58-68`).
3. **After a wrong try.** Stays. Each in turn: mean 6.0 taps (worst 9) Easy, 10.1 (worst 15) Hard (measured).
4. **Know-nothing finish.** (a) Same first present: 11 of 300 Easy (luck), 0 Hard. (b) Random: mean 9.2 / 16.0 taps, worst 25 / 39 (measured). (c) Fast: the task is the same every round and is said once, in the opening, which is held.
5. **Listening.** Said once and held. The present to match sits on the table every round, so the question is pictured.
6. **Help.** Wrong: the hint says which part was wrong, "Close! Look at the paper color." or "Close! The paper matches. Now look at the bow." (`PresentsView.ts:63-64`). Third wrong lights the twin. No quiet ring (world `christmas`).
7. **Judging.** The twin only (`presents.ts:82-93`). Taught: matching a pattern, then two things at once. Checked.
8. **Levels.** Easy to Hard as row 2. Up after 4 of 5 rounds right first time: about two clean Easy games.
9. **Too hard for 3 to 4?** No. Tap zones are 170 px (`PresentsView.ts:51`).
10. **Praise.** The twin hops beside its match and both slide under the tree; a "Yes!" line; closing fact `christmas.presents.done`.
11. **Verdict: `good`.**
    - Optional: three choices at Easy is thin; a fourth after her first clean game would help (S).

### harvest

Rules `src/core/activities/harvest.ts`. View `src/scenes/activities/HarvestView.ts`.

1. **Ask.** "Let's count the harvest on the mat! Count, then tap the number." then "How many ears of corn?" or "How many pieces of fruit?" (`kwanzaa.harvest.*`, `HarvestView.ts:52-55`). She taps a number card.
2. **Answers on screen.** Measured: Easy and Play 3 cards, 1 to 5 things, a row of dots under each number. Hard 4 cards, 3 to 8 things mixed with 2 to 4 of the other kind, no dots. 3 rounds (`harvest.ts:19-22`).
3. **After a wrong try.** Stays. Each in turn: mean 6.1 taps (worst 9) Easy, 7.5 (worst 11) Hard (measured).
4. **Know-nothing finish.** (a) Same first card: 0 and 1 of 300. (b) Random: mean 8.8 / 11.9 taps, worst 29 / 51 (measured). (c) Fast: rounds 2 and 3 open to taps 0.7 s **before** their question starts (`HarvestView.ts:116-122`).
5. **Listening.** Round 1 held. Rounds 2 and 3 said with `say`, not held. The thing to count is pictured in a note (`HarvestView.ts:81`), so "corn or fruit" needs no words.
6. **Help.** First and second wrong: "Let's count together. Touch each one." (touching does nothing: the crops take no taps, `HarvestView.ts:94` is the only tap zone made). Third wrong: **the guide counts aloud, each thing hops as its number is said, then the number lights** (`HarvestView.ts:126-137`). That is real teaching, but it comes only on the third try. The quiet ring gives the answer after 8 s with no counting (shared point 5, `HarvestView.ts:98`).
7. **Judging.** The right number only (`harvest.ts:67-73`). Taught: counting to 5, then to 8 while leaving out the other kind. Checked.
8. **Levels.** Easy to Hard is a big step: no dots, a fourth card, numbers to 8, and things to leave out, all at once. Up after 4 of 5 rounds right first time.
9. **Too hard for 3 to 4?** Easy no (the dots let her match without reading the numeral). Hard needs numerals to 8.
10. **Praise.** The card grows, the number lands in the note, a "Yes!" line; closing fact `kwanzaa.harvest.done`.
11. **Verdict: `slow`.**
    - Ask rounds 2 and 3 with `hear`, and not 0.7 s after the cards open (S).
    - Count aloud on the first wrong try, not the third; the 8-second ring should start the count-along instead of pointing at the number (S).
    - A middle step between Easy and Hard: numbers to 5 with no dots (M).

### kinara

Rules `src/core/activities/kinara.ts`. View `src/scenes/activities/KinaraView.ts`.

1. **Ask.** Easy: "Let's light the kinara, one candle for each day of Kwanzaa! Tap the glowing candle." Hard: "...The black candle in the middle comes first." (`kwanzaa.kinara.intro`, `.intro-hard`, `KinaraView.ts:54-56`). She taps candles, seven in all.
2. **Answers on screen.** 7 candles, one right at a time, in the order middle, then the three on the left from the outside in, then the three on the right (`kinara.ts:24`). Lit candles ignore taps.
3. **After a wrong try.** Stays. A left-to-right sweep over the unlit candles finishes in 13 taps, 6 wrong (measured).
4. **Know-nothing finish.** (a) One candle only: cannot finish (reasoned: seven different candles are needed). (b) Random over all seven: mean 47.1 taps, 19.6 wrong; over the unlit only: 27.1 taps (measured). (c) Fast: after a right candle taps are locked for only 0.7 s (`KinaraView.ts:113-115`).
5. **Listening.** The opening is held. After each candle the day's line is said, for example "Day two is Kujichagulia. Self-determination: we decide for ourselves who we are." (`kwanzaa.kinara.day<n>`), with `say`, not held (`KinaraView.ts:113`); the next tap cuts it. **In Easy a pulsing halo sits on the next candle the whole time** (`KinaraView.ts:47-50`, `KinaraView.ts:84`), so the game is "tap the glow" seven times.
6. **Help.** Wrong: "The black candle in the middle goes first. Then we go from left to right." (`KinaraView.ts:92`). Third wrong on one candle lights it. The count starts again with each candle.
7. **Judging.** The order is checked (`kinara.ts:63-69`). Taught: the order, and the seven principles. In Easy the order is shown, not asked. The principles are heard only if she waits. The games menu says "and count them" (`content/lines/games.json:330`); **no number is said or asked anywhere in the view**. Whether the lighting order matches `docs/sources.md` was not checked.
8. **Levels.** Easy shows the next candle; Hard does not (measured). Each candle is a round, so seven "right first time" rounds in one Easy game move her to Hard at once, where nothing shows the order.
9. **Too hard for 3 to 4?** Easy no. Hard is a seven-step order to remember from one spoken line. The principle lines are long words for a 3 year old.
10. **Praise.** A flame grows and flickers, the day's line; closing fact `kwanzaa.kinara.done`. No "Yes!" line.
11. **Verdict: `rework`.** Easy teaches nothing that is checked, the day lines are cut off, and the promised counting is missing.
    - Hold each day's line (or its first half) before the next tap counts (S).
    - Easy: show the glow only after a wrong try or a wait, and count "one... seven" as the candles light (S).
    - Do not move to Hard on one glow-led game: count an Easy candle as a clean round only when the glow was off (S).

### menorah

Rules `src/core/hanukkah/menorah.ts`. View `src/scenes/activities/MenorahView.ts`.

1. **Ask.** Easy: "Night two! Two candles tonight, and the shamash." "First, tap the tall helper candle in the middle." then tap each candle to light it. Hard: "Put tonight's candles in, starting on the right. Then light the shamash." then light them from the left (`hanukkah.menorah.*`, `MenorahView.ts:96-110`).
2. **Answers on screen.** 8 holders and the shamash, each 76 x 200 px (`MenorahView.ts:70-74`). Measured: Easy and Play are nights 1, 2, 3 with the candles already in; Hard is two nights from 4 to 8 and she places them (`menorah.ts:47-52`).
3. **After a wrong try.** Nothing changes. The hint is the same line every time (measured: `from-right` five times running). **No wait, no lit answer** (shared point 1).
4. **Know-nothing finish.** (a) One holder 200 times: never finishes (measured). (b) Random over the nine spots: Easy mean 66.5 taps, 49.5 wrong; Hard 232.5 taps, 129.1 wrong (measured). With no wait, that is fast mashing through about 130 "oops" sounds. A right-to-left, shamash, left-to-right sweep finishes Hard in 34 taps, 8 wrong (measured). (c) Fast: opening held (12 s at most); each later night's line is not.
5. **Listening.** Night lines and step lines said with `sayThen` and `instruct`, not held after the first. Dots by the menorah show the night (`MenorahView.ts:64`, `MenorahView.ts:159`). In Easy a glow sits behind the shamash until it is lit (`MenorahView.ts:161-163`).
6. **Help.** Each wrong tap says a line that explains the rule: "First the shamash, the tall helper candle in the middle.", "Candles go in from the right. Try the empty spot on the right.", "Light the newest candle first. That's the one on the left.", "There's no candle there tonight." (`hanukkah.menorah.hint.*`). Good lines, but the next tap cuts them and nothing is ever pointed at.
7. **Judging.** Easy: shamash first, then tonight's candles in any order; the order is not checked (measured). Hard: placing from the right and lighting from the left are both checked (`menorah.ts:114-144`). Taught: one more candle each night, and the count. The count is said for her as each candle goes in or lights (`MenorahView.ts:128-147`); placing stops by itself at tonight's number, so "how many tonight" is never her decision. Play is the Easy game.
8. **Levels.** Easy to Hard: bigger nights, placing, both orders. One round a game (`react` ends a round only at the end), so moving up takes four clean games; it never moves down (shared point 6).
9. **Too hard for 3 to 4?** Easy no. Hard yes: up to 17 right taps a night under two order rules, right-to-left then left-to-right.
10. **Praise.** A pop and the count per candle; "All lit! Each night of Hanukkah we add one more candle."; closing fact `hanukkah.menorah.done`.
11. **Verdict: `slow`.**
    - Put the game on the shared wait and show rules: wait while the hint is said, point at the next spot on the third wrong try (M, shared with dreidel, latkes and the window).
    - Hard: let her say "that's all for tonight" (tap the shamash) so the count is hers; one candle short or over is a wrong try (M).

### dreidel

Rules `src/core/hanukkah/dreidel.ts`. View `src/scenes/activities/DreidelView.ts`.

1. **Ask.** "This is a dreidel. Tap it to spin! Then do what its letter says." (`hanukkah.dreidel.start`). After a spin the letter is named and, in Easy, the answer is said: "Gimel means you take the whole pot! Tap the full hand." (`DreidelView.ts:107-108`). Hard says only "What does that letter mean? Tap a picture." She taps a picture card.
2. **Answers on screen.** Measured: Easy and Play **2 cards**, 4 spins. Hard 4 cards, 6 spins (`dreidel.ts:82-107`).
3. **After a wrong try.** The card stays. No wait, no lit answer (shared point 1). With two cards the other one is right.
4. **Know-nothing finish.** (a) Only ever the first card: finishes 20 of 300 Easy games with no wrong tap; the right card is in the first slot on 597 of 1,200 spins (measured: a coin flip). Hard 1 of 300. (b) Random over cards and the dreidel: mean 15.6 taps, 3.8 wrong Easy; 36.4 taps, 18.3 wrong Hard (measured). Cards left to right: 10.0 taps (worst 12) Easy, 20.7 (worst 28) Hard. (c) Fast: the cards appear as the letter's name starts (`DreidelView.ts:109`), so a tap lands before the meaning is said.
5. **Listening.** Not held after the opening. The letter shows on the dreidel; the cards are pictures of hands and coins.
6. **Help.** Each wrong tap says the meaning line, which names the card to tap, in Easy and in Hard (`DreidelView.ts:114-115`). So in Hard the first wrong tap gives the answer in words. Nothing is lit.
7. **Judging.** The card for the letter only (`dreidel.ts:110-123`). Taught: what the four letters mean. Easy tells her each time, so it checks listening to "tap the full hand", not the letters. Play is the Easy game.
8. **Levels.** Easy to Hard: two cards and the answer said, to four cards and the letter alone. One round a game; never moves down.
9. **Too hard for 3 to 4?** Easy no. Hard asks her to remember four Hebrew letters and four rules from earlier games.
10. **Praise.** The coins move, "That's right! Spin again!" or "Yes! Spin the dreidel again!" (two lines); closing fact `hanukkah.dreidel.miracle`.
11. **Verdict: `choices`.**
    - Easy: show all four cards; keep the spoken meaning (S).
    - Hold the name and the meaning before the cards take a tap (`hear`), and add the shared wait and show rules (S for the hold; the shared rules are the M under menorah).
    - A middle level: four cards, the meaning said without "tap the full hand" (S).

### latkes

Rules `src/core/hanukkah/latkes.ts`. View `src/scenes/activities/LatkesView.ts`.

1. **Ask.** "Hot oil is only for grown-ups. We're pretending, so it's safe!" "Let's make latkes, crispy potato pancakes! Tap the potato to grate it." (`LatkesView.ts:87-89`). Then each step is said as it comes: stir the bowl, scoop with the spoon, flip each latke when it turns golden, pick a topping.
2. **Answers on screen.** Five tools (potato, bowl, spoon, two toppings) and the latkes in the pan. Measured: Easy 3 latkes, 11 right taps; Hard 5 latkes, 15 right taps (`latkes.ts:27-37`).
3. **After a wrong try.** Nothing changes; the hint says the step again ("Stir the bowl next."). No wait, no lit answer.
4. **Know-nothing finish.** (a) One thing only: cannot finish (read: five different things in order, `latkes.ts:58-115`). (b) Random, a tap every 0.6 s: mean 57.8 taps Easy, 79.4 Hard; every thing in turn 28 and 34 taps (measured). (c) Fast: step lines are not held.
5. **Listening.** Step lines said with `instruct` as each step starts (`LatkesView.ts:188-191`). **In Easy a glow sits behind the next tool at every step** (`LatkesView.ts:175-186`), so Easy is "tap the glow".
6. **Help.** A spoken reminder of the step. "Not yet! Wait until it turns golden." for an early flip.
7. **Judging.** The steps in order; a latke flips only when golden, about 2.5 s after it lands (`latkes.ts:29`, `latkes.ts:99-107`); either topping is right (`latkes.ts:110-115`). Taught: the order of a recipe and waiting. The games menu says "then count them as they cook" (`content/lines/games.json:325`); **no count is said or asked**. Play is the Easy game.
8. **Levels.** Easy 3 latkes with the glow; Hard 5 with none. One round a game; never moves down.
9. **Too hard for 3 to 4?** Easy no. Hard is a five-step order with a wait; a wrong tap gives only words.
10. **Praise.** The potato shrinks, the bowl rocks, latkes flip, a dollop lands on each; closing fact `hanukkah.latkes.done`. No "Yes!" line during the game.
11. **Verdict: `rework`.** It promises counting and has none; Easy is follow-the-glow.
    - Count the latkes aloud as they go in the pan and as they flip ("one, two, three") (S).
    - Easy: show the glow only after a wrong tap or a wait (S).
    - Shared wait and show rules (the M under menorah).

### hanukkah-coloring

Rules `src/core/hanukkah/coloring.ts`. View `src/scenes/activities/HanukkahColoringView.ts`. No right answer: rows 1, 9, 10 and a verdict.

1. **Ask.** "Pick a crayon, then tap the picture to color it." (`hanukkah.coloring.start`, `HanukkahColoringView.ts:47-49`). Free colouring: any colour on any part is right (`coloring.ts:142-175`). Easy is a dreidel and a coin, 6 parts; Hard a menorah, 12 parts (`coloring.ts:53-109`). The only "wrong" is a tap outside every part, which says "Tap inside the picture to color it." (`HanukkahColoringView.ts:69-73`).
9. **Too hard for 3 to 4?** No. Size of the smallest part on the 12-part menorah: not checked (it needs the drawing looked at).
10. **Praise.** The part fills. At the end the shared praise and "What a beautiful picture! You can keep coloring if you like." Read, not measured: only a part's first colour counts and the page is done when every part has one (`coloring.ts:163-175`), so tapping one part over and over cannot finish. Also read: a tap outside the picture is a wrong try (`coloring.ts:163-167`), so one stray tap stops the game counting as clean for moving from Easy to Hard.
11. **Verdict: `good`.**
    - Optional: a tap outside the picture should say nothing rather than a soft "wrong" sound, since nothing here is wrong (S).

### trim-tree

Rules `src/core/activities/maker/board.ts`, goals `src/core/activities/maker/levels.ts:66-73`. View `src/scenes/activities/maker/TrimTreeView.ts` (with `maker/DecorateEngine.ts`). No right answer: rows 1, 9, 10 and a verdict.

1. **Ask.** "Let's trim the big tree! Drag pieces from the tray onto the branches." (`maker.tree.intro`). Read: the engine also places by tap on the tray, then tap on the tree (`maker/DecorateEngine.ts:255-309`). L2 adds two spoken wishes: "Can you put the star on the very top of the tree?" and "Now put a red ornament down near the bottom." L3: "Make a pattern along a garland: one color, then another, then the first again." **The wishes are not needed:** any five pieces wake the green button and the star is given (`board.ts:38`, `board.ts:77-79`, `board.ts:206-209`; the file's own note says goals are "never needed for the star", `board.ts:7-8`). A wish that is met gets "You did it, just like I asked!" (`maker/DecorateEngine.ts:480-490`). Nothing is recorded as a round (`maker/DecorateEngine.ts:472`), so playing never moves the level; only the child's band or the Easy and Hard buttons do.
9. **Too hard for 3 to 4?** No. Tray cards are 96 px, the done button 88 px (`maker/layout.ts:23-24`). The L3 garland pattern is hard at 3, but it is optional.
10. **Praise.** A sparkle and a "Yes!" line when a wish is met; "That looks wonderful! Tap the green done button when you're finished." at five pieces; closing line `maker.tree.done`.
11. **Verdict: `good`** as free play.
    - If "top", "bottom" and "pattern" are meant to be taught: at L2 and L3 hold the done button until the wish is met, with a helper after a wait (M).

### gingerbread

Rules `src/core/activities/maker/steps.ts` (`ShapeBuild`, `steps.ts:23-46`) and `maker/board.ts`. View `src/scenes/activities/maker/GingerbreadView.ts` (with `maker/DecorateEngine.ts`).

1. **Ask.** L1: "Let's decorate the gingerbread house! Drag sweets onto the walls and the roof." Free play. L2, L3: build first. "First the walls. Tap the square." "Now the roof. Tap the triangle, the shape with three sides." "Now the door. Tap the tall rectangle." (`maker.house.ask.*`, `GingerbreadView.ts:15-19`). She taps one of four shape buttons, then decorates.
2. **Answers on screen.** L1 none. L2, L3: 4 shapes (square, triangle, rectangle, and a circle that is never wanted), 100 px buttons, 3 steps (`steps.ts:19-21`).
3. **After a wrong try.** Stays. A used shape is only faded (`GingerbreadView.ts:104`) and still takes taps: measured, the square tapped again after it is used counts as a wrong try. Each in turn: mean 7.5 taps, worst 9 (measured).
4. **Know-nothing finish.** (a) Same shape: 0 of 300. (b) Random: mean 11.8 taps, 8.8 wrong, worst 33 (measured). (c) Fast: steps 2 and 3 are said with `say`, not held (`GingerbreadView.ts:106-107`).
5. **Listening.** First step in the opening, held. The house is drawn as a dotted outline of a square with a triangle on top (`maker/stages.ts:49-53`), so walls and roof are pictured; the door is not.
6. **Help.** Wrong: a line that teaches, "A square has four sides, all the same length. Find the square.", "A triangle has three sides and three corners. Find the triangle.", "A door is a rectangle, taller than it is wide." (`GingerbreadView.ts:20-24`). Third wrong lights the shape. No quiet ring (world `christmas`).
7. **Judging.** The wanted shape only (`steps.ts:41-46`); measured ladder `say, say, show, show`. After the build, decorating is free: any five sweets give the star. L3 shows a picture card of three sweets to copy ("Can you put those sweets on your house too?"); read, not needed for the star (`levels.ts:96-100`, `board.ts:77-79`). Play: same rules.
8. **Levels.** L1 free; L2 build; L3 build and a card to copy. The three build steps are rounds, so L2 and L3 can move. L1 records no round, so play never moves her off L1; and read: three of five steps needing the lit answer at L2 move her down to L1, with no way back up by play.
9. **Too hard for 3 to 4?** No.
10. **Praise.** The wall, roof and door appear as she picks; a "Yes!" line; "The house is built! Now drag sweets onto it."; closing line `maker.house.done` names the shapes again.
11. **Verdict: `good`.**
    - Stop a used shape taking taps, so a second tap on the square is not a wrong try (S).
    - Say steps 2 and 3 with `hear` (S).

### hanukkah-window

Rules `src/core/hanukkah/menorah.ts` (the candle step), `src/core/activities/maker/levels.ts:120-132`, `maker/board.ts`. View `src/scenes/activities/maker/HanukkahWindowView.ts` (with `maker/DecorateEngine.ts`).

1. **Ask.** "Let's make a Hanukkah window! Tap a menorah to stand in the window." She picks a gold or a silver menorah; either is fine (`HanukkahWindowView.ts:111-130`). L1: the candles are already lit and she decorates freely. L2, L3: "It's night three. Put in three candles, then light the shamash." (`maker.window.goal.night.<n>`, `HanukkahWindowView.ts:134-144`), then decorate.
2. **Answers on screen.** L1 no right answer. L2 (nights 2 to 5) and L3 (nights 4 to 8): 8 holders and the shamash, tap zones 64 x 160 px (`maker/layout.ts:58`).
3. **After a wrong try.** Nothing changes; the menorah game's hint lines; **no wait and no lit answer** (`HanukkahWindowView.ts:149`, `HanukkahWindowView.ts:161`, shared point 1). The view sets a target for each next spot (`HanukkahWindowView.ts:196-197`) but the world is `hanukkah`, so no ring is drawn (shared point 5).
4. **Know-nothing finish.** (a) One holder 200 times: never finishes (measured). (b) Random over the nine spots: L2 mean 24.2 taps (night 2) to 36.0 (night 5); L3 80.2 (night 4) to 153.0 (night 8), with 55 to 71 wrong (measured). A right-to-left, shamash, left-to-right sweep: 17 taps at any night (measured). (c) Fast: the night's line is said with `instruct` after the menorah is picked and is not held (`HanukkahWindowView.ts:143`), so taps are open while it is said.
5. **Listening.** The night's line is said once, not held, and the number of candles is not pictured anywhere in this view (read; the menorah game has dots, this one does not).
6. **Help.** The menorah game's spoken hints. Nothing shown.
7. **Judging.** L2: the number is enforced by stopping (measured: on night 3 a fourth candle is refused with "no candle there tonight") but **the place is not checked**: candles put in the three holders at the left end are all accepted (measured), though the menorah game teaches right to left. L3: both orders checked. Then free decorating; any five pieces give the star.
8. **Levels.** L1 free; L2 count; L3 count and order. The candle step is one round a game (`ActivityScene.ts:859-885`): four clean games of five move her from L2 to L3, and it never moves down (shared point 6). L1 records no round, so play never moves her off L1.
9. **Too hard for 3 to 4?** L1 no. L3 night 8 is 17 ordered taps on 64 px wide zones with words-only help.
10. **Praise.** A "Yes!" line and "We put the menorah in the window so everyone outside can see its light." at L1 (`HanukkahWindowView.ts:124-125`); a pop per candle; closing fact `maker.window.done`.
11. **Verdict: `slow`.**
    - Shared wait and show rules for the candle step (the M under menorah).
    - Hold the night's line, and show tonight's number as dots as the menorah game does (S).
    - L2: accept candles from the right only, or say so once when she starts at the left (S).

### kwanzaa-table

Rules `src/core/activities/maker/steps.ts` (`SymbolOrder`, `steps.ts:142-165`), `maker/levels.ts:144-154`, `maker/board.ts`. View `src/scenes/activities/maker/KwanzaaTableView.ts` (with `maker/DecorateEngine.ts`).

1. **Ask.** L1: "Let's set the Kwanzaa table! First drag the mkeka, the mat, onto the table." then free setting. L2 adds one wish: "Can you put the unity cup, the kikombe cha umoja, on the table?" L3: "Listen, and put out each thing I name." then seven asks such as "Find the mishumaa saba, the seven candles." (`maker.table.ask.*`); she taps one of seven symbol buttons, then decorates.
2. **Answers on screen.** L1, L2: no right answer (any five pieces and the done button; "mat first" and the unity cup are not needed, `levels.ts:150-154`, `board.ts:77-79`). L3: 7 buttons of 96 px, 7 asks, the mat always first (`steps.ts:145-149`).
3. **After a wrong try (L3).** Stays. A symbol already set out is only faded (`KwanzaaTableView.ts:124`) and still takes taps: measured, the mat tapped again counts as a wrong try. Each in turn: 28 taps, 21 wrong (measured).
4. **Know-nothing finish (L3).** (a) Same symbol: 0 of 300. (b) Random: mean 48.0 taps, 41.0 wrong, p95 81 (measured). (c) Fast: each next ask is said after the symbol's meaning with `sayThen`, not held (`KwanzaaTableView.ts:130-131`).
5. **Listening.** Each ask is spoken, with the English word after the Swahili ("the kinara, the candle holder"). Nothing pictures the wanted symbol. After each right pick a line of meaning is said first ("Muhindi, corn. The corn stands for children and the future."), then the next ask.
6. **Help.** Wrong: the ask again, word for word (`KwanzaaTableView.ts:116`). Third wrong lights the button. The hint adds nothing to the ask.
7. **Judging.** The named symbol only (`steps.ts:159-164`). Then decorating; at L3 the board needs 9 pieces, 7 of them the symbols already there (`KwanzaaTableView.ts:149`). Play: same rules, wishes not said.
8. **Levels.** L1 free, L2 one wish, L3 seven names. L1 and L2 record no round, so play never moves her up; a child reaches L3 only by band or the Hard button. Read: at L3 three of five asks needing the lit answer move her down to L2 (`skills.ts:294-299`), and play cannot bring her back.
9. **Too hard for 3 to 4?** L3 yes: seven new Swahili names, seven choices, heard once, no picture. L1 and L2 no.
10. **Praise.** The symbol appears on the table with a pop and its meaning is said; a "Yes!" line when all seven are out; closing line `maker.table.done`.
11. **Verdict: `easier`.**
    - L2 becomes the first naming level: three symbols asked from three buttons (mat, candle holder, cup) (M).
    - On a wrong try say what she tapped and what it is for ("That is the muhindi, the corn. Find the cup."), not the ask again (S).
    - Stop a set-out symbol taking taps (S).

---

## What repeats across the family

- **What is said after the opening is not held** in ornament-hunt, wreath-walk, treasure-map, shape-hunt, harvest, menorah, dreidel, latkes, gingerbread, hanukkah-window and kwanzaa-table (the next question or step) and in kinara (the day's line). look-find does not say its next question at all.
- **The 8-second ring** hands over the answer in shape-hunt, shape-walk, scavenger-list, color-hunt, treasure-map, harvest and harvest-walk.
- **No wait and nothing shown** after a wrong tap in menorah, dreidel, latkes and the candle step of hanukkah-window.
- **Counting that the game does for her**: ornament-hunt L3, wreath-walk, gelt-hunt, menorah. **Counting that is promised and absent**: kinara, latkes.
- **Follow the glow** in Easy: kinara, latkes (and the shamash in menorah).
- **Free play behind a spoken goal**: trim-tree, gingerbread's card, kwanzaa-table L1 and L2, hanukkah-window's decorating. Fine as free play; the goals are not checked.
- **A used button still counts as wrong**: gingerbread, kwanzaa-table.

## Not checked

- Anything in a browser: the color-hunt L3 freeze (read from code, with the rule state measured), tap timing, how long lines take to say, how alike the square and rectangle things look in shape-walk.
- The how-to cards that play on first open.
- Whether tapping one spot again and again finishes the decorating games (trim-tree and the free levels of the other makers).
- Holiday facts against `docs/sources.md` (for example the kinara lighting order).
- The games' existing unit and end-to-end tests were read for what they cover, not run.

## Games covered

All 21 ids in my list were found:

color-hunt, dreidel, gelt-hunt, gingerbread, hanukkah-coloring, hanukkah-window, harvest, harvest-walk, kinara, kwanzaa-table, latkes, look-find, menorah, ornament-hunt, presents, scavenger-list, shape-hunt, shape-walk, treasure-map, trim-tree, wreath-walk.

Not found: none.
