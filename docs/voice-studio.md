# How to record: the Voice Studio

One page for the founder (and anyone else reading lines). The details for developers are in [dev.md, "Voice Studio"](dev.md#voice-studio-record-the-lines-yourself).

## Where it is

| What | Address (dev preview, Vercel sign-in) |
| --- | --- |
| Voice Studio: every spoken line, record, hear, keep/redo, run sections | https://kids-learning-app-git-dev-mathew-dostals-projects.vercel.app/?voiceStudio=1 |
| Sound Audit: phonemes, sound effects, friend voices, music; keep / soften / replace | https://kids-learning-app-git-dev-mathew-dostals-projects.vercel.app/?soundAudit=1 |
| The game with one voice set, to audition it (any set, confirmed or not) | `…/?voice=kore` (or `?voice=founder`) |

Both studios open only on the dev preview, a branch preview, or `npm run dev`. They never show on the kids' site or in the store app. Takes stay in that browser on that device until you export them. Use the same browser each time: a different browser or device starts empty.

## Nothing gets lost

- **Every take saves the moment you stop.** Notes, your own directions and your place in a run save as you go. There is no save button.
- **The green bar under the header** always says how many takes are saved in this browser and when the last one saved. If a save ever fails (a full disk, say), the bar turns **red**, says what did not save, and gives you **⬇ Export takes now**. Export, then carry on.
- **Leaving the page** while recording, or before a take or note has finished saving, asks first.
- The studio asks the browser to keep its storage when the disk is low. Hover the bar to see whether it agreed.
- **📁 Back up to a folder** (Chrome or Edge, on the right of the bar): pick a folder once, and every take is also written there as a WAV, with a `manifest.json` per voice set. It is the same as an unzipped export. Next visit, one click allows it again.
- **Takes from before voice sets are yours.** They show as founder takes. If the studio ever cannot open your saved takes, it says so in a red box (it never shows an empty list instead), and **⬇ Export everything saved** gets every take and mark out.

## The workflow

1. **Pick the voice set** you are recording into, top left ("Recording into"). `founder` is yours. **＋ New voice** makes another set for a second reader ("grandma", "reader-2"): it has its own takes, keep/redo marks, coverage bars and export. Made voices (`kore`, the Gemini sample; `leda`, the usual voice) are in the same list: pick one to audition its clips and mark them keep or redo.
2. **Bring in your Sound Audit clips.** Phonemes you recorded in the Sound Audit can come in as your founder takes. When there are clips the studio does not have yet, **🎙 Bring in my Sound Audit clips (N)** shows at the top of the left column. One click trims them like studio takes and adds them. A newer studio take of the same sound is left alone, and the button only offers what is new.
3. **See what is missing.** The left column is the bare minimum: **Phonics (teaching order)**, **Reading path**, then every lines file. Each bar shows kept (green) and recorded (light green) in the set you picked. In the list, `“uh”` marks a sound the usual voice still says with a vowel after it ("Tuh."), and `no clip` a line the game has no recording for (the device reads it).
4. **Run a section.** **▶ Run a section** opens the list of sections: the whole Phonics set or one unit, the tricky words, the reading path talk, "Marked redo", "Changed since recorded", "Missing in <voice>", a search, or any lines file. **▶ Run this list** runs whatever the list shows now. For each line the run shows the words and **what it should be** (for a sound: the sound, how to make it, what to avoid, an example word; for other lines: who speaks, mood and pace), plays the usual voice if you want it, counts in 3-2-1, records, trims the silence, plays your take back, and waits:
   - **Enter**: accept and go on. **K**: keep and go on. **R**: mark redo (record again with Space, or go on).
   - It remembers where you got to. Close it any time (Esc) and pick the section again to carry on.
   - **Phonics opens where you left off**: the first sound with no take (or marked redo), in teaching order. Clicking **Phonics** in the left column goes there too. **Start at:** in the section list picks any unit; it starts on the unit you left off in.
   - Under the words: **✎ My direction** (how you want it said, if not as written) and a note. Both save as you type, and both go in the export.
   - At the end: **Run it all again**, or **Just the N marked redo**. Do this as many times as it takes.
5. **Hear it in the game** (optional): turn on "Hear my takes in the game", then ▶ Open the game. The game plays the takes of the set you picked, on this device only.
6. **Export.** **⬇ Export takes (.zip)** downloads `ramble-hollow-<voice>-takes-<date>.zip` for the set you picked. **⬇ Redo list (.md)** downloads the lines marked redo with your notes.
7. **Send the zip to Claude.** Claude imports it and ships it in a PR:
   `node tools/voice/import-takes.mjs ramble-hollow-<voice>-takes-<date>.zip`
   (the set's name comes from the zip). Lines marked redo are left out. Nothing reaches a child until you say the set is right; then Claude runs it again with `--confirm`, and with `--default` if your recordings should replace the usual voice for every child (your pure phonics sounds, say). A confirmed set that is not the default shows in the grown-ups' **Voice** setting (Kids tab, per child).

## Sound hints (for the hint card)

The hint card (coming later) shows a picture per word and lights them up as you read: "This letter makes the /h/ sound, like in hat, happy and heart." The lines are in content/lines/hints.json, one per sound of the phonics set, in teaching order (src/core/soundHints.ts).

- Open **💡 Sound hints** in the left column, or go straight there: `…/?voiceStudio=1&group=hints`. **🔁 Sounds, three times** (`&group=three`) is the optional Phonicademy-style set: quick sounds three times with a gap ("/b/ ... /b/ ... /b/"), sounds you can hold once, held about a second. **▶ Run a section → Sound hints** runs either group and opens on the first sound with no take.
- The part between slashes is the **bare sound**. These lines have no usual voice: the device never reads "/h/" (src/core/lines.ts isBareSoundText), and no made voice is generated for them.
- **Word chips (optional):** under a hint line are its words. While recording, tap each as you start saying it, or press **1–4** (**W** = the next word). The times are saved with the take (in ms from the start of the trimmed clip) and go in the export's manifest.json as `words`. Not tapping is fine.

## Keys

| In the studio | | In a section run | |
| --- | --- | --- | --- |
| Space | record / stop | Space | record / stop (after the count-in) |
| Enter | next line with no take | Enter | accept & next |
| P | play my take | K | keep & next |
| V | the usual voice | R | mark redo |
| C | the voice set's own clip | P / V / C | my take / usual voice / set's clip |
| K / R | keep / redo | ← / → | back / skip |
| ↑ ↓ | move | Esc | close (your place is kept) |
| / | search | | |

## Mic tips

- A quiet room with soft things around (a closet of clothes is a good booth). Turn off fans and the heating blower if you can.
- 15 to 20 cm (a hand's width) from the mic, a little to the side so breath does not pop. Same distance every take.
- Watch the level bar: it should move well into the yellow when you speak, never sit on red.
- Say the line once, then stop: the studio trims the silence at both ends, and the run's count-in means the first sound is never cut off.
- **Pure sounds**: stops (/t/, /p/, /b/, /k/, /d/, /g/) are a short puff with **no "uh"** after them. Long sounds (/s/, /m/, /n/, /sh/) are held smoothly. The direction card says how for every sound; docs/plan/phonics-voiceover-script.md has the full script.
- Keep the same warm, unhurried voice across sessions; for a new session, play a few of your kept takes first to match them.
- The browser asks for the microphone once. Say yes; it is remembered for the site.

## A second made voice

`tools/voice/make-voice.mjs` makes a voice set with a speech model, the way Leda was made, for you to audition here before any child hears it. The `kore` set in the studio is a 22-line sample of the first phonics unit (Gemini `gemini-3.1-flash-tts-preview`, voice Kore, with each line's direction sent as notes). Leda itself is a Cloud Chirp 3 HD voice; making more Chirp voices needs a gcloud login token (Cloud TTS does not take API keys).
