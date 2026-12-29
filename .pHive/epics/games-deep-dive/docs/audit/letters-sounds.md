# Letters and sounds: game audit

Family `letters-sounds`, 16 games, read on branch `feat/games-deep-dive` (1.1.2 rules in place). Rubric: `RUBRIC.md` in this folder.

## How to read this

- **Measured** means a throwaway unit probe ran the real rule classes (2,000 seeded games a level unless said). Its numbers are in `/pantheon/scratch/kids-learning-app/games-deep-dive/letters-sounds-probe.txt`. The probe file is deleted.
- **Read** means taken from the code, not run. Nothing here was run in a browser, so nothing about timing on a real tablet, sound quality or how a picture looks was checked.
- Paths are short. Rules are under `src/core/activities/` (`rules.ts`, `letters/`, `calm/`, `finds/`), views under `src/scenes/activities/` (`letters/`, `calm/`), the shared panel is `src/scenes/activities/ActivityScene.ts`. `worlds.ts`, `skills.ts`, `progress.ts`, `listen.ts` and `lines.ts` are in `src/core/`. Each game's section gives its two full paths.
- "Random taps" is a child who taps any choice on screen, the same one again if it comes up. "Try each once" is a child who never repeats a wrong choice in a round. "Same place" is tapping the first choice shown, every time.

How `letters-sounds.json` fills its fields:

- `choices` is `null` for a level that does not exist (sound-bee L3) and for hush-song, which has no answer to choose. For sound-bench, which has no levels, it gives the first boards (2 tiles), then the usual board (3). For syllable-clap it is the 6 taps the drum counts.
- `eliminates` is true when trying each choice in turn reaches the answer at no cost.
- `sameTapFinishes` is false everywhere: measured, tapping the same place finishes at most 7% of games, because the answer moves and a wrong choice stays wrong.
- `randomTapsToFinish` is the measured mean at L1. For abc-train it is drops. For syllable-clap it is about 16 tries of 1 to 4 taps. For sound-bench it is the median of a first sitting.
- `questionHeld` is true when every question that is asked is held, even if (letter-leaves, first-sound-hunt) it is only asked once, in the opening.

## What every game in this family shares

These hold for each game below unless its section says otherwise.

1. **Wrong tries climb one ladder.** First and second wrong try: a spoken hint. Third and later: the hint and the answer lit with a gold ring for about 3 seconds (`rules.ts:47-55`, `rules.ts:90-93`, `ActivityScene.ts:922-939`). Measured in every game with a wrong answer: the same wrong answer four times returns `say, say, show, show`.
2. **A wrong try costs nothing and changes nothing.** The wrong choice stays where it is and stays tappable, the round is not re-dealt, no point is lost (`rules.ts:69-70`, `letters/choice.ts:23-29`). Measured: after four wrong taps the choices, the round and the points were unchanged in every choice game. So every game here can be finished by elimination.
3. **"Wrong until it lights" always works.** After a wrong tap the next tap waits until the hint ends or 2.2 seconds, whichever is first (`ActivityScene.ts:928`, `ActivityScene.ts:691-712`, `listen.ts:32`). A new line cuts off the one being said (`lines.ts:216-222`), so a hint longer than about 2 seconds is cut by the next wrong tap. Three wrong taps in about 4.5 seconds light the answer: at most 4 taps a round in any tap game here, with no understanding (read, not timed in a browser).
4. **The opening is held.** The intro and the first question are said before a tap counts (`ActivityScene.ts:414-419`). Later rounds are held only where the view asks with `hear` (`ActivityScene.ts:733-737`); each section says which.
5. **The idle pointer.** In the `numbers`, `woods`, `shore` and `maker` worlds a gold ring appears on the right answer after 8 seconds with no progress, with no wrong try needed (`ActivityScene.ts:974-982`, restarted after a hold at `ActivityScene.ts:722-726`). In this family that is `letter-leaves` and `first-sound-hunt` (world `woods`, `worlds.ts:1664`, `worlds.ts:1693`, `worlds.ts:1703`). The other 14 are in `letters` (`worlds.ts:174`) or `calm` (`worlds.ts:866`), where the ring is off.
6. **Levels.** A new game starts at the level for the child's band: A lowest, B middle, C to E highest (`progress.ts:1435-1441`, `skills.ts:277-282`). After each round: up when 4 of the last 5 rounds at this level were right first time, down when 3 of the last 5 needed the lit answer (`skills.ts:294-299`, `ActivityScene.ts:1128-1136`). The move shows the next time the game opens (`ActivityScene.ts:394`). The Easy and Hard buttons jump to the lowest and highest level (`ActivityScene.ts:600-606`). A game with 4 rounds moves a child up after one clean game.
7. **Play mode** plays the same rules at the child's level and never moves the level (`ActivityScene.ts:362-367`, `progress.ts:1470-1474`). No rule or view in this family accepts more in Play. The one difference: the two woods walks light the first answer once as they open (`CollectView.ts:146`).
8. **Praise.** Right answer: a tap sound (a sparkle when a round ends), the points star pops and counts up one, and one of four lines at random: "Yes!", "You got it!", "Great job!", "Hooray!" (`ActivityScene.ts:915`, `letters/kit.ts:79-85`, `ActivityScene.ts:893-897`, `activity.yes.1` to `activity.yes.4`). Finish: an "All done!" banner with 14 little stars and a finish sound, a big star, "Good job! All done!", a level-up line if the level rose, then the game's own closing line (`ActivityScene.ts:1000-1046`, `ActivityScene.ts:1092`). Only the yes line varies.
9. **First open.** An animated three-step how-to card plays once per game and again from the "?" button (`ActivityScene.ts:433-436`, `src/core/tutorials.ts`). Not checked in detail.
10. **Bare letter sounds are recorded.** Measured: `soundsRecorded()` is true, so `letter-sounds` and `first-sound` play all 3 levels (`letters/phonics.ts:52-54`).

