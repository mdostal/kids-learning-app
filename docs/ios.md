# iOS build (iPad)

The iOS app is the same web build wrapped with Capacitor 8 (`ios/`, Swift Package Manager, no CocoaPods). It is iPad only, full screen with no status bar, and always wide ("The game stays wide" below).

An iOS build needs a Mac with Xcode, and signing needs an Apple Developer team. Pantheon never types or stores the founder's Apple ID or its password; he signs in himself. There are three paths below. Versions 1.0.0, 1.0.1 and 1.1.0 were built by path C, on the Mac build machine, on 2026-12-23. 1.0.1 (build 1) was the first build uploaded to App Store Connect; 1.1.0 (build 1) is the build sent to App Review.

## What is already set up (in git)

- Bundle id `app.ramblehollow`, display name "Ramble Hollow" (from `capacitor.config.ts`; the founder confirmed both on 2026-12-22. The bundle id cannot change after the first upload).
- `ios/App/App/Info.plist`: every orientation on the iPad ("The game stays wide" below), `UIRequiresFullScreen`, status bar hidden, `ITSAppUsesNonExemptEncryption` false (the app uses no encryption of its own, so no export-compliance question at upload).
- `ios/App/App.xcodeproj`: iPad only (`TARGETED_DEVICE_FAMILY = 2`), version 1.2.0 (`MARKETING_VERSION`), build 1 (`CURRENT_PROJECT_VERSION`; raise it for every upload), automatic signing with no team set.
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
- The app has not run on a real iPad yet. Version 1.1.0 was built for the simulator on the Mac build machine on 2026-12-24 and run on an iOS 26.5 iPad: it starts and draws the village. The simulator stands upright, and the game drew as a band with black bars above and below. That is how iPadOS 26 shows a landscape-only app: Apple's page for `UIRequiresFullScreen` says that from iPadOS 26 the system keeps the app's landscape scene but "doesn't visually rotate your scene". So on an iPad held upright a family sees the band; held in landscape the game fills the screen. Apple calls the key deprecated and says a later release will ignore it (technote TN3192), so the app needs its own answer for an upright iPad before then.
- Paths A and B have not been tried.

## Store submission

Version 1.1.0 was sent to App Review on 2026-12-23 (about 9:20 PM Central). Apple sent it back the next morning with questions, they were answered, and it has been "Waiting for Review" again since 2026-12-24, 11:16 AM Central (see "Apple's questions on 2026-12-24" below). It is set to be released by itself when Apple approves it. The founder asked for the remaining answers to be filled in and the version submitted; these were given in his name:

- **App Privacy:** "Data Not Collected", published.
- **Kids age band:** 5 and under. Apple does not allow this to change after approval.
- **Content rights:** the app does not use third-party content (the art, voices and music are made for the game).
- **Review contact:** the founder, the same contact as the team's other app.
- **Countries:** 174. China mainland is left off: selling there needs a security assessment and an AI-generated-content filing.

How it was sent, with the same API key as the build (`tools/store/README.md`): `POST /v1/reviewSubmissions` (platform IOS, the app), `POST /v1/reviewSubmissionItems` (the submission and the App Store version; anything Apple still lacks comes back as an error here), then `PATCH` the submission with `submitted: true`. Publishing the App Privacy answer has no API; it is a button on the App Privacy page of the website.

## Apple's questions on 2026-12-24

At 5:44 AM Central on 2026-12-24 Apple set the version to "Rejected" and the submission to "Unresolved Issues". The reason was not a fault in the app. It was an automated message that every Kids Category app can get: "we need additional information about how it complies with App Review Guideline 1.3", with four questions (third-party analytics, third-party advertising, data shared with third parties, any other user or device data collected).

What was done, in the founder's name and at his request:

- **Reply** in the message thread on the App Review page, 11:10 AM: "no" to all four, with what the app keeps on the device and the list of third-party code. The questions and the answers are kept in docs/store.md ("Apple's Kids Category questions"), so the next version can put them in the review notes and not wait for the message.
- **Screenshot 8** replaced. Its headline said "Free. No ads. No accounts.", and guideline 2.3.7 says screenshots should not include prices. It now says "No ads. No accounts. No tracking."
- **Resubmitted** at 11:16 AM. The build is the same one, 1.1.0 (1).

How the website and the API behave here, so it does not have to be found twice:

