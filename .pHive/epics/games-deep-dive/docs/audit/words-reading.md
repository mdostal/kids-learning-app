# Words and reading: game audit

Family `words-reading`, 14 games, read from the code on branch `feat/games-deep-dive` (2026-12-25). Rubric: `RUBRIC.md` in this folder.

## How to read this

**Paths.** To keep the lines short:

| Short | Full path |
|---|---|
| `rules/` | `src/core/activities/letters/` |
| `views/` | `src/scenes/activities/letters/` |
| `AS` | `src/scenes/activities/ActivityScene.ts` |
| `CV` | `src/scenes/activities/CollectView.ts` |
| `levels.json` | `content/letters/levels.json` |

**Measured or read.** A claim marked *(measured)* comes from a throwaway unit probe that drove the rules classes with seeded play, 2,000 openings per game and level. The raw numbers are in `/pantheon/scratch/kids-learning-app/games-deep-dive/words-reading-probe.txt`. The probe file itself is deleted. Everything else is read from the code. Nothing was run in a browser, so anything about timing on a real tablet is read, not measured.

**Words used below.**

- *Try*: one answer given (a tap on a picture, a piece put in the gap).
- *Sitting*: one opening of a game, played to the star.
- *First-try round*: a round with no wrong try. The level record counts these (`AS:917`, `AS:923`).
- *Random play*: each try picks one of the things still on screen with equal chance.
- *Eliminates* (the JSON field): trying the choices one after another always reaches the answer, because nothing is re-dealt and nothing is lost.

## What holds for the whole family

1. **No wrong choice is ever removed, and a wrong try costs nothing.** The round is not re-dealt and no count is lost (`rules/choice.ts:23-29`, `src/core/activities/rules.ts:90-93`). The only trace is that the round is recorded as "hint" or "glow" for the level record (`AS:923`).
2. **Three wrong tries light the answer, in every way of playing** *(measured for every game: say, say, show)*. `WRONGS_BEFORE_SHOW = 3` (`src/core/activities/rules.ts:37`).
3. **A wrong tap holds the next tap for at most 2.2 s** (`AS:928`, `src/core/listen.ts:32`). Most re-asks in this family are longer than that (Blend it says an 11-word line and then three sounds, `views/BlendItView.ts:72`). So the next tap can cut the hint off. Read, not timed.
4. **The level rule lets a guessing child move up.** Up needs 4 first-try rounds in the last 5, counted across sittings (`src/core/skills.ts:294-299`, `src/core/progress.ts:1475-1483`). On a two-answer level, random play gets there in a median of 3 to 5 sittings *(measured, per game below)*.
5. **A level reached in one game opens other games higher.** A game not yet played starts at the best level reached in any game with the same skill (`src/core/progress.ts:1435-1441`, `:1500`). Read, not run. It matters for the games that move up by blind tapping: `holiday-words` shares the skill `spell-words` with `spelling-bee`, and `sight-memory` shares `sight-words` with `sight-pop` (`content/lines/games.json`).
6. **Play mode is the same game.** No view in this family reads the Play rules: `playRule` in `src/core/play.ts:264` is called only by `tests/unit/play.test.ts`. Play uses the child's current level and the same judging; the only differences are that rounds do not move the level (`src/core/progress.ts:1471-1474`) and that the two walk-and-collect games light the first answer as they open (`CV:146`).
7. **Praise is the same everywhere.** A right answer gets a tap or sparkle sound (`AS:915`) and one of four lines picked at random: "Yes!", "You got it!", "Great job!", "Hooray!" (`AS:893-897`, `content/lines/activity.json` `yes.1` to `yes.4`). Finishing gets the "All done!" banner with 14 small stars (`AS:1000-1046`), a big star, "Good job! All done!", then the game's own closing line (`AS:1092`).
8. **The quiet ring.** In the letters and Hanukkah worlds nothing points at the answer while the child waits (`AS:976-977`). In the shore world, where `rhyme-basket` lives, a ring pulses on the answer after 8 s without progress, before any wrong try (`AS:981`, `AS:962-971`).

## Summary

| Game | Answers L1/L2/L3 | Blind play, taps to finish at L1 *(measured mean)* | Tapping one spot finishes | Blind play moves her up from L1 at sitting *(measured median)* | Verdict |
|---|---|---|---|---|---|
| blend-it | 2 / 3 / 3 | 7.9 | no | 4 | choices |
| compound-words | 2 / 3 / 3 | 5.9 tries | no | 5 | choices |
| holiday-words | 3 / 4 / 4 letters a block | 27.7 | no | 2 | judge |
| picture-word | 3 / 3 / 3 | 35.6 | no | rare (6 of 100) | slow |
| read-reveal | none | 3 | yes (worked out) | never recorded | judge |
| rhyme-basket | 4 / 6 / 2 | 4.9 | no | rare (3 of 100) | choices |
| rhyme-time | 2 / 3 / 3 | 7.9 | no | 3 | choices |
| sentence-builder | 3 / 4 / 6 tiles | 18.0 | no | rare (8 of 100) | easier |
| sight-memory | 8 / 12 / 12 cards | 31.6 turns | no | 1 | judge |
| sight-pop | 2 / 4 / 4 | 7.9 | no | 3 | choices |
| slide-sled | 2 / 3 | 12.0 | no | 4 | judge |
| spelling-bee | 5 / 26 / 26 keys | 45.1 | no | never | good |
| word-family | 3 / 26 / 5 or 26 letters | 4.5 | **yes** | 2 (worked out) | judge |
| dreidel-letters | 4 / 4 / 4 | 10.1 | no | 3 | slow |