## Summary

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 (measured mean) | Verdict |
| --- | --- | --- | --- |
| abc-train | 1 / 2 / 5 | 3 drops, no wrong move exists | choices |
| find-letter | 3 / 4 / 6 | 12 | good |
| first-sound | 2 / 3 / 4 | 8 | choices |
| first-sound-hunt | 6 things / 6 / 6 in 2 baskets | 8.5 | slow |
| hush-song | no wrong answer | 30 (7 if tapped straight) | slow |
| letter-dice | 3 / 4 / 6 | 15 | good |
| letter-leaves | 3 / 5 / 6 leaves | 6 | easier |
| letter-pairs | 2 / 3 / 4 | 8 | choices |
| letter-sounds | 3 / 3 / 3 | 12 | good |
| letter-tiles | 3 / 5 / 7 tiles | 9, no wrong tap exists | judge |
| letter-wheel | 26 / 26 / 26 | 236 (36 by waiting for the light) | easier |
| missing-letter | 3 / 3 / 3 | 9 | choices |
| sound-bee | 3 / 4 | 15 | good |
| sound-bench | 2 then 3 tiles | 39 median, 13% of sittings never end | judge |
| sound-match | 2 / 4 / 6 cards | 10 | choices |
| syllable-clap | 1 to 6 drum taps | about 16 tries | judge |

---

## abc-train

Rules `src/core/activities/letters/abc-train.ts`. View `src/scenes/activities/letters/AbcTrainView.ts`. Levels `content/letters/levels.json:201`.

1. **Ask.** "What comes after B?" Capital letters ride train cars with some cars empty; she drags a loose letter to its car, or taps the letter and then the car (`AbcTrainView.ts:53-61`, `AbcTrainView.ts:83-87`, `AbcTrainView.ts:109-116`).
2. **Answers on screen.** L1: 1 loose letter and 1 empty car in a run of 4. L2: 2 letters, 2 empty cars in a run of 6. L3: 5 letters, 5 empty cars, all shuffled (`abc-train.ts:46-54`, levels.json). 3 rounds at each level.
3. **After a wrong try.** The letter floats home and shakes; cars and letters stay (`AbcTrainView.ts:155-158`). Nothing is lost. A drop on a car that already has its letter is ignored, not wrong (`abc-train.ts:71`).
4. **Know-nothing finish.** Measured at L1: of every letter on every car, 1 move is right, 0 are wrong, 3 are ignored. **No wrong move exists at L1**; 3 drops finish the game. L2: random drops of a loose letter on an empty car finish in 8.9 on average (worst 21). L3: 45 on average (worst 92). (a) Same tap: no, it takes a letter and a car. (c) Fast taps: held at the opening and at each new train (`AbcTrainView.ts:190`).
5. **Listening.** Each new train: `letters.train.after` plus the letter name, or `letters.train.first` / `letters.train.before`, held with `hear` (`AbcTrainView.ts:190`). Within a train (L2, L3) the next question is not said: only the placed letter's name (`AbcTrainView.ts:165-168`). The question is pictured: the train shows its letters and its gap.
6. **Help.** First and second wrong: the question again ("What comes after" and the letter) (`AbcTrainView.ts:145`). Third: the same, and the loose letter for the first empty car is lit (`AbcTrainView.ts:146-149`). The hint always asks about the first empty car, even when she was trying a different car (`abc-train.ts:63-66`). Nothing counts the letters aloud up to the gap. When a train is full it says its letters in order (`AbcTrainView.ts:176`), which is the one teaching moment and comes after the answer.
7. **Judging.** Right is the letter on its own car (`abc-train.ts:73`). Any order of cars is accepted at L3. A drop within 80 px across and 105 px up or down of a car's middle counts as on it (`AbcTrainView.ts:123-126`). Nothing wrong passes. Play accepts the same.
8. **Levels.** More gaps, then every car empty and shuffled. Runs start anywhere from A to V (`abc-train.ts:28`, `abc-train.ts:38`). Move up: shared rule; a "round" is a whole train.
9. **Too hard for 3 to 4?** L1 no: it cannot be failed. L2 and L3 need the alphabet order by heart. Loose letters are 112 px circles on a 1180 px wide screen, cars 120 px (`letters/layout.ts:122-126`); dragging is optional.
10. **Praise.** Each letter placed: its name. Full train: "Toot toot! All aboard!", the letters said in order, the train rolls off, then a yes line (`AbcTrainView.ts:176-188`). Finish: `letters.train.done`.
11. **Verdict: `choices`.**
    - L1 gets two or three loose letters for its one empty car, so there is something to choose (S).
    - On the second wrong try, say the run aloud up to the gap and light each car as it is said ("A, B, ...") (M).
    - The hint asks about the car she just tried, not always the first empty one (S).

## find-letter

Rules `src/core/activities/letters/find-letter.ts`. View `src/scenes/activities/letters/FindLetterView.ts`. Levels `content/letters/levels.json:3`.

1. **Ask.** "Can you find the letter B?" Capital letters on flowers; tap one (`FindLetterView.ts:34-37`).
2. **Answers on screen.** L1: 3 flowers, and the letter is shown on a sign to match by shape. L2: 4, voice only. L3: 6, with look-alike pairs E/F, O/Q, M/W (`find-letter.ts:29-53`, `find-letter.ts:17-24`). 4 rounds.
3. **After a wrong try.** The flower shakes and stays (`FindLetterView.ts:89`). Shared rules 1 and 2.
4. **Know-nothing finish.** Measured, random taps: 12 at L1 (worst 36), 16 at L2, 24 at L3. Try each once: 8, 10, 14 on average. Same place: finishes 1.2% of games at L1. Fast taps: held at the opening and each round (`FindLetterView.ts:102`).
5. **Listening.** `letters.find.ask` plus `letters.name.<letter>`, held with `hear`. Pictured at L1 only (the sign, `FindLetterView.ts:46-54`).
6. **Help.** L1, first and second wrong: "Look at the shape on my sign. Find the flower that matches." L2 and L3: "Listen again, and look closely. Some letters look alike!" (`FindLetterView.ts:83`). **At L2 and L3 the hint says "Listen again" and the letter is not said again**; she has to tap the guide to hear it. Third wrong: "B, like ball." and the flower is lit (`FindLetterView.ts:83-87`). The L1 hint points at a real strategy (match the sign); nothing else teaches.
7. **Judging.** Tap only; exact letter (`letters/choice.ts:23-29`).
8. **Levels.** More flowers, the sign goes away, look-alikes arrive. Shared move-up rule; 4 rounds, so one clean game moves up.
9. **Too hard for 3 to 4?** L1 no: shape matching with three big flowers (154 px tap area, `letters/layout.ts:32`, `FindLetterView.ts:71`). L2 on needs letter names.
10. **Praise.** The flower spins and grows, a yes line (`FindLetterView.ts:92-97`). Finish: `letters.find.done`.
11. **Verdict: `good`.**
    - The L2 and L3 hint says the letter's name again after "Listen again", as letter-dice does (S).

