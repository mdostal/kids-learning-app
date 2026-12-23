# Android build

The Android app is the PWA build (`dist/`) wrapped with Capacitor 8 (`android/`). Build it on dragon through Pantheon, never on the founder's Mac.

## Build on dragon

```sh
npm ci
bash scripts/android-build.sh          # debug APK: build/android/kids-learning-app-debug.apk
bash scripts/android-build.sh release  # signed release AAB + APK (needs the upload key, below)
```

The script:

1. Uses `JAVA_HOME` if it is JDK 21 or newer. Otherwise it downloads a pinned Temurin JDK 21, checks its sha256, and keeps it under `$GRADLE_USER_HOME/jdks` (default `~/.gradle/jdks`). Capacitor 8 needs JDK 21, and the runner only has JDK 17.
2. Runs `npm run build` and `npx cap sync android` (copies `dist/` into the app).
3. Runs Gradle (`assembleDebug`, or `bundleRelease` + `assembleRelease`) and copies the output to `build/android/`.

It needs `ANDROID_HOME` or `ANDROID_SDK_ROOT` pointing to an SDK with platform `android-36` and build-tools `36.0.0` (on the runner: `/opt/android-toolchain`). Build-tools are pinned to the installed 36.0.0 for every module (`buildToolsVersion` in `android/variables.gradle`, applied in `android/build.gradle`). Without the pin, AGP tries to install its default build-tools into the read-only SDK and fails.

Versions: `versionName` / `versionCode` in `android/app/build.gradle` (1.0.1 / 3; 1.0.0 / 2 is the build sent to Play on 2026-12-23). Raise `versionCode` for every upload to Play.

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

## Changing the app id or name

`appId` (`app.ramblehollow`, confirmed by the founder on 2026-12-22) and `appName` ("Ramble Hollow") are in `capacitor.config.ts`. The Android project copies them into `android/app/build.gradle` (`applicationId`, `namespace`) and `android/app/src/main/res/values/strings.xml`. The app id is permanent once the first build is uploaded to Play, so confirm it before then. To change it, edit all three, move `MainActivity.java` (now `android/app/src/main/java/app/ramblehollow/`) to the new package folder, then rebuild.

## Icons and launch screen

`node scripts/make-native-icons.mjs` re-renders the launcher icons (legacy, round, and the adaptive foreground of Nubbin on sky blue `#BFE8FF`) and the launch screens from `public/icons/icon.svg`, for Android and iOS.