Blind play is random picks, except `word-family` (tapping its one block) and `read-reveal` (one touch on the last tile of each page). "Rare" and "never" are out of 100 simulated children over 20 sittings. For `word-family` the sitting is worked out: every round is first-try *(measured)*, a sitting has 3 rounds, and moving up needs 4.

---

## blend-it

Rules `rules/blend-it.ts`, view `views/BlendItView.ts`, levels `levels.json:252`, tests `tests/unit/phonics.test.ts:202`.

1. **Ask.** Robo says a word one sound at a time ("Kuh. Aah. Tuh."); she taps the picture of the word. Tap one of N (`views/BlendItView.ts:37-40`, `:58`).
2. **Answers on screen.** L1 2 pictures, L2 3, L3 3 with four-sound words *(measured)*. At L1 the other picture starts with a different sound (`rules/blend-it.ts:44`). All three levels are open: every sound has a recording (`soundsRecorded` true, *measured*).
3. **After a wrong try.** The wrong picture stays and shakes (`views/BlendItView.ts:78`). Nothing is lost. Two choices means the second try is forced.
4. **Know-nothing finish.** (a) Same spot: finished 135 of 2,000 openings at L1, 14 of 2,000 at L2 *(measured)*. (b) Random: mean 7.9 tries at L1, 95 in 100 within 13, most seen 24 *(measured)*; never repeating a wrong pick, at most 8 (4 rounds x 2). (c) Fast taps: held while the sounds are said (`views/BlendItView.ts:95`); after a wrong tap only 2.2 s. Guessing gives a first-try round 51% of the time and moves her up in a median of 4 sittings; all 100 simulated children were up within 20 *(measured)*.
5. **Listening.** Spoken every round with `letters.phoneme.*`, held with `hear` (`views/BlendItView.ts:95`); the first round rides on the opening hold (`views/BlendItView.ts:33-35`, `AS:415-418`). Not pictured: it is a listening question. Tapping Robo says the sounds again (`views/BlendItView.ts:25-29`).
6. **Help.** 1st and 2nd wrong: `letters.blend.again` ("Say the sounds faster and faster, until they make a word.") and the same sounds again (`views/BlendItView.ts:72`). 3rd: the same, and the right picture glows (`:73-76`). Nothing models the blending: the sounds are never said closer together. A right answer says the sounds and then the word (`:86`).
7. **Judging.** A tap on the right picture. Nothing loose.
8. **Levels.** More pictures, then longer words (`levels.json:252`). L3 has only three words to draw from (frog, drum, crab) for its three rounds, so it is the same three words every sitting *(measured)*.
9. **Too hard for 3 to 4?** No reading. Cards are 260 x 240 (`views/layout.ts:148`). Putting three sounds together by ear is hard at 3, and at L1 the first sound alone separates the two pictures.
10. **Praise.** Shared (see above); the closing line is `letters.blend.done`.
11. **Verdict: `choices`.**
    - Three pictures at L1, still with different first sounds (levels.json and one filter). **S**
    - Make the 2nd-wrong hint blend for her: first sound, then the rest, then the word ("c... at... cat"), from lines that exist. **M**
    - More four-sound words at L3 from pictured words already in the lists. **S**

## compound-words

Rules `rules/compound-words.ts`, view `views/CompoundWordsView.ts`, levels `levels.json:346`, tests `tests/unit/words.test.ts:267`.

1. **Ask.** The first half of a two-part word sits on the left as a puzzle piece; she drags the piece that fits into the gap, or taps the piece and then the gap (`views/CompoundWordsView.ts:108-110`, `:146-151`).
2. **Answers on screen.** L1 2 pieces with pictures, L2 3 with pictures, L3 3 with words only *(measured)*, `levels.json:346`.
3. **After a wrong try.** The piece slides home and shakes; it can be tried again (`views/CompoundWordsView.ts:174-178`). Nothing is lost.
4. **Know-nothing finish.** (a) Same spot cannot finish: an answer is two taps (piece, gap) or a drag. Always picking the first piece finished 260 of 2,000 *(measured)*. (b) Random: mean 5.9 tries at L1, most seen 21 *(measured)*; at most 6 without repeats (3 rounds x 2). Guessing moves her up in a median of 5 sittings *(measured)*.
5. **Listening.** Each round only the first half is said ("Sun."), held (`views/CompoundWordsView.ts:221`). The question itself is said once, in the opening line `letters.compound.intro` (`:45-49`). Both halves are pictured at L1 and L2 (`:91`, `:115`). A picked piece says its word at L1 and L2 (`:141`), not held. The finished word has no picture until it is solved (`:198`).
6. **Help.** 1st and 2nd wrong: `letters.compound.hint` ("Say the two words together. Does it make a word?"). 3rd: the same, and the right piece glows (`views/CompoundWordsView.ts:167-173`). The game asks her to say the two words together and never says them together itself.
7. **Judging.** The right second half. The other pieces never make another real word with the first half (`rules/compound-words.ts:46-49`). Nothing loose.
8. **Levels.** More pieces, then no pictures and no spoken pieces.
9. **Too hard for 3 to 4?** L1 and L2 need no reading. Pieces are 230 x 200 (`views/layout.ts:193`). Two steps to answer. L3 needs reading.
10. **Praise.** Check mark, the joined picture pops in, "Two words make one word: sun, flower, sunflower" (`views/CompoundWordsView.ts:210-211`), then a shared cheer.
11. **Verdict: `choices`.**
    - Three pieces at L1. **S**
    - On a wrong piece, say the join she made and let her hear it is not a word ("Sun. Hat. Sunhat?"), from the word lines that exist. **S**
    - Say the whole question each round, not only the first half. **S**

## holiday-words

Rules `rules/holiday-words.ts` on `rules/spin-blocks.ts`, view `views/SpinBlocksView.ts` (opened with `'holiday'`, `AS:198`), levels `levels.json:106`, tests `tests/unit/letters.test.ts`.