## first-sound

Rules `src/core/activities/letters/first-sound.ts`. View `src/scenes/activities/letters/FirstSoundView.ts`. Levels `content/letters/levels.json:184`.

1. **Ask.** A picture floats up and its word is said ("Sun."); tap the letter the word starts with (`FirstSoundView.ts:29-32`, `FirstSoundView.ts:98`).
2. **Answers on screen.** L1: 2 letters. L2: 3. L3: 4, one a similar sound (b/p, d/t, f/v, m/n, g/c) (`first-sound.ts:52-61`). 4 rounds. **L1 is a coin flip.**
3. **After a wrong try.** The stone shakes and stays (`FirstSoundView.ts:80`).
4. **Know-nothing finish.** Measured, random taps: 8 at L1 (worst 22), 12 at L2, 16 at L3. Try each once: 6 at L1, worst 8. Same place: 5.7% of games at L1. Fast taps: held (`FirstSoundView.ts:98`).
5. **Listening.** The word (`words.<word>`) is said and held. The question itself ("tap the letter its word starts with") is said only in the intro (`letters.first.intro`). Pictured: yes, the word's picture; tapping it says the word again (`FirstSoundView.ts:47-50`).
6. **Help.** Every wrong try: "Listen to the very start of the word.", the word, then **the first sound on its own** ("Sss.") (`FirstSoundView.ts:74`). Third: the same and the stone is lit. This does teach the listening half. It also gives the answer's sound on the first wrong try, so what is left is knowing which letter says it.
7. **Judging.** The word's first letter; words starting sh, ch, th, kn, wh, ph are left out and no other choice makes the same sound (c, k, q) (`first-sound.ts:27`, `first-sound.ts:55-58`). Read, not measured: only the five pairs above are kept apart at L1, so b can sit beside d.
8. **Levels.** More letters, then a near sound. Shared move-up rule. For any five rounds, a child guessing between two has 4 of 5 right first time about 19% of the time (binomial, not measured), so guessing does move her up.
9. **Too hard for 3 to 4?** Yes without letter sounds: she has to hear the first sound and know its lowercase letter. Stones are big (172 by 148 px, `letters/layout.ts:113`).
10. **Praise.** The stone hops onto the pad, "Sss. Sun.", a yes line (`FirstSoundView.ts:86-93`). Finish: `letters.first.done`.
11. **Verdict: `choices`.**
    - L1 shows 3 letters (S).
    - The first wrong try says the word slowly only; the bare sound comes on the second (S).

## first-sound-hunt

Rules `src/core/activities/finds/walks.ts:143-196` on the collect engine `src/core/activities/finds/collect.ts`. View `src/scenes/activities/WalksViews.ts:314-337` on `src/scenes/activities/CollectView.ts`.

1. **Ask.** "Find things that start with S, like sun." Six pictures lie in a field; tap one and the guide walks to it (`WalksViews.ts:331`, `CollectView.ts:283-289`). L3: tap a thing, then tap the basket with its letter.
2. **Answers on screen.** L1: 6 pictures, 3 right, a sound you can hold (m, s, f). L2: the same with a stop sound (b, d, p, c). L3: 6 pictures for two baskets, 3 each, no distractors (`walks.ts:164-169`, measured).
3. **After a wrong try.** The picture shakes and stays (`CollectView.ts:314-318`). In L3 the guide keeps holding the thing (`collect.ts:118-128`).
4. **Know-nothing finish.** Measured, random taps: 8.5 at L1 and L2 (worst 32); try each once 6.3, worst 12. L3: 18 taps counting pick-up and basket. **And the idle pointer: after 8 seconds with no progress a gold ring sits on the next right picture, with no wrong try at all** (shared rule 5; read, not run). Wait, tap the ring, three times, and the game is done.
5. **Listening.** The ask is said once, in the opening, and held there (`CollectView.ts:154-156`). The sound is given as a letter name and a key word ("S, like sun.", `letters.sound.<letter>`), never as the bare sound, though recordings of the bare sounds exist (`letters.phoneme.*`). Pictured: the basket shows the letter (`WalksViews.ts:323-329`). A picture's word is not said until it is tapped.
6. **Help.** Wrong: the tapped thing's word ("Dog."), "Hmm, listen to how it starts. We want", "S, like sun." (`WalksViews.ts:332`). Third: the same and the next right picture is lit (`CollectView.ts:312`, `CollectView.ts:431-434`). Saying the tapped word lets her compare; that is the teaching here.
7. **Judging.** A picture is right when its word's first sound is the basket's (`walks.ts:149-159`, `collect.ts:101`). Nothing wrong passes. Words with a blend count by their first letter (star, stop, flag, frog). Play: the same, plus the first answer lit once at the start (`CollectView.ts:146`).
8. **Levels.** Held sounds, then stop sounds, then two sounds sorted into two baskets (never two that are easy to mix up, `walks.ts:172-181`). Shared move-up rule; a round is a filled basket, so L1 and L2 have one round a game.
9. **Too hard for 3 to 4?** Yes: she has to name six pictures to herself and hear how each starts. Tap areas are 116 px (`CollectView.ts:259`).
10. **Praise.** The thing flies to the basket and its word is said (`WalksViews.ts:333`, `CollectView.ts:393`). Finish: `woods.first-sound-hunt.done`. One keepsake goes on the finds shelf (`src/core/finds.ts:109-110`).
11. **Verdict: `slow`.**
    - No idle pointer in a learning walk until the third wrong try (S; the same switch covers `letter-leaves`).
    - Ask and hint with the bare sound ("sss") as well as the letter name (S).
    - Tapping a picture says its word first, and a second tap picks it, so she can listen before choosing (M).

