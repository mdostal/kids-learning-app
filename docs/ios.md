# iOS build (iPad)

The iOS app is the same web build wrapped with Capacitor 8 (`ios/`, Swift Package Manager, no CocoaPods). It is iPad only, landscape only, full screen with no status bar.

An iOS build needs a Mac with Xcode, and signing needs an Apple Developer team. Pantheon never types or stores the founder's Apple ID or its password; he signs in himself. There are three paths below. Versions 1.0.0, 1.0.1 and 1.1.0 were built by path C, on the Mac build machine, on 2026-12-23. 1.0.1 (build 1) was the first build uploaded to App Store Connect; 1.1.0 (build 1) is the build sent to App Review.

## What is already set up (in git)

- Bundle id `app.ramblehollow`, display name "Ramble Hollow" (from `capacitor.config.ts`; the founder confirmed both on 2026-12-22. The bundle id cannot change after the first upload).
- `ios/App/App/Info.plist`: landscape left and right only, `UIRequiresFullScreen`, status bar hidden, `ITSAppUsesNonExemptEncryption` false (the app uses no encryption of its own, so no export-compliance question at upload).
- `ios/App/App.xcodeproj`: iPad only (`TARGETED_DEVICE_FAMILY = 2`), version 1.1.3 (`MARKETING_VERSION`), build 1 (`CURRENT_PROJECT_VERSION`; raise it for every upload), automatic signing with no team set.
- `ios/App/App/PrivacyInfo.xcprivacy`: the privacy manifest: no tracking, no tracking domains, no data collected. One required-reason API: UserDefaults with reason `CA92.1` (values only this app reads), which the `@capacitor/preferences` plugin's README asks the app to declare. The progress mirror below uses it.
- App icon (1024 px) and launch screen made from the brand art (`docs/brand/icon-4.jpg`) by `python3 scripts/build_brand_icons.py`. The icon has been the brand guide since 1.0; the launch screen still showed the first guide (the green leaf) until 1.1.2.
- Speech uses iOS's own voices through `@capacitor-community/text-to-speech`, with the `ambient` audio category, so the silent switch mutes it and other audio is not stopped.

## The iPad's backup keeps the progress

The same mirror as on Android (docs/android.md, `src/core/backupMirror.ts`): in the app each save of the progress is also written to UserDefaults through `@capacitor/preferences` (keys `CapacitorStorage.kla.progress`, `.kla.phonics`, `.kla.adaptive.v1`), and on a launch with no usable progress in the web view the copy is put back. The game adds no account and makes no network call for it; the iPad's own backup (iCloud or a computer), if the family has it on, does the carrying.

- Nothing to configure. UserDefaults is a file in the app's `Library/Preferences`, and Apple's File System Programming Guide says the contents of `Library` other than `Caches` are in iCloud and computer backups.
- **Verified:** only that the plugin is in the Swift package list (`ios/App/CapApp-SPM/Package.swift`, written by `npx cap sync ios`) and that the rules pass their unit tests with a fake store.
- **Not verified:** the app has not been built with the plugin on a Mac, and no backup and restore has been run on an iPad. On an iPad the web view's own storage (`Library/WebKit`) is probably in the backup too, in which case the mirror is only a second line; that has not been checked either.
- To check on an iPad: play to a star, press Home, back up (Settings, the Apple ID, iCloud, iCloud Backup, Back Up Now, or Finder on a Mac), delete the app, restore the iPad from that backup or set up another iPad from it, open the app.

"Keep the progress" in the grown-ups' area (`src/parent/copyFile.ts`): "Bring back a copy" opens the Files picker. "Save a copy" is shown only when the web view says it can share a file (`navigator.canShare`), and then opens the share sheet (Save to Files, AirDrop). Whether the app's web view says so has **not** been checked on an iPad; if it does not, the button is not shown and the page says why.

## Before either path: refresh the web files

On dragon (or anywhere with Node 22):

```sh
npm ci
npm run build
npx cap sync ios      # copies dist/ into ios/App/App/public and updates the plugin list
```