1. **Ask.** A picture and its word on a sign; one letter block under each letter. She taps a block to turn it to the next letter, and it locks when it shows the right one (`views/SpinBlocksView.ts:157-199`).
2. **Answers on screen.** Each block carries 3 letters at L1 and 4 at L2 and L3 *(measured)*, `levels.json:106`. A block never starts on its letter (`rules/spin-blocks.ts:59-63`). Words: L1 fir, hat, gift; L2 and L3 star, sled, candle, gelt, corn, cup *(measured)*.
3. **After a wrong try.** There is no wrong tap. Turning past a letter is free. A "wrong try" is only counted when a block rests on a wrong letter for 2.2 s (`views/SpinBlocksView.ts:18`, `:187`, `rules/spin-blocks.ts:112-116`).
4. **Know-nothing finish.** The block locks by itself the moment the right letter comes round (`rules/spin-blocks.ts:101-102`). (a) Same spot: no, she has to move to the next block. (b) Tapping each block until it locks: mean 15 taps at L1, at most 20; 25 and 36 at L2 *(measured)*. Random blocks: mean 27.7 taps at L1 *(measured)*. (c) Fast taps make it better for her, not worse: as long as she never stops for 2.2 s, every round is recorded as first-try *(measured: 100%)*, and she moves up at her second sitting *(measured: all 100 children)*. That level then opens `spelling-bee` higher the first time she visits it (family note 5).
5. **Listening.** The word is said each round and held (`views/SpinBlocksView.ts:244`); the word is pictured and written on the sign (`:96`, `:112`). At L3 the sign hides after 3.5 s (`:20`, `:114`) and tapping the picture shows it again (`:97-101`).
6. **Help.** Rest on a wrong letter 2.2 s: the needed letter's line, "F, like fish." (`views/SpinBlocksView.ts:208`). Rest 4.4 s more: the same. Rest 4.4 s more: `letters.spin.hint` ("Look at the word on the sign. That letter glows.") and the letter glows on the sign (`:209-214`, `:218`). So the glow comes after about 11 s of not moving. The hint names the letter, which is real help for a child who knows letter names.
7. **Judging.** Loose. Nothing is decided by the child: any block tapped enough times is right. With the word on the sign, the skill used is matching a letter shape, and even that is not needed. Play is the same.
8. **Levels.** L1 short words and 3 letters a block; L2 longer words and 4 letters; L3 the sign hides.
9. **Too hard for 3 to 4?** No. Blocks are up to 130 wide (`views/layout.ts:40-42`); a six-letter word still fits. No reading needed while the sign shows.
10. **Praise.** Each locked block says its letter name (`views/SpinBlocksView.ts:194`). A finished word: check mark, "You spelled it! Fir. F. I. R. Fir." and what the word means (`:232-234`, `views/kit.ts:48-50`). No shared cheer between words here.
11. **Verdict: `judge`.**
    - Lock a block only when she stops on the right letter (a short rest, or a "that one" tap), and count a rest on a wrong letter as the wrong try it already is. Passing the letter must not lock it. Same change serves `spin-blocks`, `big-blocks` and `word-family`. **M**
    - Until then, do not record a round as first-try when a block was turned past its letter. **S**
    - More letters on a block at L2 (it has 4; `spin-blocks` L2 has 26). **S**

## picture-word

Rules `rules/picture-word.ts`, view `views/PictureWordView.ts`, levels `levels.json:60`, tests `tests/unit/letters.test.ts`.

1. **Ask.** Three pictures and three word cards; she drags each word onto its picture, or taps the card and then the picture (`views/PictureWordView.ts:93-116`).
2. **Answers on screen.** 3 cards and 3 pictures at every level, 2 rounds *(measured)*. L1 and L2 words differ in the first letter; L3 only in the middle letter (pan, pen, pin), `levels.json:60`.
3. **After a wrong try.** The card goes home and shakes (`views/PictureWordView.ts:133-137`). A picture that has its card takes no more (`rules/picture-word.ts:65`), so the third card of a round has one place left and cannot be wrong.
4. **Know-nothing finish.** (a) Same spot: no. (b) Random card, random picture: mean 35.6 taps (17.8 tries), 95 in 100 within 56, most seen 92 *(measured)*; without repeats at most 6 tries a round. (c) Fast taps: the opening is held; a picked card's word at L1 is not (point 5). Guessing rarely moves her up: 6 of 100 children in 20 sittings *(measured)*.
5. **Listening.** No question is said per round; the task is said once, `letters.picture.intro` (`views/PictureWordView.ts:43-45`). At L1 a picked card says its word (`:89`), which is said with `say`, not held, so a quick second tap cuts it. At L2 and L3 the cards are silent.
6. **Help.** 1st and 2nd wrong: `letters.picture.hint` ("Look at the first letter. What sound does it make?"), or `hint-middle` at L3. 3rd: the picture glows (`views/PictureWordView.ts:126-132`). The hint asks a question and does not say the sound. The wrong-try count is not reset between the three cards of a round: after two misses with one card, the first miss with the next card lights its answer at once *(measured: wrong/say, wrong/say, right, then wrong/show)*; `src/core/activities/rules.ts:85` resets only when the round ends.
7. **Judging.** Card on its own picture; a drop within 150 of a picture's centre counts as that picture (`views/PictureWordView.ts:107-110`). Nothing loose.
8. **Levels.** L1 cards speak; L2 silent; L3 look-alike words. At L1 this is a listening game, not reading: she hears "cat" and finds the cat.
9. **Too hard for 3 to 4?** L1 no, because the card says its word. L2 and L3 need reading. Cards are 250 x 110 (`views/layout.ts:77`).
10. **Praise.** A placed card says its word (`views/PictureWordView.ts:145`); a finished round gets a check mark and a shared cheer (`:152`, `:158`).
11. **Verdict: `slow`.**
    - Hold taps while a picked card's word is said at L1 (use `hear`). **S**
    - Count wrong tries per card, not per round. **S**
    - Make the hint say the card's first sound and the word ("Kuh. Cat.") in place of asking. **S**