## hush-song

Rules `src/core/activities/letters/hush-song.ts`. View `src/scenes/activities/letters/HushSongView.ts`. One level (`src/core/skills.ts:195`).

1. **Ask.** A story with no wrong answer: tap the sleepy owlet, then tap each of three glowing landmarks twice (once to hear its sound, once to free its note): the brook says "buh, buh, buh", the pines "shhh", the chime "chuh, chuh, chuh" (`hush-song.ts:44-48`, `hush-song.ts:94-108`).
2. **Answers on screen.** The owlet, 3 landmarks and 3 decoys (two rocks, a mushroom). Decoys only boop (`hush-song.ts:111-113`, `HushSongView.ts:31-35`).
3. **After a wrong try.** There is none.
4. **Know-nothing finish.** Measured: 7 taps straight through; random taps over the 7 tap places finish in 30 on average (worst 80). (c) **A fast second tap on a landmark frees its note and cuts the sound off**: the first tap says the sound, the second starts the owlet's thank-you line, and a new line stops the one being said (`HushSongView.ts:300-327`, `lines.ts:216-222`). The three sounds are the only thing this game teaches, and nothing holds a tap while they are said.
5. **Listening.** The opening (owlet yawn, "My hush-song lost its notes!", "Tap the sleepy owlet") is held up to 12 seconds (`ActivityScene.ts:410-413`, `HushSongView.ts:92`). Not checked: whether those three lines fit inside 12 seconds. The landmark sounds (`letters.phoneme.b.bounce`, `letters.phoneme.sh.long`, `letters.phoneme.ch.bounce`) are not held. Every landmark is ringed in gold from the start of the hunt (`HushSongView.ts:267`, `HushSongView.ts:284-288`).
6. **Help.** None needed.
7. **Judging.** Any order. Nothing is refused.
8. **Levels.** One. **After the first finish the game is gone**: later visits show the owlet asleep, one tap plays the lullaby again, nothing can be found and the panel never says "All done" (`HushSongView.ts:69`, `HushSongView.ts:86-90`, `HushSongView.ts:429-434`).
9. **Too hard for 3 to 4?** No. Big tap areas (140 to 300 px, `HushSongView.ts:25-29`), nothing to read, no time limit.
10. **Praise.** Each note: a little tune, the note flies to the nest, the owlet thanks her by landmark. End: the notes play their sounds and show their letters, a 12 second lullaby with hearts, a wing-hug, "Goodnight, friend.", then `hush.done` (`HushSongView.ts:347-382`).
11. **Verdict: `slow`.**
    - The second tap on a landmark waits until its sound has been said (S).
    - On later visits, play the hunt again with the next three sounds instead of only the lullaby (L).

## letter-dice

Rules `src/core/activities/letters/letter-dice.ts`. View `src/scenes/activities/letters/LetterDiceView.ts`. Levels `content/letters/levels.json:420`.

1. **Ask.** "Tap the die with the letter B." Tap one die (`LetterDiceView.ts:36-39`).
2. **Answers on screen.** L1: 3 dice with the letter on a sign. L2: 4, voice only. L3: 6 with look-alikes (`letter-dice.ts:31-55`). 5 rounds.
3. **After a wrong try.** The die shakes and stays (`LetterDiceView.ts:98`).
4. **Know-nothing finish.** Measured, random taps: 15 at L1 (worst 41), 20 at L2, 30 at L3. Try each once: 10, 12.5, 17. Same place: 0.3% at L1. Fast taps: held (`LetterDiceView.ts:112`).
5. **Listening.** `letters.dice.ask` plus the letter name, held. Pictured at L1 (the sign).
6. **Help.** First and second wrong: the sign hint (L1) or "Listen again, and look closely. Some letters look alike!" and **the letter's name again** (`LetterDiceView.ts:89-92`). Third: the name, "B, like ball." and the die lit.
7. **Judging.** Tap only; exact letter. Below L3 no two dice on the table are a look-alike pair (`letter-dice.ts:48-50`).
8. **Levels.** As find-letter. 5 rounds, so one game with 4 clean rounds moves up.
9. **Too hard for 3 to 4?** L1 no (shape match, 160 px tap areas, `letters/layout.ts:272`). It is the same skill as find-letter with dice for flowers.
10. **Praise.** The die rolls over, a yes line (`LetterDiceView.ts:102-107`). Finish: `letters.dice.done`.
11. **Verdict: `good`.** No change needed.

## letter-leaves

Rules `src/core/activities/finds/walks.ts:21-48` on `src/core/activities/finds/collect.ts`. View `src/scenes/activities/WalksViews.ts:59-127` on `src/scenes/activities/CollectView.ts`.

