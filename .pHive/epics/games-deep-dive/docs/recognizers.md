# On-device recognizers: a reading note

Dated 2026-12-26. Story gdd-20 (triage t-099). Reading only: no code, no dependency and no game behaviour changed.

Every page linked here was read on 2026-12-26. Sizes marked "measured" were downloaded and counted that day. Nothing here was run on a tablet.

## The question

The founder asked on 2026-12-25 whether the tablets' own AI libraries, or a small model such as Gemma, could help judge what a child draws, and added "most of it I think we can do it heuristically".

Two hard rules decide most of it:

- Nothing a child draws leaves the device.
- The game works with no network, on the first run too.

## Short answer

Stay with rules. None of the tablet libraries can say "this line has three sharp corners". They only name what the drawing looks like, and the game already knows what it asked for. The one thing worth trying after the corner work is small and already half in the code: compare the drawing against the other shapes as well as the one asked for (section 5).

## What the judge does today

`src/core/activities/writing/trace.ts` has two judges.

- **Tracing** (`checkStroke`): the line must start near the green dot, keep three quarters of its points inside a band round the model line, go the right way and get most of the way round.
- **No model** (`freeMatch`): the drawing and the model are scaled to the same box. Most of each must lie near the other. Letters and numerals must also have the right number of strokes, each going the right way.

Neither looks at corners. The audit (`docs/audit/writing-drawing.md`) measured what follows from that:

- a circle a little bigger than the middle of the triangle is taken as the triangle;
- an oval is taken as a V, and a closed O as a C;
- a to-and-fro scribble along the grey line is taken as any shape;
- with no model, a circle and a square are the same thing.

The plan (design discussion, Rule 6) is a corner rule: corners are marked in a table, and the line must turn sharply at each one.

## Two kinds of answer

Every option below gives one of two kinds of answer. The difference matters more than anything else in this note.

```
   what she drew            a tool that NAMES              a rule that MEASURES
   (corners rounded)

        .-.                 "TRIANGLE, fairly sure"        corner 1: turned sharply   yes
       /   \                                               corner 2: turned sharply   no
      /     \               one word, sometimes            corner 3: turned sharply   yes
     (_______)              with a score                   sides straight             yes
```

- A tool that **names** says which known thing the whole drawing is most like. It cannot say which corner was missed, so it cannot drive the hint "Stop at the corner, then turn".
- A rule that **measures** checks the line against the model that was asked for, place by place.

Other words used here:

- **Stroke**: one line from finger down to finger up, as a list of points.
- **Recognizer** or **classifier**: a tool that names.
- **Template matcher**: a classifier with no training. It keeps one example of each shape and picks the nearest.
- **Corner rule**: the planned rule that measures the turn at each marked corner.

## Comparison

"Cost" is my estimate. Small: one story, no dependency. Medium: a few stories and a new dependency. Large: a change to how the apps are built, or a training job.

| Option | Runs with no network | Adds to the download | Tablets it covers | "Three sharp corners"? | Cost to wire in |
|---|---|---|---|---|---|
| Corner rule (the plan) | Yes | Nothing | All three builds | **Yes.** Measures each marked corner | In the plan already |
| Template matcher, `$P` / `$Q` | Yes | About 100 lines of code | All three builds | No. Names the nearest shape | Small |
| ML Kit Digital Ink | Only after a first download | About 20 MB per model, fetched after install; cannot ship inside the app | Android 6+ and iOS 15.5+. Not the web build | No. Names it: TRIANGLE, RECTANGLE, ELLIPSE, ARROW, or a letter | Medium to large, plus a privacy problem |
| Apple PencilKit `PKStrokeRecognizer` | Yes | Nothing (part of the system) | iPads on iPadOS 27 only | No. Text only, no shapes | Medium (own native plugin) |
| Small model in the browser | Yes, once cached | 0.5 to 3 MB with TensorFlow.js; 4 to 6 MB with ONNX Runtime Web | All three builds | No. Names it, with a score | Large (no ready model; needs training data we may not collect) |
| Browser's own handwriting or AI interfaces | n/a | n/a | None of our tablets | n/a | Not possible |
| Gemini Nano (Android) | After a first download | Nothing in the app; the system holds the model | A short list of costly tablets | No. Words about a picture | **Not allowed:** terms bar apps for under-18s |
| Apple on-device language model | Yes, once the system has it | Nothing in the app | iPad mini (A17 Pro, A20 Pro) and iPads with M1 or later | No. Words about a picture | Medium, and a poor fit |
| Gemma 4 shipped by us | Yes | 2.58 GB | Tablets with memory to spare | No. Words about a picture | Large, and a poor fit |