`ios/App/App/public` is ignored by git, so the Mac needs this step too (path A) or CI runs it (path B).

The copy holds the voice twice: the single clips the app plays, and the pack folders only the website's service worker reads (about 26.6 MB). `scripts/ios-release.sh` takes the pack folders out before it archives (`node scripts/store-web.mjs ios/App/App/public`). A build made another way (Xcode by hand, or the CI steps of path B) should run that line after `npx cap sync ios`.

## Path A: the founder's Mac, signed in Xcode

For the founder only. About 30 minutes the first time.

1. Install Xcode (Mac App Store) and Node 22. Clone the repo, then run the three commands above.
2. `npx cap open ios` (or open `ios/App/App.xcodeproj` in Xcode).
3. Select the **App** target, then **Signing & Capabilities**. Keep "Automatically manage signing" on and pick his team. Xcode asks him to sign in with his Apple ID under Settings, Accounts if needed. He types it himself.
4. Choose **Any iOS Device (arm64)** as the destination, then **Product, Archive**.
5. In the Organizer: **Distribute App, App Store Connect, Upload**. The build appears in App Store Connect, under TestFlight, after processing (about 15 minutes).
6. Test it on an iPad through TestFlight, then submit for review (docs/store.md).

To try it on his own iPad before that: plug the iPad in, pick it as the destination, and press Run.

## Path B: CI with an App Store Connect API key (no Mac at hand)

The founder creates a key once. After that, builds upload without anyone signing in, and his Apple ID password is never used.

1. He creates an **App Store Connect API key** with the App Manager role (App Store Connect, Users and Access, Integrations). He downloads the `.p8` file once and notes the Key ID and Issuer ID.
2. He stores the three values in the vault (Portunus) himself, for example with `portunus-prompt` so they never pass through an agent's chat. They never go in git.
3. A macOS CI runner (GitHub Actions `macos-latest`, which has Xcode) runs:

   ```sh
   npm ci && npm run build && npx cap sync ios
   node scripts/store-web.mjs ios/App/App/public
   xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
     -destination 'generic/platform=iOS' -archivePath build/App.xcarchive \
     -allowProvisioningUpdates \
     -authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" \
     -authenticationKeyIssuerID "$ASC_ISSUER_ID" \
     DEVELOPMENT_TEAM="$APPLE_TEAM_ID" archive
   xcodebuild -exportArchive -archivePath build/App.xcarchive \
     -exportOptionsPlist ios/ExportOptions.plist -exportPath build/ios \
     -allowProvisioningUpdates \
     -authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" \
     -authenticationKeyIssuerID "$ASC_ISSUER_ID"
   ```

   with an `ExportOptions.plist` of `method` `app-store-connect`, `destination` `upload` and his `teamID`. The API key lets Xcode create the signing certificate and profile and upload the build.
4. The build lands in TestFlight as in path A.

That workflow is not in the repo yet: it needs the key and a decision on where it runs (the repo is private, so macOS minutes count against the account). It is a follow-up once the founder has made the key.

## Path C: the Mac build machine, manual signing (used for every build so far)

The Mac build machine already holds the team's "Apple Distribution" certificate in its login keychain. With an App Store Connect API key (path B, steps 1 and 2) nothing else needs an Apple ID sign-in on the Mac.

Once per app, from any machine with the key (`tools/store/README.md` explains the three `ASC_` variables):

```sh
# 1. Register the bundle id
echo '{"data":{"type":"bundleIds","attributes":{"identifier":"app.ramblehollow","name":"Ramble Hollow","platform":"IOS"}}}' > bundle.json
node tools/store/asc.mjs POST /v1/bundleIds bundle.json            # note the returned id

# 2. Find the distribution certificate that is in the Mac's keychain (match the serial number)
node tools/store/asc.mjs GET "/v1/certificates?filter[certificateType]=DISTRIBUTION"

# 3. Make an App Store profile from the two ids, and save the file it returns
#    body: type profiles, name "Ramble Hollow App Store", profileType IOS_APP_STORE,
#    relationships bundleId and certificates
node tools/store/asc.mjs POST /v1/profiles profile.json
#    attributes.profileContent is the profile, base64. Decode it to <uuid>.mobileprovision in
#    ~/Library/Developer/Xcode/UserData/Provisioning Profiles/ on the Mac.
```

