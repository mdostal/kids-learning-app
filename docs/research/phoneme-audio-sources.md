# Phonics sound audio: what exists, and why we make our own (2026-12-20)

The founder asked (12-20): *"do a deep dive research … for open source and other phonetic sounds as i assume
there has to be a professional library for education and free kids learning experiences available. If not, we
should also take and create it as we go."*

**Answer: there is no professional, human-recorded library of the ~44 phonics sounds that a free app may
ship.** The good recordings belong to phonics programmes and universities and are not licensed for reuse in an
app. What *is* open is small (letters only) or made by a computer voice, and computer voices add the "uh" (schwa)
to stop sounds that we are trying to get rid of. So we keep building our own from the founder's recordings and
publish them as an open library (triage t-041).

How this was researched:
- Gemini Deep Research (`deep-research-max-preview-04-2026`, 165 Google searches). Its full report is
  [2026-12-20-gemini-deep-research-phonemes.md](2026-12-20-gemini-deep-research-phonemes.md).
- A quick Gemini 3.1 Pro pass. It returned no sources, so it was not used.
- Our own web searches.
- Opening each candidate's actual license page or repository.

Every row in the tables below was checked against the source itself. Gemini got one item wrong: it called
early-reader-app's clips "professional teacher recordings". The repo's own generation script shows they are
ElevenLabs text-to-speech.

## Teacher-quality sources (not reusable)

| Source | Who records | License for the audio | Can we ship it? |
|---|---|---|---|
| UFLI Foundations (Univ. of Florida) | teachers, US | all rights reserved ([copyright](https://ufli.education.ufl.edu/copyright/)) | no |
| Jolly Phonics | teachers, UK/US | proprietary; "do not copy, redistribute … within your own … apps" | no |
| Read Write Inc (Ruth Miskin) | teachers, UK | proprietary ([terms](https://www.ruthmiskin.com/terms-and-conditions/)) | no |
| Starfall | US | all rights reserved; noncommercial classroom copies only ([terms](https://www.starfallco.com/terms/)) | no |
| Reading Rockets "44 phonemes" | US video | WETA, rights reserved | no |
| Phonics Hero, Khan Academy Kids, Mrs Wordsmith, Teach Your Monster to Read | various | proprietary | no |
| Univ. of Iowa "Sounds of Speech" | adult phonetician, US | proprietary | no |
| Univ. of Glasgow "Seeing Speech" | adult phonetician, UK | CC BY-NC-ND (no derivatives, so no trimming) | no |
| UCLA Phonetics Lab Archive | many languages | CC BY-NC | no (non-commercial; adult linguistics, not phonics) |
| Wikimedia Commons IPA audio | adult phonetician, RP/European | mostly CC BY-SA | possible, but adult IPA-chart sounds, not phonics; ShareAlike |

## Open sources (reusable, but not enough)

| Source | What it is | Voice | License | Notes |
|---|---|---|---|---|
| [Open Letter Sounds](https://github.com/purplecomputerorg/openlettersounds) | 26 letter sounds | synthetic (OpenAI gpt-audio, "marin"), US | **CC0** | stops clipped, "never 'buh'"; letters only, no digraphs or long vowels. Used by [Dino Reading](https://github.com/MBCNETWORK/dino-reading) (CC0) |
| [nemophones](https://github.com/tavinathanson/nemophones) | 26 letter sounds + IPA | synthetic | CC0 (per search; repo page not read) | letters only |
| [Phonicademy 44 Sounds pack](https://phonicademy.com/audio-license) | 44 sounds | not stated | own "Free Personal & Commercial License v2.1": credit required, no AI training | the only free 44-sound set found; needs a listen and a license read before any use |
| [FeedTheMonsterJS](https://github.com/curiouslearning/FeedTheMonsterJS) (Curious Learning) | game audio per language | not stated | code MIT; README says audio "licensed under CC-BY" (no version, no audio license file) | not a phoneme set; whether `lang/english/audios` has isolated sounds was not checked |
| [early-reader-app](https://github.com/melvinmt/early-reader-app) | ~43 sounds + words | **ElevenLabs TTS** (`eleven_v3`), despite the README's "professional voice recordings" | AGPL-3.0 for the repo; nothing separate for `assets/` | computer voice, and copyleft |
| [phonics-speaker](https://huggingface.co/oyekamal/phonics-speaker) | 47-sound TTS model | synthetic (Piper/VITS) | CC BY-NC 4.0 | adds a vowel after the sound in 75 of 153 test takes |
| [Freesound "English Phonemes"](https://freesound.org/people/margo_heston/packs/12249/) | partial set | not stated | not shown | incomplete |

Another team building an open phonics model searched Hugging Face and Zenodo and reached the same conclusion:
there is no open dataset of isolated phonics sounds
([Orenda phonics-model](https://github.com/Orenda-Project/phonics-model)).

## Why a computer voice won't fix it

Text-to-speech models learn from running speech, where a stop consonant always runs into a vowel. Asked for a
stop on its own (b, d, g, k, p, t), they add a short "uh". That is why Leda said "tuh", "coo", "pooh" and "guuuu".
Gemini found the same for Google Cloud, Azure, Polly, ElevenLabs, Piper, Kokoro, StyleTTS2 and Coqui XTTS. Phonics
Speaker's own numbers (a vowel added in 75 of 153 takes) back this up. Cutting the "uh" off afterwards damages
the consonant. Formant synthesizers (eSpeak NG, MBROLA) can make a bare stop, but they sound robotic.

## What we do

1. **The founder's voice is the library.**
   - All 56 of his Sound Audit takes are in the game as the `founder` voice set (PR 264).
   - Re-takes are planned for the ones the import flagged: oo, sh, ch and st had distortion, b.bounce was cut
     short, and the cut-off takes faded at the end.
   - Both studios now keep recording 0.4 s after Stop, so new takes are not cut off.
2. **Fill the rest as we go.**
   - Still to record: the r-controlled vowels (ar, or, er/ir/ur), the diphthongs (ow/ou, oi/oy), the short oo,
     the voiced th, and zh.
   - The Voice Studio's phonics section shows what is missing. `tools/voice/import-sound-audit.mjs` and
     `tools/voice/import-takes.mjs` bring new takes in with one command.
3. **Publish it as an open library (t-041).**
   - **License:** CC0 1.0, so any free reading app can use it without asking. This needs the founder's yes,
     since it is his voice.
   - **Contents:** a `phonemes.json` with the id, graphemes, IPA, category (stop, continuous, vowel…), the
     how-to-say and avoid notes (src/core/phoneticGuide.ts), example words and the teaching unit.
   - **Files:** 48 kHz WAV masters plus the Ogg Opus clips the game uses.
   - **Recording rules:** the ones phonics teachers use, already in the Voice Studio's directions:
     - stops are clipped with no voice after them;
     - continuous sounds are held for 1–2 s at a steady level;
     - vowels are said on their own without a glide;
     - a quiet room, a pop filter and about a hand's width from the mic (the clipped takes were too close or too
       loud);
     - each clip ends with a short fade so it does not click.
4. **Leda stays a choice, not the default.** A redone Leda (a plain /s/ hiss first) can be offered as a second
   confirmed voice in the grown-ups' setting once she sounds right.