1. **Ask.** "Let's spell this word. Cat." Leaves with small letters lie in a field; tap the word's letters in order (`WalksViews.ts:110-111`, `walks.ts:41-44`).
2. **Answers on screen.** L1: 3 leaves, only the word's own letters. L2: 5 (two extra consonants). L3: a four-letter word and 6 leaves, with a question mark instead of the picture until the word is spelled (`walks.ts:23-28`, measured). One word a game.
3. **After a wrong try.** The leaf shakes and stays (`CollectView.ts:314-318`).
4. **Know-nothing finish.** Measured, random taps: 5.9 at L1 (worst 23), 11.7 at L2, 17.6 at L3. Try each once: 4.5, worst 6, at L1. **And the idle pointer lights the next right leaf after 8 seconds** (shared rule 5; read, not run).
5. **Listening.** The word is said once in the opening and held there. Nothing is asked for the second and third letters (`WalksViews.ts:111`). Pictured: the word's picture and one blank line per letter; **the word itself is never shown**, so at L1 she spells from memory (`WalksViews.ts:88-109`).
6. **Help.** Wrong: "Not that leaf. Listen for this sound." then "C, like cat." (`WalksViews.ts:112`). That is the wanted letter's name, not its sound, so the hint hands over the answer to a child who knows letter names and tells nothing to one who does not. Third: the right leaf lit.
7. **Judging.** The next letter of the word only; any other leaf is wrong, even a later letter of the word (`collect.ts:97-107`). Play: the same, with the first leaf lit once at the start.
8. **Levels.** More leaves, then four-letter words with no picture. **Five of the eight four-letter words cannot be spelled by listening for one sound a letter** (fish, duck, ship, cake, tree; `content/words/four.json`), while the hint still says "Listen for this sound". Move up: shared rule; a round is one letter.
9. **Too hard for 3 to 4?** Yes. It asks for a word spelled in order from memory at the first level.
10. **Praise.** Each letter: its name, and the leaf flies to its line. End: "You spelled it!", the word, each letter, the word again (`WalksViews.ts:117-125`, `letters/kit.ts:48-50`). Finish: `woods.letter-leaves.done`.
11. **Verdict: `easier`.**
    - L1 writes the word faintly on the sign's lines so she matches each leaf to it; L2 keeps today's L1 (S).
    - The hint says the bare sound ("kuh") before the letter name (S).
    - No idle pointer before the third wrong try (S, with `first-sound-hunt`).

## letter-pairs

Rules `src/core/activities/letters/letter-pairs.ts`. View `src/scenes/activities/letters/LetterPairsView.ts`. Levels `content/letters/levels.json:126`.

1. **Ask.** "Which pot is for little c?" A seed shows a small letter; drag it to the pot with its capital, or tap the pot (`LetterPairsView.ts:38-41`, `LetterPairsView.ts:65`, `LetterPairsView.ts:88-94`).
2. **Answers on screen.** L1: 2 pots, pairs that look alike (C c, O o, S s). L2: 3 pots, any letter but b, d, p, q. L3: 4 pots, pairs that look different (A a, G g) and b, d, p, q (`letter-pairs.ts:16-26`, `letter-pairs.ts:39-52`). 4 rounds. **L1 is a coin flip.**
3. **After a wrong try.** The seed floats home, the pot shakes, both pots stay (`LetterPairsView.ts:112-117`).
4. **Know-nothing finish.** Measured, random taps: 8 at L1 (worst 28), 12 at L2, 16 at L3. Try each once: 6 at L1, worst 8. Same place: 6.7% at L1. Fast taps: held (`LetterPairsView.ts:140`).
5. **Listening.** `letters.pairs.ask` plus the letter name, held. Pictured: the seed shows the small letter; tapping the seed says its name (`LetterPairsView.ts:76-78`).
6. **Help.** Every wrong try: "Look for the big letter that matches. Little and big say the same name:" and the name (`LetterPairsView.ts:106`). Third: the pot lit. Nothing shows the big and little letter side by side.
7. **Judging.** The pot whose capital matches. A drop within 110 px across and 125 px up or down of a pot counts (`LetterPairsView.ts:91`). Nothing wrong passes.
8. **Levels.** More pots; alike pairs, then any, then unlike pairs. Shared move-up rule; with two pots a guesser moves up often (see first-sound, row 8).
9. **Too hard for 3 to 4?** L1 no: C and c look the same. L3 yes (b, d, p, q).
10. **Praise.** The seed drops in, a sprout pops up, a yes line (`LetterPairsView.ts:124-136`). Finish: `letters.pairs.done`.
11. **Verdict: `choices`.**
    - L1 shows 3 pots (S).
    - On the third wrong try, show the capital and the small letter side by side and say the name, then let her place it (M).

## letter-sounds

Rules `src/core/activities/letters/letter-sounds.ts`. View `src/scenes/activities/letters/LetterSoundsView.ts`. Levels `content/letters/levels.json:143`.