## read-reveal

Rules `rules/read-reveal.ts`, view `views/ReadRevealView.ts`, shared `views/cabin.ts`, tests `tests/unit/readingCabin.test.ts`, `tests/e2e/listen.spec.ts:183`. Name on screen: "Story Book".

The code says "there is nothing to get wrong" (`rules/read-reveal.ts:4`), but the game does judge when a page counts as read, so all eleven answers are given.

1. **Ask.** A page shows one word as sound tiles; she slides a finger under it, each sound is said, and the picture paints in. Slide, or tap the tiles one by one (`views/cabin.ts:191-195`).
2. **Answers on screen.** None to choose from. 3 pages a sitting (`rules/read-reveal.ts:25`).
3. **After a wrong try.** There is no wrong try. Lifting part way keeps what was read (`views/ReadRevealView.ts:95-108`).
4. **Know-nothing finish.** One touch on the last tile reads the whole word: the track accepts any tile ahead and says the ones skipped (`rules/slide-blend.ts:38-43`). Three touches finish the book *(measured, Easy and Hard)*. (a) Same spot: yes on Easy, worked out from the layout and not run: a touch 190 to the right of the row's centre lands on the last tile of both 3-tile and 4-tile words (`views/layout.ts:295-298`). (c) Fast taps: the sounds and the word are still all said, in order, with taps held until they end (`views/cabin.ts:141-146`).
5. **Listening.** Nothing is asked per page. The opening line is `letters.book.intro`. Every sound is said in full however fast the finger goes (`views/cabin.ts:117-173`).
6. **Help.** No wrong tries, so no hints. One reminder a page, `letters.book.again` ("Slide all the way to the end."), 6 s after a finger lifted part way (`views/ReadRevealView.ts:13`, `:100-106`).
7. **Judging.** A page is read when the last tile has been reached and the finger lifts (`rules/read-reveal.ts:73-78`). Too loose: reaching the last tile alone passes, in any way of playing.
8. **Levels.** Two. Hard adds a short sentence as the last page once the child's sound record allows one (`rules/read-reveal.ts:53-59`); a brand-new child on Hard gets three single words *(measured)*. This game never records a round (it never calls `feedback`; `views/ReadRevealView.ts:121` goes straight to `allDone`), so only the Easy and Hard buttons, or another game's level, change its level. A brand-new child's words come from every unit, not the first six letters: see `slide-sled`, point 9.
9. **Too hard for 3 to 4?** No. Tiles are 130 x 130 and tapping them one by one works.
10. **Praise.** The picture paints in (`views/ReadRevealView.ts:114-118`), the word is read out ("p, i, t. Pit."), a shared cheer, and `letters.book.done` at the end.
11. **Verdict: `judge`.**
    - Let a touch read at most the next tile and one skipped tile, so the finger has to travel the word. The unit test's "skip one" case still passes. **S**
    - Record each page as a round (read in one slide, or with a reminder), so the level can move. **S**

## rhyme-basket

Rules `src/core/activities/finds/walks.ts:86-140` on `src/core/activities/finds/collect.ts`, view `src/scenes/activities/WalksViews.ts:286` on `CV`, tests `tests/unit/walks.test.ts`, `tests/unit/finds.test.ts`. World: shore.

1. **Ask.** A basket shows a picture ("dog"). Things lie around a field; she taps the ones that rhyme with it and the guide walks over and puts each in. At L3 there are two baskets: tap a thing, then tap its basket.
2. **Answers on screen.** L1 4 things, 2 of them rhyme. L2 6 things, 3 rhyme. L3 4 things, 2 baskets, every thing belongs in one *(measured)*, `walks.ts:111-116`. At L1 and L3 that is a coin flip per tap.
3. **After a wrong try.** The thing stays where it is and shakes (`CV:314-318`); at L3 the guide keeps holding it (`collect.ts:122`). Right things leave the field, so the share of wrong things grows as she goes.
4. **Know-nothing finish.** (a) Same spot: no. (b) Random: mean 4.9 taps at L1, most seen 21; 8.4 at L2; 12.0 at L3 *(measured)*. (c) Fast taps: the guide's walk blocks taps (`CV:267`), and the opening is held. Guessing rarely moves her up from L1: 3 of 100 children *(measured)*, because one basket is one round and two lucky taps in a row are needed.
5. **Listening.** "Find things that rhyme with... dog." is said once as the game opens and held with the opening (`WalksViews.ts:302-303`, `CV:154-156`); the guide button repeats it (`CV:167-171`). The basket shows the word's picture (`WalksViews.ts:295-300`). At L3 picking a thing up says "Log. Which basket does it rhyme with?" with `say`, not held (`CV:349-351`).
6. **Help.** L1 and L2, each wrong try: the thing's own word, `shore.rhyme-basket.again`, and the basket's word: "Sun. That doesn't rhyme. Listen to the end. We want dog." (`WalksViews.ts:304`). 3rd: the same, and a right thing glows (`CV:312`, `:431-434`). This names what she tapped and what is wanted, which teaches. L3 wrong basket: only "Log. Which basket does it rhyme with?" again. Also: after 8 s with no progress a ring pulses on a right thing, with no wrong try at all (family note 8). In Play a right thing glows as the game opens (`CV:146`).
7. **Judging.** Family membership from a fixed list (`walks.ts:106`, `:118-121`). Nothing loose. Play accepts only right things.
8. **Levels.** More things, then two baskets. Only two rhyme families exist in the whole game (-og and -at), and L2 uses only -og (`walks.ts:106`, `:113`).
9. **Too hard for 3 to 4?** No reading. Tap areas are 116 x 116 (`CV:259`). Hearing a rhyme is fair at 4.
10. **Praise.** A right thing flies to the basket and the pair is said together: "Log. Dog." (`WalksViews.ts:306`). Closing line `shore.rhyme-basket.done`.
11. **Verdict: `choices`.**
    - More things that do not rhyme at L1 (3 or 4 to the 2 that do) and a third family from pictured words already in the lists (hen, pen). **S**
    - Do not ring or light a right thing before she has tried (the 8 s ring, and the glow at opening in Play). **S**
    - At L3, say the contrast on a wrong basket ("Log. Cat. They do not rhyme.") and hold taps while the picked thing is named. **S**

