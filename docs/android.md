# Android build

The Android app is the PWA build (`dist/`) wrapped with Capacitor 8 (`android/`). Build it on dragon through Pantheon, never on the founder's Mac.

## Build on dragon

```sh
npm ci
bash scripts/android-build.sh          # debug APK: build/android/kids-learning-app-debug.apk
bash scripts/android-build.sh release  # signed release AAB + APK (needs the upload key, below)
bash scripts/android-build.sh unsigned # unsigned release APK for F-Droid, no keys
```

F-Droid preparation, recipe and outstanding validation: [fdroid.md](fdroid.md).
Unsigned mode clears upload-key environment variables and writes
`build/android/kids-learning-app-release-unsigned.apk`; F-Droid signs its own
build. This APK cannot be installed until signed. The Google Services plugin
is not part of the build.

The script:

1. Uses `JAVA_HOME` if it is JDK 21 or newer. Otherwise it downloads a pinned Temurin JDK 21, checks its sha256, and keeps it under `$GRADLE_USER_HOME/jdks` (default `~/.gradle/jdks`). Capacitor 8 needs JDK 21, and the runner only has JDK 17.
2. Runs `npm run build` and `npx cap sync android` (copies `dist/` into the app), then `node scripts/store-web.mjs android/app/src/main/assets/public`, which takes out the voice pack folders (about 26.6 MB that only the website's service worker reads; the app plays the single clips). See "The store builds and the later download" in `docs/dev.md`.
3. Runs Gradle (`assembleDebug`, or `bundleRelease` + `assembleRelease`) and copies the output to `build/android/`.

It needs `ANDROID_HOME` or `ANDROID_SDK_ROOT` pointing to an SDK with platform `android-36` and build-tools `36.0.0` (on the runner: `/opt/android-toolchain`). Build-tools are pinned to the installed 36.0.0 for every module (`buildToolsVersion` in `android/variables.gradle`, applied in `android/build.gradle`). Without the pin, AGP tries to install its default build-tools into the read-only SDK and fails.

Versions: `versionName` / `versionCode` in `android/app/build.gradle` (1.2.0 / 12, a test build of 2026-12-31 with the land in the west; 11, of 2026-12-30, was built but not uploaded. On 2026-12-23, 1.0.0 / 2 went to Play for review, and the internal testing track got 1.0.1 / 3 and then 1.1.0 / 4. On 2026-12-24 the internal testing track got 1.1.1 / 5, built from main `669056e2`. On 2026-12-26 the internal testing track got 1.1.2 / 6, built from main `e5bc1f93`, and the same build was sent to Google for review as the production update. Later on 2026-12-26 the internal testing track got 1.1.3 / 7, the fix release built from main `c18969f6`; production still had 1.1.2 / 6 in Google's review then, so when that is approved the build to promote is 7. In the evening of 2026-12-26 the internal testing track got 1.1.4 / 8, the fix release built from main `b2a6fc57` (the sound lock, the lock that keeps the tablet on the game, the train table in the Jump list and on the map's place card, first aid for the train table); production still had 1.1.2 / 6 in Google's review then and was not touched, so when that is approved the build to promote is 8. On 2026-12-27 the internal testing track got 1.1.5 / 9, the fix release built from main `c6efd748` (touches kept being lost after the greenhouse); 1.1.2 / 6 was still in Google's review and was not touched, so the build to promote is now 9. On 2026-12-29 the internal testing track got 1.1.6 / 10, built from main `a31bd1cd`; Google had approved 1.1.2 / 6 on 2026-12-28, so the same build was sent for review as the production update. The next upload needs 12). Raise `versionCode` for every upload to Play.

## Install on a tablet (debug APK)

- **USB:** turn on Developer options and USB debugging on the tablet, then `adb install -r build/android/kids-learning-app-debug.apk`.
- **Sideload:** copy the APK to the tablet (or download it from the ticket), open it, and allow "install unknown apps" for the file manager or browser when asked.

The debug APK is signed with a debug key and is for testing only. Play only accepts a release AAB signed with the upload key.

## The app on Android

