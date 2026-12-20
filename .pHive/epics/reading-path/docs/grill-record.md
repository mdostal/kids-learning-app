# Grill Record: reading-path

**Source draft:** .pHive/epics/reading-path/docs/design-discussion.md (draft 1)
**CONTEXT.md substrate:** absent (reduced fidelity); project memory and docs/plan/phonics-core.md used instead
**inconsistency_risk_signals:** present (research-brief.md, "Inconsistency risk signals")
**round_number:** 1
**unresolved_count:** 22 (round 1)
**unresolved_after_revision:** 0 (draft 2 answers every finding; see "Planner answers" at the end)
**Generated:** 2026-12-19

Line numbers "D:n" are lines of design-discussion.md. Code checked on the `reading-path` worktree.

## Summary

- Vocabulary mismatches: 4 findings (F1, F2, F3, F4)
- Hidden assumptions: 8 findings (F5 to F12)
- Unresolved tensions: 6 findings (F13 to F18)
- Convention violations: 3 findings (F19, F20, F21)
- Posture mismatches: 1 finding (F22)
- Arithmetic check: 21 / 9 / 9 / 8 / 7 = 54 verified against UNITS (see Notes). Clean.

## Vocabulary mismatches

**F1 (vocabulary): "Sitting" is defined two incompatible ways.**
- Draft: D:42 says a sitting is "one go at a step, from tapping its stone to the stars at the end ... Same meaning as the ladder's existing `rec.sittings`".
- Evidence: `rec.sittings++` runs in the `SoundBench` constructor (sound-bench.ts:62) and `SoundBenchView` saves it right away (SoundBenchView.ts:33-34, "leaving early still counts the visit"). That is one bench opening, not one step. With the board first, merely opening the bench (before any stone is tapped) bumps `sittings`. The research brief (line 78) flagged exactly this and the draft never answers it. Also ActivityScene restarts the view when the child flips Easy/Hard (ActivityScene.ts:129), which would construct a second `SoundBench` and bump `sittings` again on a board that has asked nothing.
- Why it matters: `sessionsSeen` (phonemeLadder.ts:21-24 of recordAnswer) and `isMastered` (line 285-287, needs 2 sittings) and the review cadence (`rec.sittings % REVIEW_EVERY`, line ~228) all key off this counter. Counting empty visits lets a sound reach "2 sittings" without two real sittings, and the D:84 "second visit" for the third star becomes meaningless.
- Question: Does a sitting start when the bench opens or when a stone is tapped? If it is the tap, what changes in the `SoundBench` constructor and `SoundBenchView`, and what happens on a mode switch or a second step in the same visit?

**F2 (vocabulary): "Stage" is called an ordered difficulty ladder and also an interleaved loop.**
- Draft: D:35 "five kinds of reading work, in order of difficulty"; D:50-53 "stages interleave unit by unit"; D:72-74 a ribbon "filling up" Sounds to Stories.
- Evidence: the stone order (D:55-69) is Sounds, Blend, Words, Sentences, Stories for u3, then back to Sounds for u4 and so on. The glowing stone's stage goes Stories then Sounds at every unit boundary.
- Why it matters: the ribbon cannot "fill up" monotonically; a grown-up glancing at it sees it reset eight times. D:135 "Sounds, step 3 of 54" then reads as a stage inside a loop.
- Question: What does the ribbon actually show (the current stage, a position in 54, or per-stage totals), and is "stage" a difficulty rank or a per-unit sub-step?

**F3 (vocabulary): "Step" and "stone" and "sounds step" collide, and "step" also means the ladder's step-down and the bench's `step: 'find' | 'blend'`.**
- Draft: D:40 (step = stone), D:86 "the ladder's step-down", D:107 `planStepSitting(rec, rng, step)`.
- Evidence: `BenchRound.step` is `'find' | 'blend'` (sound-bench.ts:23,31). A path "Blend step" (D:60) is not the bench's `blend` round, and the bench's closing blend round (sound-bench.ts:120) is not mentioned for path sittings.
- Question: Rename one of them. And does a path Sounds sitting still end on the bench's blend round, or is it dropped?

