# The game stays wide (backlog t-125)

Founder, 2026-12-28: "can we not just force the app to stay widescreen and not do the flippity-floppity?"

**Goal.** However the device is held, the game is on screen, whole, wide and playable. Nothing covers it because of how the device is held. Turning the device loses nothing.

## Words

- **Upright window:** taller than wide. **Wide window:** the rest.
- **Turned page:** the page's content drawn a quarter turn round inside an upright window, so it is wide along the long side of the glass.
- **Glass place:** a point of the window, as the browser reports it (`clientX`, `clientY`). **Page place:** the same point as the turned content counts it, from its own top left corner.

## When the page turns

All of these hold: the window is upright; the main pointer is a finger (`pointer: coarse`); the screen itself is upright (`screen.orientation`), or the browser cannot say. A narrow window on a desktop, and a narrow split-screen window on a tablet held wide, are not turned: the game fits the width, with sky above and below, and nothing covers it.

**Which way.** The picture stays where it was on the glass. While wide, the angle the browser drew at is remembered (`screen.orientation.angle`, or `window.orientation` on an older Safari). When the window goes upright the page turns by remembered angle minus the new one, 90 or 270 degrees. Opened upright, it takes the device's own first wide position (angle 90 on a device whose natural position is upright, 0 on one that is naturally wide).

**While someone types** (a text box has the focus) nothing is worked out again unless the device really turned: a keyboard can make a window shorter than it is wide.

**A real lock** is asked for where it can exist (installed web app: `screen.orientation.lock('landscape')`, refusal ignored). A locked window is wide, so the page does not turn.

## What turns, and how