## rhyme-time

Rules `rules/rhyme-time.ts`, view `views/RhymeTimeView.ts`, levels `levels.json:221`, tests `tests/unit/phonics.test.ts:148`.

1. **Ask.** The guide shows and says a word ("What rhymes with cat?"); she taps the picture that rhymes. Tap one of N.
2. **Answers on screen.** L1 2 pictures, L2 3, L3 3 where one wrong picture starts with the same sound (cat: hat, cup) *(measured)*, `levels.json:221`.
3. **After a wrong try.** The picture stays and shakes (`views/RhymeTimeView.ts:80`). Nothing is lost.
4. **Know-nothing finish.** (a) Same spot: finished 114 of 2,000 at L1 *(measured)*. (b) Random: mean 7.9 tries at L1, most seen 24; 12.1 at L2 *(measured)*; at most 8 without repeats. (c) Fast taps: held (`views/RhymeTimeView.ts:95`). Guessing moves her up in a median of 3 sittings; all 100 children within 20 *(measured)*.
5. **Listening.** `letters.rhyme.ask` and the word, every round, held (`views/RhymeTimeView.ts:33-36`, `:95`). The asked word is pictured in a frame, and tapping it says it again (`:45-51`).
6. **Help.** 1st and 2nd wrong: the word she tapped, then the question again: "Dog. What rhymes with cat?" (`views/RhymeTimeView.ts:74`). 3rd: "Cat. Hat. They sound the same at the end!" and the answer glows (`:74-78`). The pair said together teaches, but only on the third miss.
7. **Judging.** One picture rhymes, checked by word ending (`rules/rhyme-time.ts:27-30`). Nothing loose.
8. **Levels.** More pictures, then a same-start trick. Only five rhyme groups for four rounds a sitting (`rules/rhyme-time.ts:15-21`), so nearly the same four questions every time *(measured: 5 groups)*.
9. **Too hard for 3 to 4?** No. No reading, cards 280 x 220 (`views/layout.ts:133`).
10. **Praise.** The picture rocks, the pair is said ("Cat. Hat."), a shared cheer (`views/RhymeTimeView.ts:85-91`). Closing line `letters.rhyme.done`.
11. **Verdict: `choices`.**
    - Three pictures at L1. **S**
    - Say both pairs on the first miss: the one she made and the right one ("Cat, dog. Cat, hat."). **S**
    - More rhyme groups from pictured words already in the lists. **S**

## sentence-builder

Rules `rules/sentence-builder.ts`, view `views/SentenceBuilderView.ts`, levels `levels.json:363`, tests `tests/unit/k9.test.ts`.

1. **Ask.** A picture, a sentence said aloud ("The cat naps."), a row of empty slots and the word tiles below. She taps (or drags up) the word that comes next. Build in order.
2. **Answers on screen.** L1 3 tiles for 3 words, and the first word's tile glows from the start. L2 4 tiles. L3 6 tiles for 5 words, one tile does not belong *(measured)*, `levels.json:363`.
3. **After a wrong try.** The tile slides home and shakes (`views/SentenceBuilderView.ts:172-175`). Placed tiles leave the row, so the choices shrink to one.
4. **Know-nothing finish.** (a) Same spot: no. Sweeping the tiles left to right, again and again, finished every one of 2,000 openings at every level *(measured)*. (b) Random: mean 18.0 taps at L1, 29.6 at L2, 60.4 at L3 *(measured)*. (c) Fast taps: held (`views/SentenceBuilderView.ts:204`). Guessing does not move her up: 8 of 100 children from L1, none from L2 *(measured)*.
5. **Listening.** The sentence is said every round and held (`views/SentenceBuilderView.ts:58-61`, `:204`); the picture shows what it is about and says the sentence again when tapped (`:74-79`). A tile never says its word.
6. **Help.** 1st and 2nd wrong: `letters.sentences.again` ("Listen to the sentence again. Which word comes next?") and the sentence. 3rd: the same, and the right tile glows (`views/SentenceBuilderView.ts:162-171`). The wrong-try count starts again after each word placed (`rules/sentence-builder.ts:101`). Nothing tells a child who cannot read which tile says which word.
7. **Judging.** Only the one right order; a tile dropped anywhere above the slots is tried in the next slot (`views/SentenceBuilderView.ts:148`). Nothing loose.
8. **Levels.** Longer sentences, then a word that does not belong.
9. **Too hard for 3 to 4?** Yes. She has to read the tiles. Up to five steps a round.
10. **Praise.** The picture acts the sentence out (hop, run, spin; `views/SentenceBuilderView.ts:197`), "You built it!" and the sentence, a shared cheer.
11. **Verdict: `easier`.**
    - A first level where a touched tile says its word, as `picture-word` L1 does. Nine sentence words have no spoken line yet (hops, jumps, naps, pink, runs, shines, sits, swim, swims). **M**
    - On the 2nd miss, say the word that comes next ("Next: cat."). **S**