**F4 (vocabulary): "Introduced", "met" and "known" mean three things.**
- Draft: D:113-115 (step sounds "count as introduced while the step is played", `introducedSounds` unchanged), D:122 "what a child has *met*", D:136 "Knows ... mastered", "Learning ... met but not yet mastered".
- Evidence: `introducedSounds` (phonemeLadder.ts:323-343) gates on the current open unit and lets one fresh sound in at a time (two for a brand-new child). It also drives the distractor tiles (sound-bench.ts:91). A path step "t p" needs both sounds while `introducedSounds` is deliberately left unchanged.
- Question: Where exactly is the second "introduced" set held, and which one feeds the tile choices and `readableWords`?

## Hidden assumptions

**F5 (assumption): "The path can run up to one unit ahead" of the ladder is false.**
- Draft: D:119-122.
- Evidence: a stone opens at 2 stars (D:46, D:78: two first-try hits per sound, no sitting minimum) and nothing in the path requires mastery. A unit opens only at 80% mastered (phonemeLadder.ts:273,290-298), and mastery needs 3 hits across 2 sittings with the last one right (line 285-287). A child who plays one stone per visit and never revisits can reach stone 54 (u9) while the ladder is still in u1. The gap is unbounded, not one unit.
- Why it matters: path stones from Blend/Words/Sentences/Stories (slices 2-4) take their words from "the unit's words" while free play uses `readableWords(rec)` (line 193) which is ladder-gated. The two surfaces will show different word sets, and a Words stone for u5 can ask for a word the child's Slide Sled will never offer.
- Question: What is the real bound, and what stops path stones far past the ladder's current unit (a cap, ★★★ before crossing a unit, or an accepted unbounded gap)?