1. **Ask.** The bee says a sound ("Sss."); tap the letter that makes it (`LetterSoundsView.ts:39-42`).
2. **Answers on screen.** 3 cards at every level. L1: held sounds (m, s, f, l, n, r). L2: stop sounds (b, d, t, p, k, g). L3: short vowels (`letter-sounds.ts:24-42`). 4 rounds.
3. **After a wrong try.** The card shakes and stays (`LetterSoundsView.ts:86`).
4. **Know-nothing finish.** Measured, random taps: 12 at every level (worst 36). Try each once: 8, worst 12. Same place: 1.4%. Fast taps: held (`LetterSoundsView.ts:106`).
5. **Listening.** `letters.phoneme.<letter>` (the founder's recordings), held. Not pictured, by design. Tapping the bee says it again (`LetterSoundsView.ts:44-49`).
6. **Help.** Every wrong try: "Listen again. Which letter says" and the sound (`LetterSoundsView.ts:80`). Third: the card lit. After a right answer the letter's name and sound are said together ("S. Sss.", `LetterSoundsView.ts:96`), which is where the pairing is taught: after the answer, not before.
7. **Judging.** Exact letter. Read, not measured: the other two cards come from the same level set, so "mmm" and "nnn" can share a board at L1 (`letter-sounds.ts:36-39`).
8. **Levels.** Only the letters change; never a fourth card. Shared move-up rule.
9. **Too hard for 3 to 4?** Yes unless she already knows some letter sounds: nothing introduces a sound before it is asked. Cards are 180 px (`letters/layout.ts:105`).
10. **Praise.** The card pops, the bee flies to it, "S. Sss.", a yes line. Finish: `letters.sounds.done`.
11. **Verdict: `good`.**
    - L2 and L3 show 4 cards, as sound-bee does (S).

## letter-tiles

Rules `src/core/activities/letters/letter-tiles.ts`. View `src/scenes/activities/letters/LetterTilesView.ts`. Levels `content/letters/levels.json:403`.

1. **Ask.** A picture and its word said ("Cat."), empty slots, letter tiles below; drag each tile into its slot, or tap a tile (`LetterTilesView.ts:52-57`, `LetterTilesView.ts:135-159`).
2. **Answers on screen.** L1: a 3-letter word and its own 3 tiles. L2: 5 tiles (two extra). L3: a 4-letter word and 7 tiles (`letter-tiles.ts:27-34`, `letter-tiles.ts:41-46`). 3 rounds, 4 at L3.
3. **After a wrong try.** The tile floats home; everything stays (`LetterTilesView.ts:171-174`). The wrong count starts again after each right tile (`letter-tiles.ts:66`).
4. **Know-nothing finish.** **A tapped tile goes by itself to the slot it belongs in** (`letter-tiles.ts:74-79`, `LetterTilesView.ts:135-143`). Measured at L1: tapping every tile once, in any order, finished all 2,000 games in 9 taps with 0 wrong tries. **L1 cannot be got wrong by tapping.** L2: tapping every tile once finishes in 13.5 taps with 4.5 wrong tries (the two extras). L3: 25.6 taps. Fast taps: held at each new word (`LetterTilesView.ts:202`).
5. **Listening.** The word, held. Pictured: the picture; tapping it says the word again (`LetterTilesView.ts:77-81`). The name plate says "Build the word you see", but no word is shown, only its picture.
6. **Help.** Every wrong try: "Listen again. Which letter goes in the empty slot?" and the word (`LetterTilesView.ts:164`). Third: the tile for the first empty slot lit (`LetterTilesView.ts:165-169`).
7. **Judging.** By drag, a tile is right only on its own slot (`letter-tiles.ts:61-71`); a drop within about 78 px of a slot counts (`LetterTilesView.ts:153`). By tap, any tile of the word is right in any order, so order and position are never tested. The unit test holds this in place ("the tiles spell the word in any order", `tests/unit/letter-tiles.test.ts:34`).
8. **Levels.** Extra tiles, then four-letter words (five of the eight cannot be sounded out letter by letter, see letter-leaves row 8). Shared move-up rule; a round is a word.
9. **Too hard for 3 to 4?** L1 no, because it asks nothing. With real judging it is a spelling game for 5 and up. Tiles are 124 px (`letters/layout.ts:239-241`).
10. **Praise.** Each tile: its letter name. Full tray: a big check mark, "You spelled it!", the word, each letter, the word (`LetterTilesView.ts:195-196`). Finish: `letters.tiles.done`.
11. **Verdict: `judge`.**
    - A tapped tile is right only when it is the next letter, left to right; any other tile is a wrong try (S, with its unit test).
    - L1 writes the word faintly in the slots as a model to copy, since L1 then asks something (S).

## letter-wheel

Rules `src/core/activities/letters/letter-wheel.ts`. View `src/scenes/activities/letters/LetterWheelView.ts`. Levels `content/letters/levels.json:43`.

1. **Ask.** "Let's spell cat." A picture, empty blocks, and all 26 small letters on a wheel; tap each letter in order (`LetterWheelView.ts:49-52`, `letter-wheel.ts:44-54`).
2. **Answers on screen.** 26 at every level (`LetterWheelView.ts:33-41`). 3 words; 3 letters each at L1 and L2, 4 at L3.
3. **After a wrong try.** The letter shakes; nothing fills (`letter-wheel.ts:47`). The wrong count starts again after each right letter (`letter-wheel.ts:52`).
4. **Know-nothing finish.** Measured, random taps: 236 at L1 and L2 (worst 471), 309 at L3. "Wrong until it lights, then the lit letter": 36 taps at L1, 48 at L3. Fast taps: held at each new word (`LetterWheelView.ts:127`).
5. **Listening.** `letters.wheel.ask` plus the word, held. Between letters: the placed letter's name and "What comes next?", not held (`LetterWheelView.ts:111`). Pictured: the picture only.
6. **Help.** L1, every wrong try: the wanted letter by name with a word ("C, like cat."), which is the answer said aloud (`LetterWheelView.ts:93`). L2 and L3: "Say the word slowly, and listen for each sound." with no more help until the third try lights the letter. For cake, tree, ship, fish and duck, listening for each sound does not give the spelling.
7. **Judging.** The next letter of the word, exactly.
8. **Levels.** L2 drops the spoken letter; L3 uses four-letter words. The wheel never gets smaller. Shared move-up rule; a round is a word.
9. **Too hard for 3 to 4?** Yes. Spelling from memory, 26 lowercase letters, each a 74 px circle on a 1180 px wide screen (`letters/layout.ts:50`), three or four steps a word.
10. **Praise.** The letter hops into its block; a full word gets the check mark and is spelled aloud (`LetterWheelView.ts:119-120`). No yes line between words. Finish: `letters.wheel.done`.
11. **Verdict: `easier`.**
    - L1's wheel shows 8 letters (the word's own and five others), L2 13, L3 all 26 (M).
    - Take cake, tree, ship, fish and duck out of this game's four-letter list, or change the L3 hint so it does not say to listen for each sound (S).

## missing-letter

Rules `src/core/activities/letters/missing-letter.ts`. View `src/scenes/activities/letters/MissingLetterView.ts`. Levels `content/letters/levels.json:89`.

1. **Ask.** A picture, its word said, and the word written with one letter missing ("_ a t"); pop the bubble with the missing letter (`MissingLetterView.ts:28-31`, `MissingLetterView.ts:47-51`).
2. **Answers on screen.** 3 bubbles at every level. L1: the first letter is missing. L2: the last. L3: the middle vowel (`missing-letter.ts:29-39`). 3 rounds.
3. **After a wrong try.** The bubble shakes and stays (`MissingLetterView.ts:83`).
4. **Know-nothing finish.** Measured, random taps: 9 at every level (worst 35). Try each once: 6, worst 9. Same place: 4%. Fast taps: held (`MissingLetterView.ts:106`).
5. **Listening.** The word, held. Pictured: the picture and the written word with its gap; tapping the picture says the word again (`MissingLetterView.ts:42-45`).
6. **Help.** First and second wrong: "Say the word slowly. Which sound is missing?" and **the word is not said again** (`MissingLetterView.ts:77`). Third: the letter by name ("C, like cat.") and the bubble lit.
7. **Judging.** Exact letter. A wrong bubble never makes another word from the lists, and consonants are only offered against consonants, vowels against vowels (`missing-letter.ts:22-26`).
8. **Levels.** Only the gap moves. Never more bubbles, never more rounds. Shared move-up rule; with 3 rounds a game it takes two games.
9. **Too hard for 3 to 4?** Yes. It needs the sounds of a word pulled apart and matched to written letters. Bubbles are 148 px (`letters/layout.ts:85`).
10. **Praise.** The bubble pops, the letter drops into the gap, a yes line, the whole word said (`MissingLetterView.ts:89-107`). Finish: `letters.missing.done`.
11. **Verdict: `choices`.**
    - 4 bubbles at L2, 5 at L3, and 4 rounds a game (S).
    - The first hint says the word slowly again, sound by sound, with the gap's sound left as a pause (M).