- Landscape only (`sensorLandscape`), full screen: `MainActivity` hides the status and navigation bars (a swipe shows them for a moment).
- Speech uses the device's text-to-speech engine through `@capacitor-community/text-to-speech`, because Android's WebView has no `speechSynthesis`. A tablet with no TTS engine stays silent, but every activity still works.
- No service worker in the app. Capacitor serves the files from the APK, so it works offline from the first launch.
- Permissions: only `INTERNET`, which the Capacitor template needs. The app loads nothing from the network (`tests/unit/privacy.test.ts` fails if `src/` ever adds a network call or an outside link). Removing the permission has not been tried on a device, so it stays for now (docs/decisions.md).
- WebView debugging is on in debug builds and off in release builds (Capacitor's default).
- Every launch logs "Error injecting safe area CSS: TypeError: Cannot read properties of null (reading 'style')". It comes from Capacitor's own `SystemBars` plugin, which writes `--safe-area-inset-*` values before the page exists. The game uses none of those values, so nothing is lost. Left as it is (triage t-086): switching the plugin's inset handling off would also change how the keyboard and the system bars behave.
- The grown-ups area speaks about an Android tablet only: its privacy text, credits and "On this tablet" follow `Capacitor.getPlatform()` (`privacyPolicyFor`, `creditsFor` in `src/parent/`). Seen in the emulator on 2026-12-24 with 1.1.1.

### The game stays wide

`MainActivity` asks for `sensorLandscape`. Phones, and tablets that follow it, then never turn the screen upright. From Android 16, for an app that targets 36 (this one does), a screen 600dp or wider ignores the wish ([Google, behavior changes for apps targeting Android 16](https://developer.android.com/about/versions/16/behavior-changes-16)): the app fills the glass however it is held, and the page turns its own content to stay wide (docs/dev.md "The game stays wide").

**Do not add `android:appCategory="game"`.** Google exempts games, so the flag looks like the way to keep the lock. It is not a lock on a tablet: tried on 2026-12-28 in an Android 16 tablet emulator (1280 x 800), the app upright became a band of 800 x 600 with black bars above and below. Without the flag the game filled the whole glass, turned. A tablet with an older Android that treats a landscape wish that way shows the band too, as before.

Seen in the same emulator: the app without the flag, upright, with the gate, the search box and the name box used with the system's keyboard; and the web page in Chrome, turned from wide to upright. To hold the emulator upright use `adb shell wm user-rotation lock 1` and start the app with `am start`; `monkey` lets go of the rotation. Not checked on a real tablet.

## Keep the tablet on Ramble Hollow (the kiosk lock)

Founder, 2026-12-26: "lock the device to the screen ... so that the kid can more easily basically stay on the screen and you can hand it over without worrying that they're going to get into another app" (backlog t-107).

A grown-up turns it on in the grown-ups' area, on the Lock tab ("Keep the tablet on Ramble Hollow", On and Off). What happens then:

- The app asks the tablet to pin it (`Activity.startLockTask()`, through the app's own plugin `StayLockPlugin.java`, named in `MainActivity`). The tablet shows its own question, "App is pinned", with "No thanks" and "Got it". This needs no permission and no setup: it works with the tablet's "App pinning" setting off.
- While pinned, Home and the list of open apps do nothing, another app cannot be started, and the notification shade stays closed.
- The switch is kept on the tablet (`kla.stayLock`). While it is on and the screen is not pinned, the game waits behind a cover with one big padlock button ("Pin to play") that asks the tablet again, so a child never plays unpinned: after the app is opened again, after "No thanks", or after she unpins with the tablet's own buttons. The app asks the tablet whether it is still pinned (every two seconds while pinned, twice a second while the game waits, and when the app comes back to the front), because a tablet tells an app nothing when someone unpins it or answers its question. Presses do not reach the game under the cover, which lies over everything in the game and under the grown-ups' area.
- The app never asks by itself: the tablet's question shows only after a tap on the switch or on the cover's padlock, so a "No thanks" cannot loop. Before handing the tablet over, tap the padlock and "Got it".
- The switch only goes off by a grown-up's hand. If the tablet refuses when the switch is first turned on, it stays off and the Lock tab says so. If the tablet refuses later, at the cover, the game keeps waiting and the cover says to close anything else on the screen or tap Grown-ups.
- Leaving: the switch (behind the grown-ups' gate; the cover has a small "Grown-ups" button for it), or the tablet's own unpin, which is hold Back and Overview together, or swipe up and hold on a tablet with no buttons.
- A lock a child cannot undo needs one tablet setting: Settings, search "App pinning" (some tablets say "Pin app"), and turn on asking for the PIN before unpinning. With it on, both ways of leaving end at the tablet's lock screen.

The logic is in `src/core/stayLock.ts` (the switch) and `src/ui/stayCover.ts` (the cover); the bridge is `nativePinner()` in `src/native.ts`. An iPad and a browser cannot be asked by an app, so the Lock tab there shows the steps for the tablet's own lock (Guided Access, or pinning by hand) and no switch.

Checked in the emulator on 2026-12-26 (Android 16 tablet, debug build of this branch, "App pinning" off in Settings):

| Step | Result |
|---|---|
| Switch on | the tablet's "App is pinned" question shows; "Got it" pins (`mLockTaskModeState=PINNED`) |
| Home key, Recents key, starting Settings from outside, pulling the notification shade | the game stays in front; Settings fails to start (error 101) |
| The tablet's own unpin | the cover is up within 5 s; a press where the sticker book button is does nothing |
| "No thanks" on the question | the cover stays |
| "Got it" from the cover | pinned again, cover gone |
| App force-stopped and opened again | the cover is there when the map shows |
| Tablet PIN set and "ask for PIN before unpinning" on, then the tablet's own unpin | the tablet's lock screen shows |
| The same, then the switch turned off in the game | unpinned, and the tablet's lock screen shows |

Not checked on a real tablet. Tablet makers change the wording of the pin question and where the setting lives (Samsung calls it "Pin app").

## The device's backup keeps the progress

A family that turns on backup in the tablet's settings gets the stars back on a new or reset tablet. The game adds no account and makes no network call for it: Android's own backup (Auto Backup, up to 25 MB per app, in the grown-up's Google account, encrypted with the screen lock on Android 9 and newer) does the carrying.

- The game saves in the WebView (`localStorage`). That is not a safe thing to back up: a half-restored browser profile is worse than none, and past 25 MB nothing is backed up at all. So in the app each save of `kla.progress`, `kla.phonics` and `kla.adaptive.v1` is also written, about 1.5 s later and again when the app goes to the background (the Reading Cabin's own saves of `kla.phonics` ride along with the next of either), to the app's native settings store through `@capacitor/preferences` (`src/core/backupMirror.ts`, `src/native.ts`). On Android that is `shared_prefs/CapacitorStorage.xml`.
- The backup carries **only that file**. `android:dataExtractionRules` (`res/xml/data_extraction_rules.xml`, Android 12 and newer, cloud backup and device-to-device transfer) and `android:fullBackupContent` (`res/xml/backup_rules.xml`, Android 11 and older) each have one `<include>`, and an include means everything else is left out: the WebView profile (`app_webview`), databases and caches. `android:allowBackup` stays `true`.
- At launch, before the game reads its progress: if the WebView has no usable progress and the settings store has one, the copy is put in. If both exist the WebView's wins (it is the live one). The launch waits at most 2 s for the settings store.
- A game that had to start without the settings store's answer (it could not be read, or took longer than the 2 s) while the WebView had no progress is "unsure": what it saves could be a fresh start beside a good copy. The WebView remembers that (`kla.backup.unsure`), and nothing is written to the settings store. The next launch that gets an answer settles it: the one with more stars stays, the copy on a tie. If the copy answers late in the same launch, the running game stops saving the three records and the page starts again with the copy.
- An Undo in the grown-ups' area that takes the tablet back to having no progress takes the copy out of the settings store too, so the undone copy does not come back at the next launch.
- The three records are one set, joined by the child's id. While the WebView's progress is readable the settings store follows it, and a side record the WebView no longer has is taken out (a copy brought back in the grown-ups' area can come without a reading path), so one child's reading path never comes back on another child. While the progress is missing or unreadable nothing is written or taken out.
- Not in the backup: saved pictures (IndexedDB), the grown-up PIN, the lock, sound and season settings. A restored tablet starts with no PIN.

### Testing it on a device

Run on 2026-12-23 on an Android 16 emulator (Google Play image, debug build, the local transport): the backup took only `CapacitorStorage.xml`; after an uninstall and install the data folder held only that file before the first launch; the first launch showed the stars and both children again; pressing Home wrote a fresh save to the file. **Not run yet**: a real tablet, Google's own transport (a backup to a Google account), a device-to-device transfer, a release build, and Android 11 or older (`backup_rules.xml`). The steps, with a debug or release build installed and USB debugging on:

```sh
adb shell bmgr enabled                      # must say "enabled" (Settings, Google, Backup)
adb shell bmgr list transports              # the one with * is in use
# play until there is a star or two, press Home (the copy is written when the app goes to the background), then:
adb shell run-as app.ramblehollow cat shared_prefs/CapacitorStorage.xml | head -c 400   # debug builds only: the mirror is there
adb shell bmgr backupnow app.ramblehollow   # want "Package app.ramblehollow with result: Success"
adb uninstall app.ramblehollow
adb install build/android/kids-learning-app-debug.apk    # Android restores the backup during the install
# open the app: the stars are back. If not, restore by hand and look at the log:
adb shell bmgr restore app.ramblehollow
adb logcat -d | grep -i -E "BackupManager|FullRestore|ramblehollow"
```

To test without a Google account, switch to the local transport first: `adb shell bmgr transport com.android.localtransport/.LocalTransport` (and back afterwards, with the name `bmgr list transports` showed). To see exactly which files a backup takes: `adb shell bmgr backupnow app.ramblehollow --monitor-verbose`.

Two things to check on a real tablet: that the restored file is only `CapacitorStorage.xml`, and that a tablet with stars of its own is not overwritten by an older backup (install over the top, without uninstalling: the stars stay; seen on the emulator).

The other way to move progress, on every platform, is the file a grown-up saves and brings back in the grown-ups' area (Device, "Keep the progress"; `src/core/progressCopy.ts`). In the Android app "Bring back a copy" works through the system file picker (run on the same emulator: pick a file in Downloads, see what it holds, Replace, the stars change and the settings store follows); "Save a copy" is not shown, because the WebView can neither download a file nor open the share sheet, and a button that does nothing is worse than none. A grown-up who wants a file from an Android tablet has the device backup instead.

## Release signing (upload key)

Play App Signing holds the key that signs what users install. We keep an **upload key** that signs each AAB we upload. The founder or Pantheon creates it once:

```sh
keytool -genkeypair -v -keystore kla-upload.jks -alias upload \
  -keyalg RSA -keysize 4096 -validity 10000
```

Store the keystore and both passwords in the vault (Portunus), never in git (`*.jks` and `*.keystore` are ignored). A release build reads them from the environment only:

| Variable | What |
| --- | --- |
| `KLA_UPLOAD_KEYSTORE` | absolute path to the `.jks` file |
| `KLA_UPLOAD_KEYSTORE_PASSWORD` | keystore password |
| `KLA_UPLOAD_KEY_ALIAS` | key alias (`upload`) |
| `KLA_UPLOAD_KEY_PASSWORD` | key password |

Without them, `release` mode stops before building. Output: `build/android/kids-learning-app-release.aab` (upload this) and `-release.apk` (to sideload the exact release build). Check a release APK's signer with `apksigner verify --print-certs`.

If the upload key is lost, Play support can reset it. The app signing key stays with Google.

## Putting it on Google Play (founder's step)

The founder does this from his own Play Console account. See docs/store.md for the kids-category checklist.

1. Create the app in Play Console: free, app (not game) or game per his choice, default language English (US).
2. Upload `kids-learning-app-release.aab` to a testing track first.
3. A personal developer account created after Nov 13, 2023 must run a **closed test with at least 12 testers opted in for 14 days in a row** before production access ([Play Console help](https://support.google.com/googleplay/android-developer/answer/14151465)). Organization accounts are not covered by this rule. Budget about three weeks for the first release.
4. Fill in the App content section (docs/store.md), then apply for production access and roll out.

A new build on the internal testing track (done for every version so far): Test and release, Internal testing, **Create new release**, upload the bundle, release notes, **Next**, **Save and publish**, then **Save and publish** once more in the box "Publish change on Google Play?". It goes to the testers at once and does not touch a production review that is running. In the T3 browser the second button is inside a `material-dialog`; the first button with that name on the page is not it.

**Google approved the app.** Production release 2 (1.0.0), sent on 2026-12-23 at 2:01 PM Central, was published on 2026-12-25 at 3:20 AM Central (Publishing overview, Submission activity). The listing is public: `https://play.google.com/store/apps/details?id=app.ramblehollow`.

**A production update** (first done on 2026-12-26 for 1.1.2): on the internal testing track, **Promote release**, **Production**; the bundle and its notes come along. The release notes here are public ("What's new" on the listing), so write them for parents, covering everything since the version that is live. **Next**, **Save** (full roll-out), then on Publishing overview **Submit 1 change for review** and **Send changes for review**. Managed publishing is off, so the update goes live by itself when Google approves it. Google quotes up to 7 days; the first review took a day and a half.

**1.1.3 / 7 is the first store build without the voice pack folders** (`scripts/store-web.mjs`). Play Console showed 98.1 MB for a new install, 27.5 MB less than 1.1.2. Before the upload the signed APK was run in the emulator on dragon: it opens on the home map, and in the writing room a 200 ms press on a game's sign, right after closing that game, leaves the name card open (the fault 1.1.2 has).

**1.1.4 / 8** went to the internal testing track on 2026-12-26 at 7:28 PM Central. Play Console showed 98.1 MB for a new install (4.7 KB more than 1.1.3). Before the upload the signed APK was installed in the emulator on dragon: it reports version 1.1.4 (8) and opens on the home map with the grown-ups' padlock and the sound button in place. The lock that keeps the tablet on the game was checked in the emulator on the debug build only (the table above); the release build does not shrink or rename code (`minifyEnabled false`), so the same plugin code is in it.

**1.1.5 / 9** went to the internal testing track on 2026-12-27 at 10:32 AM Central. Play Console showed 98.1 MB for a new install. The signed APK was then run in the emulator on dragon: it reports 1.1.5 (9) and opens on the home map; after five touches on the greenhouse's tools and Back, a tap on a game in the room opens its name card (the fault this release fixes), and the log shows no crash.

**1.1.6 / 10** went to the internal testing track on 2026-12-29 at 1:03 AM Central (98.1 MB for a new install, 1.7 MB as an update from 1.1.5) and was promoted to production the same night, for review. The signed APK was first run in the emulator on dragon: it reports 1.1.6 (10); with a second child added in the grown-ups' area and the app started again, the picker shows both animals, a tap on the owl opens the home map, and the map book opens (the game stopped at that picker before, backlog t-128); the log shows no crash. Two things changed in Play Console: the login's account number in the address is now `/u/0/` (it was `/u/2/`; Google numbers accounts by sign-in order, so a sign-up page means the wrong number), and **Promote release** on the internal testing track fills the production release by itself.

**When the T3 browser tab is not on anyone's screen** it draws no frames, and Play Console's boxes and menus then open empty (the page waits for a frame before it fills them). What worked on 2026-12-26: load the console page inside an `iframe` made in a console tab (same site, so it is allowed), and before the page's own code runs give the frame's window a `requestAnimationFrame` that is a 16 ms timer. Boxes and menus then fill, and every click can be made from the outer page. Screenshots and snapshots of such a tab time out; read the page text instead.

## Changing the app id or name

`appId` (`app.ramblehollow`, confirmed by the founder on 2026-12-22) and `appName` ("Ramble Hollow") are in `capacitor.config.ts`. The Android project copies them into `android/app/build.gradle` (`applicationId`, `namespace`) and `android/app/src/main/res/values/strings.xml`. The app id is permanent once the first build is uploaded to Play, so confirm it before then. To change it, edit all three, move `MainActivity.java` (now `android/app/src/main/java/app/ramblehollow/`) to the new package folder, then rebuild.

## Icons and launch screen

`python3 scripts/build_brand_icons.py` makes the launcher icons (the old square and round ones, and the adaptive foreground: the brand guide with its two lanterns on navy `#1A2F4E`) and the launch screens from the brand art `docs/brand/icon-4.jpg`, for Android and iOS, together with the web icons. It is the only icon script. Versions up to 1.1.1 shipped on Android with the first guide (a green leaf on sky blue) as the icon, and both apps with that launch screen, because an older script (`make-native-icons.mjs`, now removed) drew them from `public/icons/icon.svg` (also removed). The founder saw it on his tablet on 2026-12-25; fixed in 1.1.2.