Then, on the Mac, for every build:

```sh
npm ci && npm run build && npx cap sync ios
IOS_TEAM_ID=<team id> zsh scripts/ios-release.sh      # writes build/ios/App.ipa
xcrun altool --upload-app -f build/ios/App.ipa -t ios --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
```

`altool` looks for the key file in `~/.appstoreconnect/private_keys/AuthKey_<key id>.p8`.

Things that went wrong on the way, so they do not have to be found twice:

- Over ssh the login keychain is locked and `codesign` fails with `errSecInternalComponent`. Unlock it in the same ssh session as the build (`security unlock-keychain`).
- Signing settings passed on the `xcodebuild` command line also apply to the Swift packages, which fail with a provisioning profile. `scripts/ios-release.sh` switches only the app target to manual signing in the project file, builds, and puts the file back.
- Apple's API cannot create the app record. It is made once in the App Store Connect website (New App). The upload fails until it exists.
- Apple refuses "New App" while an updated Apple Developer Program License Agreement is waiting. Only the account holder can accept it, at developer.apple.com/account.

## Keeping the iPad on Ramble Hollow

The Android app has a switch that pins the game to the screen (docs/android.md). An iPad has no such thing an app may ask for: Guided Access is started by the person holding it (three presses of the top or Home button), and an app can start it only on an iPad managed by an organisation. So on iPad the grown-ups' Lock tab shows the three steps for Guided Access, with its passcode, and no switch (`staySection` in `src/parent/parentArea.ts`). Nothing native was added to the iPad app for this.

## What is and is not verified

- Built, signed and uploaded on 2026-12-23 by path C (Xcode 26.6, iOS 26.5 SDK): version 1.0.1, build 1, and later the same day version 1.1.0, build 1 (from main `f6b893d6`). For both, `altool --validate-app` and `--upload-app` gave no errors and one warning (ITMS-90725: from April 2027 uploads need the iOS 27 SDK, so Xcode 27 on the build Mac by then; Apple also sends this as an email after each upload, and it is not a failed build). Apple processed both builds as valid. 1.1.0 (build 1) is attached to the App Store version and is the build in review.
- The app record exists (made in the App Store Connect website by the founder's signed-in session). The listing text, screenshots, age-rating answers, free price, countries and reviewer notes were set through the API (`tools/store/README.md`).
- 1.0.1 was the first build with `@capacitor/preferences` (see "The iPad's backup keeps the progress"). It builds and passes Apple's checks; the backup itself has not been tried on an iPad.
- The app has not run on a real iPad yet. In the simulator, which starts in portrait, the game drew upright in a band with black bars above and below. On an iPad held in landscape it should fill the screen; look at this in the first TestFlight build.
- Paths A and B have not been tried.

## Store submission

Version 1.1.0 was sent to App Review on 2026-12-23 (about 9:20 PM Central) and is "Waiting for Review". It is set to be released by itself when Apple approves it. The founder asked for the remaining answers to be filled in and the version submitted; these were given in his name:

- **App Privacy:** "Data Not Collected", published.
- **Kids age band:** 5 and under. Apple does not allow this to change after approval.
- **Content rights:** the app does not use third-party content (the art, voices and music are made for the game).
- **Review contact:** the founder, the same contact as the team's other app.
- **Countries:** 174. China mainland is left off: selling there needs a security assessment and an AI-generated-content filing.

How it was sent, with the same API key as the build (`tools/store/README.md`): `POST /v1/reviewSubmissions` (platform IOS, the app), `POST /v1/reviewSubmissionItems` (the submission and the App Store version; anything Apple still lacks comes back as an error here), then `PATCH` the submission with `submitted: true`. Publishing the App Privacy answer has no API; it is a button on the App Privacy page of the website.

For a later version: the kids-category checklist is in docs/store.md.