## sound-bee

Rules `src/core/activities/letters/letter-sounds.ts` (kind `sound-bee`). View `src/scenes/activities/letters/LetterSoundsView.ts` (`ActivityScene.ts:217`). Levels `content/letters/levels.json:180`.

1. **Ask.** As letter-sounds: the bee says a sound, tap its letter. Letters are s, a, t, p, i, n only.
2. **Answers on screen.** L1: 3 cards, 5 rounds. L2: 4 cards, 6 rounds. Two levels (`src/core/skills.ts:181`).
3. **After a wrong try.** As letter-sounds.
4. **Know-nothing finish.** Measured, random taps: 15 at L1 (worst 38), 24 at L2. Try each once: 10 and 15. Same place: 0.5% at L1. Held.
5. **Listening.** `letters.phoneme.<letter>`, held with `hear` (`LetterSoundsView.ts:106`).
6. **Help.** As letter-sounds (`LetterSoundsView.ts:80`).
7. **Judging.** Exact letter.
8. **Levels.** A fourth card and a sixth round. Shared move-up rule.
9. **Too hard for 3 to 4?** As letter-sounds: yes without some letter sounds. It sits beside the Sound Bench, which is where those six sounds are introduced (`worlds.ts:187-209`).
10. **Praise.** As letter-sounds.
11. **Verdict: `good`.** No change needed.

## sound-bench

Rules `src/core/activities/letters/sound-bench.ts` with the ladder `src/core/activities/letters/phonemeLadder.ts` and the path `src/core/activities/letters/readingPath.ts`. View `src/scenes/activities/letters/SoundBenchView.ts`. No level table.

1. **Ask.** It opens on a path of stones; tap the glowing one. Then "Which letter says sss?" with a mouth card showing how the sound is made; tap a tile (`SoundBenchView.ts:229-269`, `SoundBenchView.ts:312-319`). Once two picture words can be read, a sitting ends on one word: slide under its sounds, then tap its picture (`sound-bench.ts:107-114`).
2. **Answers on screen.** Measured for a new child on the first stone (s, a): the first two boards have 2 tiles, the next four have 3. A board after two misses in a row has 2 (`sound-bench.ts:41-43`, `sound-bench.ts:97`). The word step has 2 pictures. The Easy and Hard buttons are shown (`src/core/skills.ts:180`) but nothing in the bench reads the level.
3. **After a wrong try.** The tile shakes and stays; the miss is written to the child's record (`sound-bench.ts:125-128`, `SoundBenchView.ts:450-451`). **Two misses in a row on a sound add two more rounds to the sitting**: an easy sound, then the missed one again on a 2-tile board (`phonemeLadder.ts:525-546`).
4. **Know-nothing finish.** Measured, a new child's first sitting, 400 runs each, stopped at 400 taps:
    - always right: 6 rounds, 6 taps;
    - random taps: median 17 rounds and 39 taps, but 13% of sittings had not ended after 400 taps;
    - **one wrong tap, then the right one, every round: 0 of 400 sittings ended** (200 rounds played when stopped);
    - wrong until it lights, then right: 0 of 400 ended.
    After two misses in a row on a sound, only a first-try right answer on that sound lets the sitting move on, and nothing caps its length. The child who finds it hardest is the one who cannot finish. Fast taps: held each round (`SoundBenchView.ts:480`).
5. **Listening.** `letters.bench.find` plus the sound (`letters.phoneme.*`, held or bounced where recorded), and "A new sound! Watch my mouth." before a sound she has never been asked (`SoundBenchView.ts:316-318`). Held with `hear` (`SoundBenchView.ts:268`, `SoundBenchView.ts:480`). Pictured: the mouth card; tapping it says the sound again (`SoundBenchView.ts:334-339`).
6. **Help.** Every wrong try: the sound again (`SoundBenchView.ts:452`). Third: the tile lit and the mouth card pops (`SoundBenchView.ts:455-459`). After a right answer: the sound and the letter's name ("Sss. S.", `SoundBenchView.ts:469`). The mouth card and the 2-tile board are real teaching aids; the wrong-try help itself is only the sound again and the light.
7. **Judging.** A tile is right when it is the asked sound; tiles that sound the same as the answer (c and k) are never shown together (`sound-bench.ts:98-103`). **The stars are too loose.** A stone gets 2 stars when each of its sounds has 2 first-try right answers ever, however many misses came between (`readingPath.ts:117-124`); a sound is "mastered" at 3 first-try right answers over 2 sittings with the last one right (`phonemeLadder.ts:299-317`). Measured, a child tapping at random in sittings of at most 60 taps: 2 stars on a stone by sitting 2 (median, 100% of 300 runs), the sound "s" counted as mastered in 64% of runs, and **the Blend stone open by sitting 4 (median, 100% of runs)**.
8. **Levels.** None; the ladder picks the sounds. A stone opens when the one before has 2 stars (`readingPath.ts:158-178`).
9. **Too hard for 3 to 4?** No for a child who listens: two tiles, a mouth card, a new sound introduced before it is asked. Tiles are 180 px.
10. **Praise.** The tile bounces, "Sss. S.", a yes line. End of sitting: back to the path, new stars pop in one by one with a chime, "You got a star!" / "Two stars!" / "Three stars! You really know these sounds.", "A new stone is open on your path!" (`SoundBenchView.ts:286-309`). Finish: `letters.path.done` or `letters.bench.done`.
11. **Verdict: `judge`.**
    - A sitting ends after a fixed number of rounds (say 10) whatever was missed; the missed sounds open the next sitting (S).
    - Stars count how a sound went lately (for example 3 of its last 4 asks right first time), not first-try right answers ever (M).
    - Take the Easy and Hard buttons off the bench, since they change nothing (S).