1. `src/core/stayWide.ts`: the sums, no page: which turn, glass place to page place, a rectangle on the glass to one on the page. Unit tested.
2. `src/ui/stayWide.ts`: works out the turn at start and at every `resize` and orientation change, writes `data-turn` (`0`, `90`, `270`) on `<html>` and the page's width and height in px. It is the one place that asks for a point or a rectangle: `pagePoint(event, el)`, `pageRect(el)`, `pageSize()`.
3. `src/style.css`: `body` is turned by one transform. A transformed body is the box that every `position: fixed` thing inside it hangs on, so every layer in the body turns with it. A `<dialog>` opened with `showModal()` is in the browser's top layer, which no parent's transform reaches, so `html[data-turn] dialog` carries the same turn itself.
4. Before the script is here (the loading screen's first frames) a media query with the same three conditions turns the body, so the loading screen is wide from the first paint. `<noscript>` text puts the body back.
5. Units: `vw`, `vh`, `dvh` and `env(safe-area-inset-*)` always mean the glass. All of them become `var(--vw)`, `var(--vh)`, `var(--dvh)` and `var(--safe-*)`, plain in a wide window (`--vw: 1vw`) and swapped in a turned one. Nothing changes in a wide window.
6. Media queries by width or height cannot read a variable; each gets the matching line for a turned page.
7. Phaser: `src/scenes/turnedInput.ts` replaces four of its methods, only while turned: the size of the game's box, the canvas's place, its centring, and a pointer's place (`InputManager.transformPointer`, the one door every mouse and touch place goes through).

## Every place found

| Place | Settled by |
|---|---|
| Phaser `ScaleManager.getParentBounds`, `updateBounds`, `updateCenter` | `turnedInput.ts` |
| Phaser `InputManager.transformPointer` (`pageX`, `pageY`) | `turnedInput.ts` |
| Phaser `elementFromPoint` in its touch-cancel path | wants glass places and gets them: no change |
| `src/core/lostFingers.ts`, and its letting go in `main.ts` | compares touch numbers, not places: no change |
| `src/ui/studioRack.ts` drag and drop (16 studios) | `pagePoint`, `pageRect` |
| `src/ui/clinic.ts` drag, drop and demo | same |
| `bandJam.ts`, `train.ts`, `picnic.ts` demo slides | `pageRect` |
| `weather.ts` tap on the sky | `pagePoint`, `pageRect` |
| `a11yMirrors.ts` and captions (laid over the canvas) | `pageRect` |
| `villageFlyIn.ts` clip over the canvas | `pageRect`, kept in place if the page turns under it |
| `feedbackPanel.ts` drawing on a screenshot (testers) | `pagePoint`, `pageRect` |
| `devMapOverlay.ts` (dev) | `pagePoint`, `pageRect`, `pageSize` |
| `voiceStudioPage.ts`, `soundAuditStudio.ts` (dev, text pages) | never turned |
| `feedback.ts` styles | belong to an exported report, another page: no change |
| `#boot`, `#parent`, `#learning-trail`, `#stay-cover`, `#update-bar`, `#view-tools`, `#feedback-ui`, captions | in the body: turn with it; units by variable |
| 17 studio dialogs | top layer: turned by the `dialog` rule |
| `@media` 760 wide, 520 high (twice), 700 high, train 600 high | a line for the turned page |
| `@media print` (greeting card) | the body is put back for paper |
| `touch-action` | only `none` and `manipulation`, the same in both directions |
| `scrollIntoView`, lists that scroll | the browser scrolls inside a turned box by itself |

A unit test fails when `src/` uses the raw places, rectangles or units outside the listed files.

## A finger that is down during a turn

The picture stays where it was on the glass, so the finger is still on the same thing and its page place hardly moves: a carry goes on. If the browser takes the touch away it says so (`touchcancel`) and the game lets go as today; if it loses the touch silently, `lostFingers.ts` lets go at the next landing.

## Typing on a turned page

The keyboard belongs to the system and comes up along the short, lower side of an upright screen, a quarter turn from the turned text. Text and keyboard must face the same way. So when a text box in the grown-ups' area or the testers' notes gets the focus, that sheet (not the game) stands up to face the way the keyboard does, and stays so until it is closed. It does not turn back when the box loses the focus: the tap on a search result would miss.

The Android app's window gets shorter when the keyboard comes up (seen in an emulator: 1280 to 912 px). The page keeps its size and place, and the card of the sheet ends above the keyboard and scrolls, with the text box showing.

Not chosen: standing the whole grown-ups' area up from the start. A tablet with its rotation locked reports "upright" while it is held wide, and the sheet would lie on its side for no reason.

## Each platform

- **Android app.** `sensorLandscape` holds on phones and on tablets that follow it. From Android 16, for an app that targets 36, it is ignored on screens 600dp and wider (Google, "Behavior changes: apps targeting Android 16"), and the page turns. The first draft added `android:appCategory="game"`, which is exempt; tried in an emulator, the exemption means a band with black bars, not a lock, so it was taken out.
- **iPad app.** iPadOS 26 shows a landscape-only app as a band with black bars. So all four orientations are declared for the iPad, the page turns, and on iPadOS 26 and later the app asks the system to keep it wide (`prefersInterfaceOrientationLocked`, Apple TN3192: a wish, "the system does not guarantee"). The lock is asked for only while the app is wide and the iPad is not held the other way up, so it never holds the picture upside down.
- **Installed Android web app.** The manifest's landscape holds. Where it does not, the page turns.
- **Browser tabs, iPad Safari, installed iPad web app, phones.** The page turns.
- **Desktop.** Never turned, never covered.

No device is left that can neither lock nor turn, so the turn picture goes.

## Checks

Unit: the sums, both ways round and back. Browser, in an upright touch window and turning in mid-game: a tap, a carry, tracing, a studio's rack, the grown-ups' gate and its search box, a turn with a finger down, today's path, the first frame of loading, a narrow desktop window. Screenshots of each kind of screen in both directions.

## Answers to the grill (stay-wide-grill.md)

- **V1.** The angle is remembered only when both the window and the screen are wide.
- **H1.** A drag turns its start into a page place when the finger lands and keeps that, never the event.
- **H2.** The mark is cleared the next time a sheet of that kind is hidden, seen by a `MutationObserver` on its `hidden` attribute, so every way of closing it counts. Also when the page is no longer turned.
- **H3.** `pagePoint` and `pageRect` take the element they are for, and return glass places inside a stood-up sheet.
- **H4.** Accepted. The game is then fitted to the width of the upright window: smaller, whole, playable, not covered.
- **H5.** The page listens before the game is made, so it hears a resize first. The game is also told to measure again at once after each turn.
- **U1.** Accepted and told. In a browser the system's own turning movement (under half a second) still plays; the picture ends where it was. Where the system holds the screen wide (Android phones, tablets that follow the app's wish, the iPad app when granted) nothing moves at all.
- **U2.** The lock is asked for only while wide, and let go when the iPad reports the opposite wide position, after which it is taken again. If it is refused, the page turns, which is the same as Safari. The Swift is guarded for older compilers and systems.
- **C1.** Nothing here has been held in a hand. docs/ios.md and docs/android.md say which lines are from documentation only.