- The API shows only the states (`UNRESOLVED_ISSUES`, `REJECTED`). Apple's message and the reply box are on the website only: the app's page, App Review, the submission.
- "Resubmit to App Review" stays greyed after a reply, and `PATCH /v1/reviewSubmissions/<id>` with `submitted: true` answers 409 "Version is not ready to be submitted yet". Open the version page and press **Update Review** first. That sets the item to "Ready for Review" and the Resubmit button works.
- Screenshots can be replaced through the API while the version is "Rejected" (`tools/store/asc-listing.mjs … screenshots`).

For a later version: the kids-category checklist is in docs/store.md.

## Version 1.1.1 and TestFlight (2026-12-24, evening)

1.1.0 stayed in Apple's review untouched. Next to it:

- **TestFlight.** An internal tester group "Ramble Hollow family" exists for the app (made through the API: `POST /v1/betaGroups` with `isInternalGroup` and `hasAccessToAllBuilds`, then `POST /v1/betaTesters`). The founder's two logins on the team are in it, so every processed build shows in the TestFlight app on his iPad with no beta review. Other people on the team are not in it; the team's other tester lists belong to Shindig.
- **Build 1.1.1 (1)** was built by path C from main `669056e2` and uploaded. It is on TestFlight. It is not attached to an App Store version: a new version can only be made once 1.1.0 is "Ready for Sale". The next upload of 1.1.1 would need build number 2.
- What 1.1.1 changes for the iPad: the privacy text and credits in the grown-ups area no longer name Android or Google backup (guideline 2.3.10), and "On this tablet" says the game is kept by the app, not by the browser. The wording comes from `privacyPolicyFor` and `creditsFor` and follows `Capacitor.getPlatform()`.

When Apple approves 1.1.0:

1. Make version 1.1.1 on the app's page (or `POST /v1/appStoreVersions`), with "What's New" text.
2. Attach build 1.1.1 (1).
3. Put the four Kids Category answers in the review notes (`tools/store/apple-listing.json` has them), so the automated question does not come again.
4. Add for review and submit (the API calls are listed above under "Store submission").

If Apple sends 1.1.0 back for the wording instead, take 1.1.0 out of review, raise its build number, or submit 1.1.1 in its place: the 1.1.1 build already has the fix.

Checked on 2026-12-24: the signed build is `app.ramblehollow` 1.1.1 (1), passed `altool --validate-app`, and its web files hold the iPad wording. The same sources were run as the Android app in an emulator, where the grown-ups area showed the Android wording. The iPad wording itself was not looked at on a device or in the simulator (nothing there can press through the gate); it is covered by the unit tests in `tests/unit/installHelp.test.ts` and `privacy.test.ts`.

## Version 1.1.2 on TestFlight (2026-12-26)

- **Build 1.1.2 (1)** was built by path C from main `e5bc1f93` and uploaded (`altool --validate-app` and `--upload-app`: no errors, the one known warning ITMS-90725). Apple processed it as valid and it is in the "Ramble Hollow family" group, so it shows in TestFlight on the founder's iPad. The next upload of 1.1.2 would need build number 2.
- 1.1.0 (1) is still waiting for Apple's review and was not touched. When Apple approves it, the version to make and submit is **1.1.2** with build 1.1.2 (1), following the four steps above; 1.1.1 is then skipped.
- What 1.1.2 changes for the iPad is the same as on the web: pictures and buttons no longer grow under fast taps, listening comes first and the answer shows on the third wrong try, slide games say every sound and then the word, and the launch screen shows the brand guide.
- Not looked at on an iPad or in the simulator. The same sources were run as the signed Android app in an emulator (opens, the fly-in plays, lands on the village).

## Version 1.1.3 on TestFlight (2026-12-26)

- **Build 1.1.3 (1)** was built by path C from main `c18969f6` and uploaded (`altool --validate-app` and `--upload-app`: no errors, the one known warning ITMS-90725). Apple processed it as valid and it is in the "Ramble Hollow family" group. The next upload of 1.1.3 would need build number 2.
- It is the first iPad build without the voice pack folders: `scripts/ios-release.sh` runs `scripts/store-web.mjs`, which took four pack folders (26.63 MB) out of the app's web files. The signed `.ipa` is 100.2 MB (1.0.0 was 125.2 MB). Looked inside it: version 1.1.3, build 1, build id `c18969f6dc79`, single clips for all three voices (founder 56, kore 22, leda 2582) and no `*.packs` folder.
- 1.1.0 (1) is still waiting for Apple's review and was not touched. When Apple approves it, the version to make and submit is now **1.1.3** with build 1.1.3 (1), following the four steps above; 1.1.1 and 1.1.2 are then skipped.
- What 1.1.3 changes for the iPad besides the size: in a room, a game's name card stays open when a finger rests on the game's sign for a moment (1.1.2 opened it and closed it again when the finger lifted).
- Not looked at on an iPad or in the simulator. The same sources were run as the signed Android app in an emulator (opens on the home map; the name card stays open after a 200 ms press).