## sight-memory

Rules `rules/sight-memory.ts`, view `views/SightMemoryView.ts`, levels `levels.json:306`, tests `tests/unit/words.test.ts:170`. Name on screen: "Word memory".

1. **Ask.** Word cards face down; she turns two at a time and looks for two with the same word. Tap.
2. **Answers on screen.** L1 8 cards (4 pairs), L2 12, L3 12 where three pairs are a word and its picture (a colour patch for "red", dots for "three") *(measured)*, `levels.json:306`.
3. **After a wrong try.** Two cards that do not match are not a wrong try: they flip back after 1.3 s with no sound and no hint (`rules/sight-memory.ts:89-94`, `views/SightMemoryView.ts:17`).
4. **Know-nothing finish.** (a) Same spot: no, a card that is up ignores taps. (b) Random face-down cards: mean 31.6 turns at L1, 72.3 at L2 *(measured)*. Following the glow when there is one: 19.3 and 33.0 *(measured)*. (c) Fast taps: only the opening is held; taps are ignored while two unmatched cards show (`rules/sight-memory.ts:83`).
5. **Listening.** No question per round; the task is said once (`views/SightMemoryView.ts:59-61`). At L1 each card says its word as it turns (`:114`), with `say`, so the next turn cuts it. L2 and L3 are silent until a pair is found.
6. **Help.** After three misses in a row, the partner of the next card she turns glows, silently, and keeps doing so for every first card until a pair is found (`rules/sight-memory.ts:77-80`, `views/SightMemoryView.ts:116-121`). Only the answer lit up.
7. **Judging.** The pairs are right. The record is loose: a pair found is always recorded as a first-try round, however many misses came before, and the glow is not recorded either (`AS:935` only notes it when a round is under way, and here it is not). So one sitting of random turning moves her up: every one of 100 children at the first sitting *(measured)*. Two sittings reach L3. That also opens `sight-pop` higher (family note 5).
8. **Levels.** More cards and no spoken cards, then word-and-picture pairs from both word lists.
9. **Too hard for 3 to 4?** L1 no: matching two word shapes is a looking game, and the cards speak. Cards are 190 x 220, or 150 x 210 at L2 and L3 (`views/layout.ts:177-179`). Twelve silent cards is a lot at 3.
10. **Praise.** "A match!" and the word, the two cards pop (`views/SightMemoryView.ts:135`, `:141`). Closing line `letters.sightmemory.done`.
11. **Verdict: `judge`.**
    - Record a pair by how it was found: no miss since the last pair is first-try, some misses is "hint", found with the glow is "glow". **S**
    - Hold the next turn while a card's word is said at L1. **S**

## sight-pop

Rules `rules/sight-pop.ts`, view `views/SightPopView.ts`, levels `levels.json:286`, tests `tests/unit/words.test.ts:138`. Name on screen: "Pop the word".

1. **Ask.** Bubbles with written words sway; the guide says one word ("Pop this word: the."); she taps its bubble. Tap one of N.
2. **Answers on screen.** L1 2 bubbles, L2 4, L3 4 with harder words and a look-alike (was, saw) *(measured)*, `levels.json:286`.
3. **After a wrong try.** The bubble stays and shakes (`views/SightPopView.ts:101`). Nothing is lost.
4. **Know-nothing finish.** (a) Same spot: finished 126 of 2,000 at L1, 8 of 2,000 at L2 *(measured)*. (b) Random: mean 7.9 tries at L1, 16.3 at L2, most seen 60 *(measured)*; at most 8 and 16 without repeats. (c) Fast taps: held (`views/SightPopView.ts:132`). Guessing moves her up from L1 in a median of 3 sittings; all 100 children within 20 *(measured)*.
5. **Listening.** `letters.sightpop.find` and the word, every round, held (`views/SightPopView.ts:132`). The word cannot be pictured, so the question is by ear only.
6. **Help.** 1st and 2nd wrong: `letters.sightpop.again` ("Listen again, and look closely.") and the word. 3rd: the same, and the bubble glows (`views/SightPopView.ts:94-100`). Nothing about the letters in the word.
7. **Judging.** The bubble with the spoken word; words that sound alike are never together (`rules/sight-pop.ts:31`). Nothing loose.
8. **Levels.** More bubbles, then the harder list and look-alikes.
9. **Too hard for 3 to 4?** Yes: the only way to know the answer is to read the word. Targets are large (radius 100, `views/layout.ts:170`), and bubbles hold still under a finger (`views/SightPopView.ts:50`).
10. **Praise.** The bubble pops with a ring of drops, a shared cheer, then the word is said again (`views/SightPopView.ts:107-128`).
11. **Verdict: `choices`.**
    - Three bubbles at L1. **S**
    - A hint that points into the word: its first letter's name and sound, then the word ("T. The."), from lines that exist. **S**

## slide-sled

Rules `rules/slide-blend.ts`, view `views/SlideSledView.ts`, shared `views/cabin.ts`, tests `tests/unit/readingCabin.test.ts`, `tests/e2e/listen.spec.ts:133`.