## sound-match

Rules `src/core/activities/calm/soundMatch.ts`. View `src/scenes/activities/calm/SoundMatchView.ts`. Levels `content/calm/levels.json:47`.

1. **Ask.** A sound plays (a cat, a dog, a train); tap the picture of what makes it (`SoundMatchView.ts:66-73`). L3: six face-down cards that each play a sound; find the two that sound the same.
2. **Answers on screen.** L1: 2 pictures. L2: 4. L3: 3 pairs, 6 cards (`soundMatch.ts:37-43`). 5 rounds. **L1 is a coin flip.**
3. **After a wrong try.** The picture shakes and stays; the sound plays again 2.6 seconds later (`SoundMatchView.ts:141-145`). L3: the two cards turn back after 1.4 seconds (`SoundMatchView.ts:244-247`).
4. **Know-nothing finish.** Measured, random taps: 10 at L1 (worst 28), 20 at L2, 17.6 card turns at L3. Same place: 2.9% of games at L1. (c) **Fast taps are not held for the sound.** The sounds are tones played by the sound engine, not spoken lines, and the wait only watches spoken lines (`SoundMatchView.ts:116-119`, `ActivityScene.ts:703-712`). At the opening, taps open 0.3 seconds after "Tap the picture that makes it" ends, which is when the first sound starts (`SoundMatchView.ts:72`, `listen.ts:29`). In later rounds taps open as the sound starts (`SoundMatchView.ts:156-160`).
5. **Listening.** Pictured: a line that rises and falls with the sound, and for bands B to E the sound's word ("Mew!") in print (`SoundMatchView.ts:83-101`). Tapping the speaker plays it again (`SoundMatchView.ts:82`). Not checked: whether a child can tell these ten made-in-code sounds apart by ear (`src/core/tune.ts:102-143`); that needs listening, not reading.
6. **Help.** Every wrong try: "Listen again. Which one makes that sound?" and the sound again (`SoundMatchView.ts:134`). Third: the picture lit. L3: "Those sound different. Remember where they are!"; on the third miss a matching pair is lit (`SoundMatchView.ts:242-253`).
7. **Judging.** Exact picture; in L3, two cards with the same sound (`soundMatch.ts:88-104`). Nothing wrong passes. Play is the same game (the view does not read the mode).
8. **Levels.** Two pictures, four, then a memory game. Shared move-up rule.
9. **Too hard for 3 to 4?** No at L1 and L2, if the sounds are recognisable. L3 is a memory game with nothing to see on the cards. Pictures are 200 px (`calm/layout.ts:96`).
10. **Praise.** The picture pops, a yes line. Finish: `calm.sound.done`.
11. **Verdict: `choices`.**
    - L1 shows 3 pictures (S).
    - Taps wait while the sound plays, at the opening and each round (S).

## syllable-clap

Rules `src/core/activities/letters/syllable-clap.ts`. View `src/scenes/activities/letters/SyllableClapView.ts`. Levels `content/letters/levels.json:238`.

1. **Ask.** A picture and its word said ("Banana."); tap the drum once for each beat. Each tap lights a dot (`SyllableClapView.ts:34-37`, `SyllableClapView.ts:69-81`).
2. **Answers on screen.** One drum and 6 dots at every level; the answer is how many taps, 1 to 6 (`syllable-clap.ts:24`). L1 words have 1 or 2 beats, L2 up to 3, L3 up to 4 (measured from 2,000 games a level). 4 rounds. The 6 dots give no clue to the count.
3. **After a wrong try.** The drum shakes, the dots go out, the same word starts over (`SyllableClapView.ts:93-97`, `syllable-clap.ts:67-75`).
4. **Know-nothing finish.** Measured: mashing (more than 6 taps a try) was right 0 times in 40,000 tries. Always one tap: 0% of games finish. Always two taps: 5% at L1. A random 1 to 4 taps each try: every game finishes, in about 16 tries. There is no way to finish without sometimes matching the count, which is good. Fast taps: held (`SyllableClapView.ts:113`).
5. **Listening.** The word (`words.<word>`), held. It is said whole, not in beats: breaking it up is her job. Pictured: the picture; tapping it says the word again.
6. **Help.** Every wrong try: "Let's clap it together." and the word in beats ("Ba... na... na.", `letters.clap.beats.<word>`) (`SyllableClapView.ts:90`). That is a worked example by voice. The dots do not light with the beats. **On the third try the "show" lights the drum, which shows nothing about how many** (`SyllableClapView.ts:91`).
7. **Judging.** The count is checked **1 second after the last tap** (`syllable-clap.ts:26`, `SyllableClapView.ts:79-80`). A child who pauses longer than a second between beats is judged on the first part alone and told it is wrong, and her next tap starts a new try. Read, not timed on a tablet. Play: the same.
8. **Levels.** Longer words. Shared move-up rule.
9. **Too hard for 3 to 4?** Yes as built: the one-second window, and nothing ever shows the count. The drum is 240 px (`letters/layout.ts:141`).
10. **Praise.** The word said in beats, a yes line (`SyllableClapView.ts:103-108`). Finish: `letters.clap.done`.
11. **Verdict: `judge`.**
    - Check the count 2 seconds after the last tap, not 1 (S, with its unit test).
    - On the third wrong try, say the beats and light one dot for each as it is said, then let her copy (S).
    - The first word of a game is clapped for her once before she tries (M).

---

## Covered

abc-train, find-letter, first-sound, first-sound-hunt, hush-song, letter-dice, letter-leaves, letter-pairs, letter-sounds, letter-tiles, letter-wheel, missing-letter, sound-bee, sound-bench, sound-match, syllable-clap.

Not found: none.
