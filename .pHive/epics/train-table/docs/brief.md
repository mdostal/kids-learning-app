# Train table deep dive: brief

Backlog t-108. The game: the Meadow Overlook train table, a wooden-railway track builder for ages 3 to 7 inside Ramble Hollow (a free tablet learning game; no accounts, ads, purchases, chat, outside links or analytics in anything a child sees; nothing a child does leaves the device).

## What the founder said (2026-12-26, after playing it with his daughter, who is about three)

"We need a deep dive of the train one with a full set of agents. We're gonna have to re-generate some of the imaging and make it work where it does some neat things on that. Voiceover for just like the erase being lifted off the table, and I just go lifted. Every time you touch, like absolutely asinine. That makes it hard to use. Also, the pieces, there is nothing on there that lets you know that tapping again will turn the piece and that makes it absolutely difficult to do, and then firing the train off and everything else, the whole thing just really needs a good cleanup and some assistance. There's a lot of power and possibility there, but the whole thing is also pretty messy and unreasonable. And I have absolutely no clue what the freaking rainbow is supposed to be on that. I am an adult and I'm having trouble playing this game. My little one just covered the thing in train tracks. She really wants to build trains. She loves to build trains. But this needs the full 30-agent deep dive, us to deep dive, look into how to build some train tracks, what skill sets we need, what we could do that are useful and usable on this, and really clean that up."

## What the game is today

- Code: `src/ui/train.ts` (the screen, a DOM dialog), `src/core/lantern/train.ts` (the rules: pieces, joins, the ride), `src/ui/train.css`, `src/ui/studioRack.ts` (tap-or-drag rack shared by the "studios"), spoken lines `content/lines/train.json`, plan `docs/plan/train-table.md`, browser test `tests/e2e/train.spec.ts`.
- Two short lessons (close a loop; lay a route and flip a switch), then a free 8 by 5 table with seven pieces, a rubber, and buttons: Back, Repeat, mode, Help, Whistle (sends the train), Passenger, Clear.
- Pictures are flat canvas tiles and emoji. The rest of the game is painted ("the Lantern look": soft painted storybook places with plush characters).

## Faults already confirmed in the code

1. `say('lift')` in `src/ui/train.ts` speaks "Lifted off the table." on every single tap of the rubber.
2. Turning: tapping a laid piece again with the same piece chosen turns it. Only the Help line says so, at the end of a sentence.
3. The rainbow: the mode button shows a rainbow emoji for "Free play" and a clipboard for "Guided play"; in free play the wide Repeat button also shows only a rainbow. The same rainbow and clipboard pair is used in three sister studios (`src/ui/greenhouse.ts`, `src/ui/bandJam.ts`, `src/ui/kitchen.ts`).
4. The engine button is the Whistle: it both toots and sends the train. Nothing says where the train starts or why it stops.
5. In free play the rack of pieces lies over the bottom row of the table.

## Evidence to read

A walk-through of the game as played, with a picture and the words spoken aloud at every step: `/pantheon/scratch/kids-learning-app/train-dive/walk/steps.md` and the numbered JPGs beside it (1180 by 820, the tablet's view).

## Rules any redo must keep

- Founder's rules for every game: an instruction is heard in full the first time; a wrong answer locks out briefly and is followed by a teaching hint before any answer is shown; nothing is won by a coin flip; "cleanup means improve, not remove" (do not switch a feature off to fix it).
- A press is a finger staying down, not a one-frame tap; a small child taps fast, with several fingers, and drags by accident.
- New spoken lines must be recorded in the game's narrator voice (a build step exists); device speech is only the fallback. Fewer, better lines beat many.
- The first download is 54.70 MB of a 55.00 MB limit the founder has not agreed to raise. New pictures must be very small, drawn by code, or fetched after install the way the painted places are.
- Calm Mode and reduced motion must still work; every control at least 88 CSS pixels; nothing depends on reading.
- The target device is a tablet in landscape (1180 by 820 and smaller); it must also fit a phone in landscape.

## Added 2026-12-26: the founder's later words on trains and the bigger release

Said the same day, after the brief was written (backlog t-110 and t-111). Kept here so the plan can be read against them.

- "Where the hell is the ChooChoo train? Somehow she got to it. Now I can't find it anywhere on the map or anything else ... she really wants to play the Choo-Choo Train." (t-110: the table is now on the map and in the grown-ups' Jump list.)
- "when we do the larger blowout ... we can have three or four train-specific games and things where one is building the train in the full studio, and one is singing train songs ... that way we can more easily get to each piece, and when we open it up, it'll have the little sections". (t-111. This epic is the building one. New guided goals are the second. The train place and train songs are planned under t-111.)
- "Just the doodle path is really nice. That one's pretty well done ... end-to-end."
- The date: "by mid-new year ... January, second week of January".

One correction to this brief: it says new pictures can be fetched after install "the way the painted places are". The painted places are in the first download. Only voice clips load after install (`research/art-and-neat-things.md` section 2.5).

## Added 2026-12-26, evening

The founder, after seeing the first-aid table ("the train one, awesome"), asked for a later mode (backlog t-113): "Once it's all finished, one of the modes should be to actually be able to view and ride the train as if we're kind of going through it in a 3D-ish along the way ... So it makes it much more intuitive and desirable to decorate and then to go through and see our stuff as we took the train along our path ... One where they're like the front of the train going through, or then sitting as a conductor on the train type thing. Another one where they're like above the train, looking down at it, kind of thing, and then the overall just base train view of it going around. Those can be backlogged, they don't have to be done soon." It is in the design as the last thing after the floor (3.9).