1. **Ask.** A word's sounds sit on a snowy track. She pushes the sled along them; each sound is said, then the whole word. Then she taps the word's picture. Drag, then tap one of N.
2. **Answers on screen.** Easy 2 pictures and 4 words; Hard 3 pictures and 5 words *(measured)*, `rules/slide-blend.ts:55-58`. Two levels.
3. **After a wrong try.** The picture stays and shakes (`views/SlideSledView.ts:111`). A picture tapped before the ride is not a wrong try; the track's next tile glows (`:93-101`).
4. **Know-nothing finish.** One touch on the last tile counts as the whole ride *(measured)*, `rules/slide-blend.ts:38-43`. (a) Same spot: no, the ride and the picture are in different places. (b) One touch for the ride and random pictures: mean 12.0 taps on Easy, 20.0 on Hard *(measured)*. (c) Fast taps: pictures wait until the sounds and the word have been said (`views/cabin.ts:141-146`). Guessing moves her up in a median of 4 sittings *(measured)*.
5. **Listening.** The sounds and then the whole word are said after the ride, held. Nothing is said as a round begins, which fits: the ride is the question. Because the whole word is said before she picks, the picture tap is "which picture is pan", not blending.
6. **Help.** 1st and 2nd wrong: `letters.sled.again` ("Ride the sled again and listen to the sounds."), then the sounds and the word (`views/SlideSledView.ts:105`). 3rd: the same, and the picture glows. The line asks for something that does nothing: once the ride is over the track says no more (`rules/slide-blend.ts:39`, `views/SlideSledView.ts:77`), so a second ride is silent.
7. **Judging.** The ride is too loose (one touch at the end). The picture tap is exact. Play is the same.
8. **Levels.** More pictures and one more word. Rounds are recorded, so the level moves.
9. **Too hard for 3 to 4?** No: tiles 130 x 130, cards 260 x 220, and tapping tiles works. But a brand-new child's words are not the easy ones. The file says the ride is "topped up with Unit 1 picture words" (`rules/slide-blend.ts:8`); the code tops up from every unit (`:67-71`). For a new child only 34% of the words came from the first six letters, and 9% had a two-letter sound (ship, tree, cake) *(measured over 2,000 openings)*.
10. **Praise.** The picture pops, the word is said, a shared cheer (`views/SlideSledView.ts:117-123`). Closing line `letters.sled.done`.
11. **Verdict: `judge`.**
    - Let a touch read at most the next tile and one skipped tile (same change as `read-reveal`). **S**
    - Top a new child's ride up from Unit 1 words first, as the file says. **S**
    - Let a second ride say the sounds again, or change the hint line. **S**

## spelling-bee

Rules `rules/spelling-bee.ts`, view `views/SpellingBeeView.ts`, levels `levels.json:383`, tests `tests/unit/k9.test.ts`.

1. **Ask.** The bee says a word, a sentence with it, and the word again ("Cat. The cat naps in the sun. Cat."); she taps its letters in order on a letter board. Tap, in order.
2. **Answers on screen.** L1 5 keys: the word's three letters and two more, in a-to-z order. L2 and L3 all 26 keys *(measured)*, `levels.json:383`, `rules/spelling-bee.ts:84-91`.
3. **After a wrong try.** The key stays and shakes (`views/SpellingBeeView.ts:126`). Letters already spelled stay. The wrong-try count starts again for each letter (`rules/spelling-bee.ts:75`).
4. **Know-nothing finish.** (a) Same spot: no. (b) Random keys: mean 45.1 taps at L1, 232 at L2, 441 at L3 *(measured)*. Tapping at random until a key glows and then tapping the glow: 26.7 at L1, 34.0 at L2 *(measured)*. (c) Fast taps: held (`views/SpellingBeeView.ts:145`). Guessing never moves her up: 0 of 100 children *(measured)*; 89% of guessed rounds are recorded as "glow".
5. **Listening.** Word, sentence, word, every round, held (`views/SpellingBeeView.ts:51-54`, `:145`). Tapping the bee says it again (`:37-41`). Not pictured.
6. **Help.** 1st and 2nd wrong: `letters.bee.again` ("Listen again. Which letter comes next?") and the word. 3rd: the same, and the right key glows (`views/SpellingBeeView.ts:118-125`). The word is never broken into sounds.
7. **Judging.** The next letter of the word, exactly. Nothing loose.
8. **Levels.** L1 to L2 is the same words on the full board; L3 is longer words and nine sight words (`rules/spelling-bee.ts:20-23`).
9. **Too hard for 3 to 4?** Yes: it is spelling. Keys are 88 wide (`views/layout.ts:221`), the smallest targets in this family.
10. **Praise.** Each right letter is written in and named (`views/SpellingBeeView.ts:132`); a finished word gets a check mark and "You spelled it! Cat. C. A. T. Cat." (`:139`), then a shared cheer.
11. **Verdict: `good`** for a child who is spelling; not a game for a 3 to 4 year old.
    - On the 2nd miss, say the word sound by sound and stop on the one that is due ("Kuh. Aah..."), from the sound lines that exist. **S**

## word-family

Rules `rules/word-family.ts`, view `views/WordFamilyView.ts`, levels `levels.json:269`, tests `tests/unit/words.test.ts:81`.