## Version 1.1.4 on TestFlight (2026-12-26, evening)

- **Build 1.1.4 (1)** was built by path C from main `b2a6fc57` and uploaded (`altool --validate-app` and `--upload-app`: no errors, the one known warning ITMS-90725). Apple processed it as valid and it is in the "Ramble Hollow family" group. The next upload of 1.1.4 would need build number 2.
- The signed `.ipa` is 100.2 MB. Looked inside it: bundle id `app.ramblehollow`, version 1.1.4, build 1.
- 1.1.0 (1) is still waiting for Apple's review and was not touched. When Apple approves it, the version to make and submit is now **1.1.4** with build 1.1.4 (1), following the four steps above; 1.1.1, 1.1.2 and 1.1.3 are then skipped.
- What 1.1.4 changes for the iPad: a grown-up can lock the sound on or off; the train table and the other studios are in the grown-ups' Jump list and on the map's place card; first aid for the train table. The lock that keeps the tablet on the game is for Android; on an iPad the Lock tab explains the iPad's own Guided Access, which does the same job.
- Not looked at on an iPad or in the simulator. The same sources were run as the signed Android app in an emulator (opens on the home map).

## Version 1.1.6 on TestFlight (2026-12-28)

- **Build 1.1.6 (1)** was built by path C from main `a31bd1cd` and uploaded at 11:50 PM Central; Apple processed it as valid and it is in the "Ramble Hollow family" group.
- When Apple approves 1.1.0, the version to make and submit is **1.1.6** with build 1.1.6 (1), not 1.1.5: every version before 1.1.6 stops at "Who is playing?" when the tablet has two or more children (backlog t-128). This replaces the instruction in the next section.
- Not looked at on an iPad; the same sources were run as the signed Android app in an emulator, with two children.

## Version 1.1.5 on TestFlight (2026-12-27)

- **Build 1.1.5 (1)** was built by path C from main `c6efd748` and uploaded (`altool --validate-app` and `--upload-app`: no errors, the one known warning about the SDK). Apple processed it as valid and it is in the "Ramble Hollow family" group. The next upload of 1.1.5 would need build number 2.
- The warning now has a date: from April 2027 Apple takes only builds made with the iOS 27 SDK (Xcode 27).
- 1.1.0 (1) is still waiting for Apple's review and was not touched. When Apple approves it, the version to make and submit is now **1.1.5** with build 1.1.5 (1), following the four steps above; 1.1.1 to 1.1.4 are then skipped.
- What 1.1.5 changes: the game no longer stops answering touches after the greenhouse. Not looked at on an iPad or in the simulator; the same sources were run as the signed Android app in an emulator.

### The game stays wide

Until 1.1.6 the app allowed landscape only, and iPadOS 26 showed it as a band with black bars when the iPad was held upright. From t-125 (2026-12-28):

- **All four orientations are allowed on the iPad** (`Info.plist`), so the app fills the glass however it is held, and the page turns its own content to stay wide (docs/dev.md "The game stays wide").
- **On iPadOS 26 and later the app asks the system not to turn the screen while it is wide** (`WideViewController` in `SceneDelegate.swift`, `prefersInterfaceOrientationLocked`; [Apple TN3192](https://developer.apple.com/documentation/technotes/tn3192-migrating-your-app-from-the-deprecated-uirequiresfullscreen-key)). Apple calls it a preference the system may refuse, and grants it only while the app fills the screen. If refused, the system plays its turning movement and the page turns. The app lets go of the lock when the iPad is held the other wide way up, so the picture is never left on its head.
- `UIRequiresFullScreen` is still there. Apple has deprecated it: with the iOS 27 SDK the app can be given a window of another size, which the page handles.

**Not checked:** the Swift was written on Linux and has not been compiled, and none of this has run on an iPad or in the simulator. Compile it and turn a simulator before the next upload.