**F6 (assumption): Path sittings on locked-unit sounds are assumed harmless to ladder state.**
- Draft: D:112, D:119-124.
- Evidence: `recordAnswer` writes `rec.sounds[id]` for any id (phonemeLadder.ts:~347). `soundState` calls a sound in a not-yet-open unit `locked` (line 300-305) and `unitMastered` needs every sound attempted (line 292). Records written ahead of time change when `unitMastered` and `introducedSounds` flip once the earlier unit does open (e.g. u2's "m d" already counted as tried, so the free-play games show them at once).
- Question: Is it intended that path play pre-fills records for sounds the ladder still calls locked? What does the free-play bench show on the day u2 opens?

**F7 (assumption): The star criteria assume a clean 2 asks per sound is enough, but one miss can make the stone unwinnable in a sitting.**
- Draft: D:79 (★★ = "every sound found right on the first try twice"), D:108 (each sound asked "2 to 3 times").
- Evidence: a sound asked twice with one miss cannot reach two first-try hits in that sitting. Whether ★★ counts hits within the sitting or in the lifetime record (`firstTryHits`) is never said. If it is lifetime, a replay of an old stone is instantly ★★. If per sitting, a 3 year old who misses once is not rewarded and the next stone stays shut until a retry.
- Why it matters: "Nothing fails" (D:85) is the kid rule; a closed next stone after finishing is a soft wall.
- Question: Per sitting or lifetime? And what does the child see when the sitting ends at ★ and the next stone stays dim?

**F8 (assumption): Prompt counts do not add up.**
- Draft: D:107-109 ("5 to 6 prompts", each step sound 2 to 3 times, then wins, first prompt a win).
- Evidence: a 2-sound step at 2 asks each is 4 (below the 5 minimum). Steps with 3 sounds (u5 `ff ll ss`, u6 `y z qu`, u7 `th ng wh`) at 2 to 3 each are 6 to 9, plus a win first, past `SITTING.max = 6` (phonemeLadder.ts:49). The first stone has no wins and only s and a (4 to 6). The existing test (readingCabin.test.ts:76-82) asserts 5-6 finds and 2 tiles for a new child, but D:102-103 says Easy has 3 tiles; only 2 sounds are introduced on stone 1.
- Question: What are the prompt counts per step size, and how many tiles does stone 1 show?

**F9 (assumption): Three Sounds steps contain "sounds" the child cannot tell apart by ear.**
- Draft: D:55-57 (`c k`, `ck e`, `f l`, `ff ll ss`, `ge ce`).
- Evidence: `c`, `k` and `ck` all play the same clip (`cabinSoundLine` falls back through `phonemeId('c')`, cabin.ts:28-32; letters.json has phoneme lines for a-z, sh, ch only). `ff`, `ll`, `ss` have the same sound as `f`, `l`, `s`. `findRound` fills the tiles from every introduced sound except the prompt (sound-bench.ts:89-92), so asking "k" can show `c` next to it and a tap on `c` is scored a miss for a sound that is identical.
- Why it matters: unfair misses push the child into the step-down and block ★★ (F7). This is an existing hazard the path stones would now gate progress on.
- Question: Are homophone graphemes allowed on the same board? Should a `ck`/`ff` stone ask "find the letters for this sound" with accepted equivalents?

**F10 (assumption): Sounds steps for units 7 and 9 assume clips that do not exist.**
- Draft: D:55-57, D:148-155 (voice work is the 12 stop clips).
- Evidence: there is no phoneme line for `ck th ng wh ge ce a_e i_e o_e u_e ai ee oa oo` in letters.json; `cabinSoundLine` falls back to the first letter's clip (cabin.ts:28-32). So `th` plays "Tuh", `ng` plays "Nnn", `wh` plays "Wuh", `ge` plays hard "Guh" (should be /j/), `ce` plays "Kuh" (should be /s/), `a_e` and `ai` play short "Aah", `ee` plays short "Eh", `oo` plays "Aw". The child would be taught the wrong sound with a pure, confident voice. The draft says only "until then the path plays the current clips".
- Question: Are u7 and u9 Sounds stones gated on recorded clips (hidden until they exist), or do they ship with first-letter fallbacks that teach wrong sounds?

**F11 (assumption): The "decodable" story and sentence claims have no definition of "decodable" or of `a`.**
- Draft: D:68-69 ("decodable or a tricky word that has already been taught").
- Evidence: `a` appears in 13 of the 15 sentences and is added by hand (`words.add('a')`, phonemeLadder.ts:~203). It is read /a/ or /schwa/ and is on neither the sounds list nor the P1 tricky list. Stories need `is`, `and`, `his`, `has`, `said`, `of` which are not decodable under pure sounds (s as /z/) and are not in P1. `UNITS` sentences like `a big ship` (u7) use `big`, taught only as b,i,g. `her` (P1, u9) needs `er`, which is in no unit. `my` (u9) needs `y` as /igh/, but unit 6 teaches `y` as /y/. `all` and `was` use `a` as /aw/ and /o/.
- Question: What is the word list the test checks against, is `a` a tricky word, and which tricky words are really decodable-with-an-exception vs. taught-as-whole-shape?

**F12 (assumption): Existing e2e and SimMan walks "tap through" the board is untested for the end of the game.**
- Draft: D:168 (risk row), D:98-99.
- Evidence: `SoundBenchView` ends on `ACTIVITY_DONE` after the last round (ActivityScene.ts:118). D:98-99 returns to the board after the sitting, "and the game ends with the bench's usual star". `playToEnd` loops tapping `data-target` until the game is done; if the board returns with a glowing next stone it would start a second step and never end. The SimMan walk (walk-letters-main.yaml:29 "Look at the game's opening screen") and its screens.json expectations describe the old first screen. Play mode (progress.ts:38, parentArea.ts:132 "no ladder") is not mentioned at all for the board.
- Question: What sets `done`, the end of the step or leaving the board? Which walks and screens.json entries are updated in slice 1? What does the board do in Play mode?

## Unresolved tensions

**F13 (tension): Stars that go down in one place and not in another.**
- Draft: D:82-83 (path stars kept at best) vs D:136 ("Knows: s, a, t" from the live ladder rule) vs D:133-135.
- Evidence: `isMastered` needs `lastHit` (phonemeLadder.ts:286), so one miss makes a sound drop out of "Knows" and into "Learning" while its stone still shows ★★★. The brief (lines 76-77) raised this for stars; the same flicker lands in the grown-up text.
- Question: Should "Knows" use a best-ever mastered flag too, or is a flickering list acceptable?

**F14 (tension): ★★★ asks for a repeat visit but the stone line says it never blocks.**
- Draft: D:78-80 (★★★ = mastered by the ladder rule, which needs 2 sittings) and D:84 ("asks for a second visit").
- Evidence: `MASTERY_SESSIONS = 2` counts sittings in which that sound was asked, not visits to the stone. A sound re-asked as a "win" in a later stone's sitting also counts. For Blend/Words/Sentences/Stories the ★★★ rule is "finished like that again in a later sitting", a different rule. Is the Sounds ★★★ awarded retroactively when a later stone's win-prompts bring a sound to mastered, or only while replaying this stone?
- Question: When is ★★★ evaluated, and can a stone gain its third star without the child tapping it?

**F15 (tension): The ribbon, "7 stones in view" and 54 stones.**
- Draft: D:22-33, D:71.
- Evidence: the diagram shows 7 stones and dim ones "not open yet", but no scrolling, paging or pan is specified for 54 stones. 54 positions in `layout.ts`, at 116 px and 3 star slots, is not "7 positions". The glowing stone moves; does the board re-center on open?
- Question: How does a child (and a grown-up, via the gate) reach stones 30 to 54, and is anything swiped that a 3 year old cannot do?

**F16 (tension): "Two at a time" vs the steps and the risk table.**
- Draft: D:55 ("two at a time"), D:172 ("Only the step's 2 sounds are new, matching the plan's '1 to 2 new sounds at a time'").
- Evidence: steps `ff ll ss`, `y z qu`, `th ng wh` introduce 3. The plan (phonics-core.md) says 1 to 2 new at a time.
- Question: Split those three into 2+1 stones (55 stones) or amend the rule?

**F17 (tension): Reading Only "first stop of every day" vs the adaptive engine.**
- Draft: D:142-144 (P4).
- Evidence: the engine caps a node's phonics bonus at 25 and today gives +5 for shaky sounds (learningEngine.ts:196-207). A bonus when the stone is "below ★★" never makes the stone appear once the child reaches ★★ everywhere, and a stone below ★★ can sit behind game-star "already done today" logic (spot stars). P4 also sends every Reading Only day to a step whose ★★ may depend on an unfair miss (F9).
- Question: What happens when the child is stuck at ★ on a stone for many days: does the engine keep forcing the same stone first?

**F18 (tension): "No new art, no new game spot" vs a stone board with stage icons.**
- Draft: D:92-94, D:171 ("everything is drawn in code"), D:22-31.
- Evidence: Blend, Words, Sentences and Stories stones must look different from each other to a child who cannot read the ribbon words (CONTRIBUTING.md:14-15). The diagram's stones show grapheme text only for Sounds. How a non-reader tells "words" from "story" stones is not designed; the ribbon labels are text.
- Question: What does a non-reader see on a Words or Story stone?

## Convention violations

**F19 (convention): The signed-off plan says unit 1 already has readable sentences; the draft says sentences start at unit 2.**
- Draft: D:65 ("from u2 on (sentences need `the` or `on`)").
- Evidence: phonics-core.md:139 signs off three unit-1 sentences (`a pin in a tin`, `tap a pan`, `an ant sat`) and `UNITS[0].sentences` has them (phonemeLadder.ts:129). Count of 8 Sentences stones therefore drops a unit that has content, and D:71 "8 Sentences" rests on a false premise.
- Question: Is the u1 sentence stone in or out, and if out, why is signed-off content skipped?

**F20 (convention): The ratchet test checks text, but recordings arrive via the `audio` field.**
- Draft: D:153-155.
- Evidence: a founder recording sets `audio` and leaves `text` ("Tuh.") unchanged (letters.json: every phoneme has both; plan phonics-core.md "audio field wins"). A test listing stops "whose text still adds a vowel" will keep failing after the founder records pure clips unless he also edits the text, and fails to catch a bad clip with good text. The draft's list of 12 is also not the brief's: it includes `k` (which shares `c`'s clip file, 7282bb63) and omits `ch` ("Chuh.") and the `b`/`ch` bounce lines ("Buh, buh, buh.").
- Question: What exactly does the ratchet read (text or audio), and what is the real list?

**F21 (convention): Tricky word placement departs from Letters and Sounds without saying so.**
- Draft: D:63-64 (P1 "the L&S Phase 2 and 3 tricky words").
- Evidence: L&S Phase 2 tricky words are the, to, I, no, go, into; Phase 3 adds he, she, we, me, be, was, you, they, all, are, my, her. The draft spreads Phase 3 words from u4 to u9, but units 1-6 are all Phase 2/3 sounds and L&S teaches `he she we me be` together with Phase 3 (after j v w x / y z qu / ch sh th ng). So `he she` at u4 and `we me be` at u5 are two to four units earlier than the source. `go` is placed in u3 though its letters arrive in u2 and `the` in u2 though its `th` arrives in u7. The brief calls the unit order faithful to L&S (research-brief.md:62); the tricky-word placement is not, and "my her" (u9) contain graphemes never taught (F11).
- Question: Is early placement deliberate for sentence building, and where is that written (docs/sources.md)?

## Posture mismatches

**F22 (posture): Putting the path in front of the Sound Bench changes the bench's contract and the only gate for the ladder's own planner.**
- Draft: D:90-103.
- Evidence: the bench is the plan's "Core Call-Out" that runs the ladder's planned sitting (phonics-core.md:86; sound-bench.ts:1-14). The draft replaces that planning with `planStepSitting`, leaves the other cabin games as "free play and review" and says the ladder reads the same records, but `planSitting`'s wins/stretch/review cadence (every 4th sitting) is no longer driven by the bench for a path child. A mastered sound only reappears if a later step's win prompts pick it. The bench also keeps `Hard` look-alikes and `play` mode (progress.ts:38) unspecified on the board. The existing unit tests (readingCabin.test.ts:70-110, `new SoundBench('easy', rng, rec)`) construct the rules class directly; D:168 says "a unit test covers the rules unchanged" but not whether `SoundBench` keeps its constructor or a new class is added.
- Question: Is this an explicit departure from the signed-off bench contract (founder sign-off 2026-12-16), and does the free-play ladder bench remain reachable (a toggle, a second spot) for older children?

## Notes

- Arithmetic verified from UNITS: Sounds 3+2+2+2+2+3+2+0+5 = 21; Blend 9; Words 9; Sentences u2-u9 = 8 (u1 also has 3 sentences, see F19); Stories u3-u9 = 7; total 54. D:135 "step 3 of 54 (i n)" is the third stone and matches. "7 path stars" has no denominator (max 162) and counts stars across stages.
- Install budget claim ("draws in code") is plausible but unchecked against `scripts/budget.mjs` (first visit at 495 / 550 files; stages' Story pictures are existing pictures per D:67).
- The Sound-after-tap rule is respected by the board design as long as the board itself says nothing on open. `SoundBenchView.intro()` speaks on open (SoundBenchView.ts:41-43); whether the board speaks the intro or waits for a stone tap is unstated.

## Out of scope (this pass)

Grill does NOT propose solutions, score quality, gate work, or prioritize findings. Each finding ends with a question for the planner.

## Planner answers (draft 2, 2026-12-19)

Single grill pass (`loops.grill` not enabled). The writer revised the draft against every finding; none was accepted as-is.

| Finding | Answer in draft 2 |
| :--- | :--- |
| F1 sitting | A sitting starts when a stone is tapped. `SoundBench` (which does `rec.sittings++`) is built only then; the board and an Easy/Hard switch on the board count nothing. §2. |
| F2 stage | Stages are kinds of stone that come round with each unit. The ribbon fills each segment by its own stones at ★★. §2, picture. |
| F3 step | "Step" (code) = "stone" (screen). The ladder's step-down is called the easy-win swap; the bench asks "prompts". The closing blend word stays and does not count towards Sounds stars. §2, §5. |
| F4 introduced/met/known | Defined: met = asked once; known = mastered once (sticky through ★★★). `introducedSounds` is unchanged; path sittings pass an explicit plan. §2, §6. |
| F5 how far ahead | Fixed: a stone also needs its unit open in the ladder (`unitUnlocked`), so the two gates agree at each unit boundary. The false "one unit ahead" claim is gone. §4. |
| F6 locked sounds | Follows from F5: the path never asks a sound of a locked unit. |
| F7 ★★ window | Lifetime `firstTryHits ≥ 2` per sound; a miss never takes hits away. §4. |
| F8 prompt counts | Always 6 prompts. With wins: 2 per stone sound and wins to fill. With no wins: 3 per sound. The first stone has 2 tiles, as today. §6. |
| F9 sound-alikes | The tiles never include a sound that sounds the same as the answer (8 groups). This also fixes a bug in today's bench. §6. |
| F10 missing clips | New phoneme lines for th ng ge ce a_e i_e o_e u_e ai ee oa oo. `ck ff ll ss wh` correctly share their letter's sound. §6. |
| F11 decodable | Defined against the path order, with `a` decodable from u1. A test checks sentences and stories (slices 3–4). §3. |
| F12 ending, tests, Play | One stone per visit, then the stars, then done. The board sets `data-target`. Play mode is the same. SimMan screens text updated. §5. |
| F13 Knows flicker | "Known" is sticky. §2, §8. |
| F14 when ★★★ | Stars are recomputed for every stone after every sitting and when the board opens, and only go up. §4. |
| F15 window | 7 stones: 2 before, the glowing one, 4 after. Swiping is P6. §5. |
| F16 two at a time | One or two new *sounds* per stone (u6 split into 4 stones); `ff ll ss` are new spellings of known sounds. §3. |
| F17 stuck | There is always a playable glowing stone, and its play is what opens the next unit. The engine bonus is once a day. §4, §9. |
| F18 telling stones apart | Each later stone shows a picture it already uses; Sounds stones show their letters. §5. |
| F19 sentences in u1 | Fixed: Sentences stones from u1. 57 stones in total. §3. |
| F20 ratchet | It checks text *and* clip (a founder `audio` clears it), and the list covers `k`, `ch` and the `.bounce` lines. §10. |
| F21 tricky words | Moved to the Letters and Sounds placement: u5 Phase 2, u6–u7 Phase 3. `my`/`her` deferred. §3. |
| F22 Core Call-Out | Named as a deliberate change for the founder to review. `SoundBench` keeps its old constructor, with the plan as an optional argument. §5, §12. |

## Slice 2 review (2026-12-19)

An independent reviewer (a separate model, given the diff and design addendum, not my conclusions) read slice 2.
It found nothing that could get the game stuck, advance a round twice, or show a word that is not decodable.
It raised three findings, all fixed:

| # | Finding | Answer |
| :--- | :--- | :--- |
| 1 | The Words stone rotated its tricky words by the child's global sitting count, so a child whose plays always land on the same parity could keep getting the same 3 of u5's or u7's 6 words. | Fixed. Each stone now keeps its own play count (`LadderRecord.pathPlays`, parsed and saved). A unit test plays u5's Words stone twice with other sittings in between and sees all 6 words. |
| 2 | `makePlan` marks the first `lit` stops done, but the lit games are de-duplicated. When the same game was lit twice, the pinned bench became a "done" stop. (The mismatch existed before; pinning made it land on the bench.) | Fixed. The bench is pinned only when each lit stone has its own stop. A regression test fails without the guard. |
| 3 | `PathWordsPlay.ask()` set a flag, so a guide-button repeat could skip the tricky-word explainer. | Fixed. `ask()` is pure; the explainer is decided when the first tricky round is shown. |