1. **Ask.** A word in blocks ("cat"); the guide says a new word in the same family ("Can you make this word? Hat."); she taps the one block that turns until the blocks spell it. Tap to turn.
2. **Answers on screen.** The turning block carries 3 letters at L1 (the one wanted, the one it starts on, and one more), 26 at L2, and 5 vowels or 26 letters at L3 *(measured)*, `levels.json:269`, `rules/word-family.ts:67-74`.
3. **After a wrong try.** There is no wrong tap. A wrong try is only counted when the block rests 2.2 s on a word that is neither the old one nor the asked one (`views/WordFamilyView.ts:15`, `:140`, `rules/word-family.ts:162-167`).
4. **Know-nothing finish.** The round is won the moment the block passes the right letter (`rules/word-family.ts:153-156`). (a) Same spot: **yes**. At L1 and L2 the turning block is always the first block, in the same place *(measured: block index 0)*, and tapping it over and over finished all 2,000 openings: mean 4.5 taps and at most 6 at L1; mean 39.2 and at most 64 at L2 *(measured)*. (c) Tapping without stopping records every round as first-try *(measured)*, so she moves up at her second sitting. The game is held while each new word is said (`views/WordFamilyView.ts:196`), which slows her and changes nothing else.
5. **Listening.** `letters.family.make` and the word, every round, held (`views/WordFamilyView.ts:196`). The asked word's picture is shown when it has one, and says the word when tapped (`:63-73`).
6. **Help.** Rest 2.2 s on another real word: that word, "Listen again.", and the asked word. On a non-word: "Hmm, that is not a word. Keep spinning!" and the asked word (`views/WordFamilyView.ts:155-157`). Rest 6.6 s more: the same. Rest 6.6 s more: the needed letter's line ("H, like hat.") and the block glows (`:157-164`). The glow lands on the only block there is to tap, so it shows nothing. Saying the word she made is real teaching, but a child who keeps tapping never hears it.
7. **Judging.** Loose. Reaching the asked word by turning is right with no choice made. Play is the same.
8. **Levels.** L2 puts the whole alphabet on the block; L3 changes the last letter or the vowel.
9. **Too hard for 3 to 4?** Done with understanding, yes: she has to know which letter makes the first sound of the word she hears. Done by tapping, no. Blocks are 140 wide (`views/layout.ts:164`).
10. **Praise.** A fruit grows on the tree for each word, "A new word! The tree grows a fruit." and the word (`views/WordFamilyView.ts:173-188`). Closing line `letters.family.done`. No shared cheer here.
11. **Verdict: `judge`.**
    - Win the round only when she stops on the asked word (a short rest, or a "that one" tap); passing it must not win. Same change as `holiday-words`. **M**
    - More letters on the L1 block (it has 3, and one is the letter it starts on). **S**
    - Say the word the blocks spell at each stop, so she hears "bat, mat, hat" as she turns. **S**

## dreidel-letters

Rules `src/core/activities/finds/holiday.ts:67-81` on `src/core/activities/finds/collect.ts`, view `src/scenes/activities/FindsViews.ts:169` on `CV`, tests `tests/unit/finds.test.ts`, `tests/e2e/finds.spec.ts`. World: Hanukkah.

1. **Ask.** The four dreidel letters (nun, gimel, hei, shin) lie on a field. The guide names one ("Find this letter: Gimel!"); she taps it and it goes on its side of the dreidel. Four asks. Tap one of N.
2. **Answers on screen.** 4 letters, then 3, 2 and 1, at every level *(measured)*. At L1 the dreidel's side shows the wanted letter faintly, so she can match the shape (`FindsViews.ts:189`). L2 by name only. L3 in the game's order, and each letter's meaning is said (`holiday.ts:70-75`).
3. **After a wrong try.** The letter stays and shakes (`CV:314-318`). Found letters leave the field, so the last ask has one letter left and cannot be wrong.
4. **Know-nothing finish.** (a) Same spot: no. (b) Random: mean 10.1 taps, 95 in 100 within 19, most seen 37 *(measured)*; at most 10 without repeats (4 + 3 + 2 + 1). (c) Fast taps: only the first ask is held. Guessing gives a first-try round 52% of the time, because the last two asks are a coin flip and a gift, and moves her up in a median of 3 sittings; all 100 children within 20 *(measured)*. L2 then asks by Hebrew letter name alone.
5. **Listening.** Every ask is spoken (`FindsViews.ts:195`). The first is held with the opening. The second, third and fourth come after "Gimel! Yes!" through a plain chain, not `hear`, so a tap can cut the letter's name off (`CV:405-408`). The guide button repeats the ask (`CV:167-171`). Pictured only at L1.
6. **Help.** Each wrong try describes the wanted letter's shape: "Look again. Gimel has a little foot sticking out." (`FindsViews.ts:196`, `content/lines/hanukkah.json` `dreidel-letters.hint.*`). 3rd: the same, and the letter glows (`CV:312`). This is the best hint in the family: it says what to look for. No ring appears while she waits (family note 8). In Play the first letter glows as the game opens (`CV:146`).
7. **Judging.** The named letter. Nothing loose. Play accepts only the right letter.
8. **Levels.** Less shown (L2), then a fixed order with meanings (L3).
9. **Too hard for 3 to 4?** L1 no: it is shape matching with the letter shown. L2 and L3 need the Hebrew letter names. Tap areas are 116 x 116.
10. **Praise.** The letter flies to the dreidel and its name is said; at L3 its meaning too (`FindsViews.ts:197`). A shared cheer after each (`CV:405-408`). Closing line `hanukkah.dreidel-letters.done`.
11. **Verdict: `slow`.**
    - Ask each next letter with `hear` in `CollectView`, so taps wait for the name. Serves every walk-and-collect game. **S**
    - Keep found letters on the field (faded, still tappable and wrong), so every ask has four choices and the last is not a gift. **M**
    - In Play, do not light the answer as the game opens. **S**

---

## Covered

`blend-it`, `compound-words`, `holiday-words`, `picture-word`, `read-reveal`, `rhyme-basket`, `rhyme-time`, `sentence-builder`, `sight-memory`, `sight-pop`, `slide-sled`, `spelling-bee`, `word-family`, `dreidel-letters`.

Could not find: none.

## Not checked

- Anything on a real screen: whether a hint is in fact cut off by the next tap, how the 8 s ring looks in `rhyme-basket`, and the one-spot finish of `read-reveal`. No browser tests were run, by instruction.
- The first-time "how to play" card for each game (`src/core/tutorials.ts`, `src/scenes/activities/TutorialOverlay.ts`): whether it shows the real game and how it sits with the opening hold.
- Family note 5 (a level carried from one game to another) is read from `src/core/progress.ts`; it was not run.
- Whether each spoken line has a recording or falls back to the device voice.