## 1. Google ML Kit Digital Ink Recognition

**What it is.** Google's handwriting recognizer for apps. Google says it is the same technology as in Gboard and the Quick, Draw! game. It takes strokes (x, y, time) and returns guesses. [Overview](https://developers.google.com/ml-kit/vision/digital-ink-recognition)

**On device?** Yes for the recognition. The overview says it "works fully offline" and "the user's handwriting stays on the device". The terms say the same of all ML Kit: input is processed on the device and is not sent to Google. [Terms and privacy](https://developers.google.com/ml-kit/terms)

**But the model is a download.** The model cannot be packed into the app. Digital ink is one of three ML Kit features whose models are "downloaded on demand after installation" only. [Installation paths](https://developers.google.com/ml-kit/tips/installation-paths) The Android guide says "around 20MB of storage is required per language". [Android guide](https://developers.google.com/ml-kit/vision/digital-ink-recognition/android) English letters and shapes are two separate models. So a tablet that has never been online with the game has no recognizer, and the rules would still have to do the whole job there.

**What it recognises.** [Model list](https://developers.google.com/ml-kit/vision/digital-ink-recognition/base-models)

- Text in more than 300 languages. It returns the letters it thinks were written, best guess first, with no score.
- A shapes model that returns one of four words: "RECTANGLE", "TRIANGLE", "ARROW", "ELLIPSE". No square as distinct from a rectangle, no circle as distinct from an oval, no star or heart.
- An "autodraw" model that names everyday objects in English.
- An emoji model.
- Nine editing gestures (strike, scribble, caret and so on). One is called `corner:downleft`; it is a text-editing mark, not a corner counter.

Only the shape models give a score. Google's own guide names our problem: "a rectangle with very rounded edges could be seen as either a rectangle or an ellipse". It also reads the whole drawing as one shape.

**Corners or a name?** A name. For letters it would tell an oval from a V and a closed O from a C. It would not check the start dot, the direction or the order of strokes, and it cannot tell c from C, o from O or 0, or l from 1 (Google's overview gives the vertical bar, 1 and l as its own example).

**Licence and terms for a children's app.** The kit is free and closed. It is under the ML Kit terms and the Google APIs terms; no reverse engineering. The trouble is this sentence in the terms: "The ML Kit APIs also send metrics about the performance and utilization of the APIs in your app to Google." The disclosure pages list what is sent: device maker, model and system version, the app's id and version, a per-install identifier, timings, event types, error codes, and for digital ink the languages set. [Play disclosure](https://developers.google.com/ml-kit/android-data-disclosure), [App Store disclosure](https://developers.google.com/ml-kit/ios-data-disclosure) I found no switch to turn this off.

That meets three rules head on:

- Our own standing rule: no analytics in child screens.
- Apple, guideline 1.3: Kids Category apps "may not send personally identifiable information or device information to third parties" and "should not include third-party analytics", with narrow exceptions. [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Google Play Families: apps only for children "must not contain any APIs or SDKs that are not approved for use in primarily child-directed services". [Families policy](https://support.google.com/googleplay/android-developer/answer/9893335) The ML Kit terms do not say whether it is approved.

The drawing itself would stay on the device. The usage counts would not.

**How it is reached from Capacitor.** There is a plugin: `@capacitor-mlkit/digital-ink-recognition` (Capawesome, unofficial, Apache-2.0). [Plugin page](https://capawesome.io/docs/sdks/capacitor/mlkit/digital-ink-recognition/) It takes strokes from pointer events, which is what the game already has. It has `downloadModel`, `getDownloadedModels`, `recognize`. All of it is "only available on Android and iOS".

- Version 8.2.2 (2026-10-31) is the last for Capacitor 8 and is marked deprecated. Version 9.0.0 (2026-12-14) needs Capacitor 9. The game is on Capacitor 8.6.
- On iOS, Google ships ML Kit for CocoaPods only. The game's iOS project uses Swift Package Manager (`ios/App/CapApp-SPM`). The plugin's Swift Package path is "experimental" and loads ML Kit from an unofficial repackaged copy.
- ML Kit on iOS needs iOS 15.5 ([release notes](https://developers.google.com/ml-kit/release-notes)); the game targets 15.0. On Android it needs API 23; the game is at 24.

**Cost.** Medium to large: the plugin, a change to how the iPad app is built, a download step with a fallback, new privacy labels on both stores, and review risk. The web build gets nothing.

## 2. Apple, on iPad

**PencilKit `PKStrokeRecognizer`.** New in iPadOS 27 (announced June 2026). [Class](https://developer.apple.com/documentation/pencilkit/pkstrokerecognizer), [guide](https://developer.apple.com/documentation/pencilkit/recognizing-handwriting-and-converting-to-text), [WWDC26 session 203](https://developer.apple.com/videos/play/wwdc2026/203/)

- On device: "recognition works offline and no handwriting data leaves the device". The model "is included with the operating system", so it adds nothing to the download. No metrics clause.
- It returns text: the single most likely reading of the strokes, or nothing. It can also search inside handwriting. 29 languages.
- It does not recognise shapes, and it gives no score and nothing about corners.
- It does not need Apple's own canvas. A drawing can be built from points in code (`PKStrokePath`, `PKDrawing(strokes:)`, both older than iPadOS 27), and the session says so: use it "even without PKCanvasView". So finger strokes from the web view can be sent across as points and recognised. Nothing in the pages ties it to the Pencil.
- One caution from Apple: it "works best when handwriting is scaled as if drawn on standard US Letter or A4 paper". Our capitals are 280 to 350 px tall, so they would need scaling down first.
- Coverage: iPadOS 27 only. That is iPad (9th generation) and later, iPad mini (6th generation) and later, iPad Air (4th generation) and later, iPad Pro 11-inch (2nd generation) and later, iPad Pro 12.9-inch (4th generation) and later. [Apple's list](https://support.apple.com/guide/ipad/supported-models-ipad213a25b2/ipados) Older iPads, and iPads not yet updated, get nothing.
- Capacitor: I found no plugin. It would be our own small Swift plugin.

It could answer "did she write a V or an O?" on new iPads. It cannot help with shapes, and it does not judge how a letter was formed.

**Other Apple pieces, and why not.**

- Scribble (`UIScribbleInteraction`) turns Pencil writing into typed text in text fields. It is for text boxes and the Pencil. [Page](https://developer.apple.com/documentation/uikit/uiscribbleinteraction)
- Vision (`RecognizeTextRequest`, iOS 18) reads text in a picture. The drawing would have to be turned into a picture first, and the page does not say it reads handwriting. [Page](https://developer.apple.com/documentation/vision/recognizetextrequest)
- The on-device language model is in section 4.

## 3. The plain web build

**None of the store kits.** The ML Kit plugin and PencilKit exist only inside the apps.

**The browser's own interfaces do not reach our tablets.**

- Handwriting Recognition API: Chrome's page describes only a ChromeOS version, English only. [Chrome page](https://developer.chrome.com/docs/web-platform/handwriting-recognition) Browser support data lists it behind a flag in Chrome and absent from Safari and Firefox. [Support data](https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json)
- Chrome's built-in AI (Prompt API, Gemini Nano): desktop only. It needs 22 GB free and either more than 4 GB of graphics memory or 16 GB of memory. "Chrome for Android, iOS, and ChromeOS on non-Chromebook Plus devices are not yet supported". [Chrome page](https://developer.chrome.com/docs/ai/get-started)

**A small model run in the page.** This is the one way to have a recognizer in all three builds. The game's offline cache would hold it, so it works with no network. Sizes, measured from the public packages:

| Piece | Size | Sent compressed |
|---|---|---|
| TensorFlow.js 4.22.0, whole (`tf.min.js`) | 1.47 MB | 0.37 MB |
| TensorFlow.js, only core + layers + plain backend | 0.85 MB | 0.23 MB |
| ONNX Runtime Web 1.31.1 (`ort.wasm.min.js` + its `.wasm`) | 14.9 MB | 3.85 MB |
| A Quick Draw style model, 345 classes ([DoodleNet](https://github.com/yining1023/doodleNet)) | 2.18 MB | not measured |

A model for only our shapes, letters and numerals would be smaller, perhaps 0.1 to 1 MB. That is a guess; nobody has trained it. TensorFlow.js has had no release since 4.22.0 in October 2024; Google's current web runtime is [LiteRT.js](https://ai.google.dev/edge/litert/web), which I did not measure.

The size is fine. The model is the problem.

- No ready model fits. Quick Draw models were trained on adults drawing objects quickly. They do have circle, square, triangle, star and zigzag among 345 classes, but they work from a picture of the drawing and know nothing of letters.
- Training our own needs many drawings by small children. We may not collect them from the game.
- Training on made-up wobbly copies of our own models teaches the network only what the rules already say.
- The answer is still a name and a score.

**Cost.** Large: data, a training job, tests for a judge nobody can read, and a new dependency to keep up.

## 4. Gemma, Gemini Nano and other on-device language models

**Gemini Nano on Android.** Reached through ML Kit's GenAI interfaces. [Overview and device list](https://developers.google.com/ml-kit/genai)

- Tablets on the list: Samsung Galaxy Tab S12+ and S12 Ultra, Lenovo Idea Tab Pro Gen 2, Legion Tab Gen 5 and Yoga Tab Plus Gen 2, OnePlus Pad 3, Honor MagicPad 4, Xiaomi Pad Mini. The rest are high-end phones. No low-cost tablet is on it.
- It can take a picture and a question. A new "Decisions" interface (alpha) answers yes/no about a picture with a probability. [Decisions](https://developers.google.com/ml-kit/genai/decision/android)
- The device must be online for the first use, the app must be in front, and there is a use limit per app.
- **It is not allowed here.** The extra terms say: "You also won't use the Services as part of a website, application, or other service that is directed towards or is likely to be accessed by individuals under the age of 18." [GenAI terms](https://developers.google.com/ml-kit/genai-terms) That ends it for this game.

**Apple's on-device language model** (Foundation Models framework, iPadOS 26 and later). [Framework](https://developer.apple.com/documentation/foundationmodels)

- Only on iPads that support Apple Intelligence: iPad mini (A17 Pro, A20 Pro) and iPads with M1 or later. [Apple's requirements](https://support.apple.com/en-us/121115) The system holds the model (up to 8 GB, or 14 GB on the newest).
- Apple's [acceptable-use page](https://developer.apple.com/apple-intelligence/acceptable-use-requirements-for-the-foundation-models-framework/) has no age bar that I could find.
- It would be our own Swift plugin.

**Gemma, shipped by us.** Gemma 4 is open (Apache 2.0) and takes pictures. [Model card](https://ai.google.dev/gemma/docs/core/model_card_4) The smallest, Gemma 4 E2B, is a 2.58 GB file and uses 0.6 to 1.7 GB of main memory on this year's top phones. It runs through LiteRT-LM: Android is stable; iPad and the browser are "early preview", and the browser build is made for WebGPU. [LiteRT-LM](https://ai.google.dev/edge/litert-lm/overview)

**Is a language model a sensible tool for "is this a triangle with three corners"?** No.

- It answers in words about a picture. The game has the exact points of the line; turning them into a picture and asking about it throws that away.
- It is not steady. The same drawing can get a different answer. We could not write the test "the model with every point pushed 15 px always passes".
- This is the kind of task these models are weak at. A 2024 study gave large picture-reading models seven very simple tasks, such as counting how many times two lines cross. They averaged 58%. [Vision language models are blind](https://arxiv.org/abs/2407.06581) Small on-device models were not in that study; I would not expect them to do better.
- It takes seconds and gigabytes. A corner rule takes less than a millisecond and no bytes.
- It covers a small share of tablets, so the rules would still be needed everywhere else.

## 5. A plain template matcher (`$1`, `$P`, `$Q`)

**What it is.** A family of very small recognizers from the University of Washington. Each keeps one or a few example drawings per shape, moves and scales the new drawing to match, and picks the nearest example. No training, no model file. [$1](https://depts.washington.edu/acelab/proj/dollar/index.html), [$P](https://depts.washington.edu/acelab/proj/dollar/pdollar.html), [$Q](https://depts.washington.edu/acelab/proj/dollar/qdollar.html)

- `$1` (2007): one stroke only, "about 100 lines of code". It ignores turn, size and place. Its own paper says it cannot separate "squares from rectangles, circles from ovals, or up-arrows from down-arrows". [Paper](https://faculty.washington.edu/wobbrock/pubs/uist-07.01.pdf)
- `$P` (2012): treats the drawing as a cloud of points. "Stroke number, order, and direction are all ignored." About 70 lines. [Paper](https://faculty.washington.edu/wobbrock/pubs/icmi-12.pdf)
- `$Q` (2018): the same method as `$P`, made much faster for slow devices.
- New BSD licence. The reference JavaScript files are 14 to 29 kB each with their sample shapes. Runs anywhere, with no network.

**We already have half of one.** `freeMatch` in `trace.ts` is a point-cloud match of this kind. Its fault is that it compares the drawing with only the shape asked for and passes anything near enough. A circle is near enough to a square. A `$P` matcher asks a different question: of all the shapes I know, which is nearest?

**A small check.** I wrote `$P` from the paper's listing (32 points) and gave it made-up drawings about 300 px across. Lower is nearer; the nearest wins. This is my own scratch check, not kept in the repo, with made-up lines and no real child's drawing.

| Drawn | Nearest | Next |
|---|---|---|
| Triangle, every point pushed up to 15 px | triangle 0.72 | circle 2.23 |
| Triangle, corners rounded by 1/8 of the side | triangle 0.48 | circle 1.69 |
| Triangle, corners rounded by 1/4 | triangle 1.01 | circle 1.24 |
| Triangle, corners rounded by 3/8 | **circle** 0.68 | triangle 1.69 |
| Circle | **circle** 0.06 | square 1.48 |
| Square, corners rounded by 1/4 | square 0.74 | circle 1.13 |
| Square, corners rounded by 3/8 | **circle** 0.86 | square 1.09 |
| To-and-fro scribble along the triangle | triangle 0.78 | circle 2.22 |
| 9/10 of the triangle, left open | triangle 0.77 | circle 2.33 |
| Triangle as three lines in any order | triangle 0.66 | circle 2.23 |
| Oval where V is asked (V, U, C, O known) | **O** 0.29 | U 0.98 |
| Closed oval where C is asked | **O** 0.14 | U 1.09 |
| V with its point rounded by 1/4 | V 1.07 | U 1.10 |
| V drawn backwards | V 0.00 | U 1.87 |

**What it can tell apart.** A circle from a triangle or a square. An oval from a V. A closed O from a C. Those are three of the audit's faults.

**What it cannot.**

- The scribble along the line scores the same as a careful triangle. A cloud of points has no order.
- A shape left open, a line drawn backwards, strokes in the wrong order: all pass, by design.
- A triangle with corners rounded by a quarter still wins as a triangle, narrowly. The plan wants a quarter refused where the triangle is first drawn. The matcher's line between "triangle" and "circle" sits wherever the examples put it; it cannot be set per level.
- It scales every drawing to the same size, so it is no use for tracing, where the line must sit on the model.
- It cannot say which corner was missed.

**Against a rule that counts corners.**

| | Corner rule | `$P` matcher |
|---|---|---|
| Asks | Did the line turn sharply at each marked corner? | Which known shape is this nearest? |
| Rounded corners | Refused at a setting we choose per level | Passes until it looks more like a circle |
| Scribble along the line | Caught (with the forward-only check) | Not caught |
| Circle for a square, no model | Caught: no corners | Caught: nearer the circle |
| Can name the missed corner for the hint | Yes | No |
| Tested with pass and fail lists | Yes | Yes |

The corner rule does everything the matcher does for this game, and more. The matcher's one use is as a second check on the no-model turn if the corner rule there proves hard to tune: refuse the drawing when it is nearer another shape than the one asked for.

**Cost.** Small: about 100 lines of plain TypeScript beside `freeMatch`, with unit tests.

## Not confirmed

- The download size of ML Kit's shapes model. Google gives "around 20MB" per language and no figure for shapes.
- Whether ML Kit counts as approved for apps aimed only at children on Google Play, and whether its metrics fit Apple's narrow exception in guideline 1.3. Neither store says. I read the rules, not a review result.
- Whether ML Kit's metrics can be turned off. I found no setting.
- Whether the Capacitor plugin's 8.2.2 passes the `zxx-Zsym-x-shapes` model tag through. Its page names only the autodraw and emoji tags.
- How well any recognizer reads a three-year-old's finger strokes. Nothing here was run on a device.
- How `PKStrokeRecognizer` does with one large letter drawn by finger and scaled down.
- Whether Apple's on-device model is switched on for a child's Apple Account.
- The size of a small model trained for our own shapes and letters.
- LiteRT.js download size.
- How any small on-device language model does at counting corners. The study cited tested large ones.

## Recommendation

Stay with rules, and try no recognizer as a judge. Every tablet library here names the drawing ("this looks like a triangle") and none can say where a corner was missed, which is the thing the corner rule and its hint need; the game always knows what it asked for, so a name adds little. ML Kit would be the nearest fit and fails on three counts: its model must be downloaded after install, so the first run with no network has nothing; it sends usage metrics about the app to Google from a children's game; and it does nothing for the web build. Gemini Nano is barred for apps aimed at under-18s by its own terms, and a language model is the wrong tool for counting corners anyway. After the corner stories (11 and 12) are measured against their pass and fail lists, the one cheap thing worth trying is to give the existing no-model match the other shapes to compare against, in the manner of `$P`: about 100 lines, no download, no network, all three builds. Apple's new stroke recognizer is worth a second look only if a later game wants "write any letter, any way you like" on iPadOS 27 and up.
