# Store listing: kids category checklist

The first release goes out under the Firefly Events developer accounts and moves to Dostal Technology later (founder, 2026-12-22). This page is what to fill in and what the app already does to qualify. Builds: docs/android.md and docs/ios.md.

The app is **free** with no money anywhere: no purchases, subscriptions, ads, upsells or sign-up (README, "Free, no money"). List it as free in each store's kids/family section.

## What the app does (the facts every form asks about)

| Question | Answer | Where it is enforced |
| --- | --- | --- |
| Price | Free | No billing library or StoreKit in the app |
| In-app purchases, subscriptions | None | Same |
| Ads, ad SDKs | None | No ad or analytics dependency in `package.json`; no network calls |
| Account or sign-up | None | Children are badges on the device, no login |
| Data collected or shared | **None**. Progress, settings, children's badges and optional first names, and saved pictures stay on the tablet (localStorage and IndexedDB; in the apps the progress is also mirrored to the app's own settings store on the tablet) | `tests/unit/privacy.test.ts` fails if `src/` adds `fetch`, XHR, WebSocket, beacons, outside URLs or links |
| Backup | The tablet's own backup (the family's Google or iCloud backup, if they have it on) carries the progress mirror. The app has no account, no sync and no server | `android/app/src/main/res/xml/data_extraction_rules.xml`, `backup_rules.xml`; `src/core/backupMirror.ts`; docs/android.md, docs/ios.md |
| A file the grown-up keeps | In the grown-ups' area a grown-up can save a copy of the progress as a file and bring one back. The file goes through the device's own download, share sheet and file picker; the app sends it nowhere | `src/core/progressCopy.ts`, `src/parent/copyFile.ts`, `tests/e2e/keep-progress.spec.ts` |
| Tracking (Apple ATT) | No tracking, no tracking domains | `ios/App/App/PrivacyInfo.xcprivacy` |
| Location, camera, microphone, contacts | Not used. No permission is requested | Android manifest has only `INTERNET` (template, see docs/decisions.md); iOS asks for nothing |
| Outside links in kid screens | None. There are no outside links in the app at all | Same test |
| Chat, user content shared | None. Drawings stay on the device | |
| Parent area | Behind a grown-up gate: hold 3 seconds, then a sum. Settings, reset, the Progress page, "Keep the progress" and the privacy policy are there | `src/core/gate.ts`, `tests/e2e/progress.spec.ts` |
| Speech | Recorded clips shipped inside the app, with the device's own text-to-speech as the fallback, all offline. Nothing is recorded; the app never uses the microphone | `src/core/lines.ts`, `src/native.ts` |
| Works offline | Yes, fully | |

## Privacy policy

Both stores need a privacy policy URL, and Play needs it for every app in the Families program.

- The text is `src/parent/privacy.ts`. It is shown in the parent area (Privacy policy, behind the gate) and published as `public/privacy.html`. A unit test keeps the two the same: after changing the text, run `UPDATE_PRIVACY=1 npx vitest run tests/unit/privacy.test.ts` and commit both.
- It is public at `https://ramblehollow.app/privacy.html` (checked 2026-12-22). The page is a single self-contained file.
- It has no contact email. It points to the developer contact on the store page, which both stores require anyway. To add an email, edit the last section in `src/parent/privacy.ts`.

## Google Play: Families

In Play Console, open **Policy and programs, App content**:

- [ ] **Privacy policy:** the hosted URL above.
- [ ] **Ads:** "No, my app does not contain ads".
- [ ] **App access:** all functionality is available without special access (no login).
- [ ] **Content rating:** IARC questionnaire, category for a game or reference app for children. No violence, fear, gambling, user interaction, sharing of location, or purchases. Expect "Everyone" / PEGI 3.
- [ ] **Target audience and content:** age groups "5 and under", "6-8" and "9-12" (founder, 2026-12-22: "from zero to like twelve"; the games are made for about 3 to 7). With only children's age groups selected, the app is in the **Families** program and must follow the Families policy: no ads (or only certified ad SDKs), no collection of device identifiers from children, and a privacy policy. The app meets all of it.
- [ ] **Data safety:** "Does your app collect or share any of the required user data types?" **No**. Data is stored only on the device and never sent off it by the app, which Play does not count as collection. Encryption in transit: not applicable (nothing is sent). Deletion: the grown-ups' area resets a child or removes it; uninstalling deletes everything on the tablet.
  - **The device backup does not change this answer** (added 2026-12-23). Play's help says data is "collected" when the developer uses the app to retrieve it off the device ([Data safety help](https://support.google.com/googleplay/android-developer/answer/10787469)). Auto Backup is the user's own device backup into the user's own Google account: the developer never receives it and has no server for it, and on Android 9 and newer it is encrypted with the device's screen lock so that Google cannot read it either ([Auto Backup](https://developer.android.com/identity/data/autobackup)). The help page does not name Auto Backup, so this is our reading of its definition, not a sentence in it. The privacy policy says the backup exists and whose it is.
  - **The copy file does not change it either.** The grown-up saves it and puts it where they like; the app never transmits it.
  - If the form asks about data deletion requests: there is nothing held by the developer to delete. A family removes the backup copy in their Google account's backup settings. Uninstalling the app does not remove it from the backup at once.
- [ ] **Government apps, financial features, health:** no.
- [ ] **News app:** no.

**Store listing** (Grow, Store presence):

- [ ] App name (30 characters max), short description (80), full description (4000). Say it is free with no ads or purchases, works offline and collects nothing.
- [ ] App icon 512 x 512 PNG: `public/icons/icon-512.png` (made by `python3 scripts/build_brand_icons.py` from the brand art).
- [ ] Feature graphic 1024 x 500.
- [ ] Tablet screenshots (7-inch and 10-inch sections): landscape captures from `npm run screenshots` (1180x820). Play takes 16:9 or 9:16 up to 2:1 at 320 to 3840 px a side, so crop or pad them to 16:9 (for example 1920 x 1080) before uploading. Phone screenshots are required too: the app is built for tablets, so use the same landscape images.
- [ ] Category: Education (or Games, Educational). Tags: kids, learning.
- [ ] Contact email (required, shown publicly) and optional website.
- [ ] **Teacher Approved** is optional and decided by Google's reviewers after launch. Nothing to apply for; check the status under Policy and programs, Teacher approved (docs/reach/teacher-approved.md).

**Release:**

- [ ] Upload key made and in the vault (docs/android.md). App signing by Google Play: on (the default).
- [ ] New personal accounts: closed test with at least 12 testers for 14 days in a row before production access (docs/android.md).
- [ ] Countries: all, or start with one. Price: free. Once an app is free on Play it can never be made paid, which matches the plan.

## Apple App Store: Kids Category

App Store Connect, the app's page. All of this was done for version 1.1.0 on 2026-12-23, when it went to App Review (docs/ios.md, "Store submission"); the list stays as the check for later versions.

- [ ] **Category:** primary Education (or Games). Turn on **Made for Kids** and pick one age range. Apple allows only one of 5 and under, 6-8 and 9-11, and it cannot be changed after approval; the proposal is **5 and under**, the band most of the games are made for (the founder asked for 0 to 12, which Apple has no band for). An app in the Kids Category must follow App Review Guideline 1.3 and 5.1.4: no third-party analytics or ads, no outside links, purchases or other distractions unless behind a parental gate, and no sending data off the device about children. The app has no outside links or purchases, and its settings are behind the grown-up gate anyway.
- [ ] **Age rating:** answer "None" to every content question and "No" to web access, user-generated content, messaging, gambling and contests. Made for Kids sets the rating to match the age range.
- [ ] **App Privacy:** "Do you or your third-party partners collect data from this app?" **No**. The listing then shows "Data Not Collected". This matches `PrivacyInfo.xcprivacy`. The iPad's own backup carrying the app's files is not collection by the developer, and the copy file a grown-up saves is theirs. The privacy manifest does declare one required-reason API since 2026-12-23: UserDefaults, reason `CA92.1` (docs/ios.md). That is a declaration of an API the app uses on the device, not of data collected, and it does not change the App Privacy answer.
- [ ] **Privacy policy URL:** the hosted URL above.
- [ ] **Pricing and availability:** Free (price tier 0), all countries.
- [ ] **Export compliance:** answered by `ITSAppUsesNonExemptEncryption = false` in `Info.plist`, so App Store Connect does not ask.
- [ ] **Screenshots:** iPad only, so at least one 13-inch iPad screenshot is required (accepted sizes are listed on Apple's [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) page; landscape 2752 x 2064 fits the 13-inch iPad). No iPhone screenshots, because the app does not run on iPhone. Capture with Playwright at the iPad size, or on a 13-inch iPad simulator on the Mac. No price words in the pictures: guideline 2.3.7 says screenshots should not include prices, and "Free" counts (the first set said it and was changed on 2026-12-24).
- [ ] Name (30 characters), subtitle (30), description, keywords, support URL (required), marketing URL (optional). Guideline 1.5 asks that the support page has an easy way to reach the developer: `https://ramblehollow.com` has a "Help and contact" part for this (`website/index.html`, `#support`; a unit test keeps it).
- [ ] **Review notes:** "No login. The grown-ups' area (padlock, top right) opens by holding the button for 3 seconds and answering the sum shown." Add the four Kids Category answers below as well (the text is in `tools/store/apple-listing.json`, `reviewNotes`).
- [ ] Build: from TestFlight (docs/ios.md).

### Apple's Kids Category questions (guideline 1.3)

Apple sends these four questions to an app in the Kids Category as an automated message, and the version shows as "Rejected" until they are answered (it happened to 1.1.0 on 2026-12-24; docs/ios.md has the steps). The answers below are what was sent. They stay true only while "Keeping it true" at the end of this page holds.

| Apple asks | Answer |
| --- | --- |
| Does the app include third-party analytics? | No. No analytics SDK and no analytics code of any kind. No usage data, events, crash reports or identifiers are collected or sent. |
| Does the app include third-party advertising? | No. No advertising, no ad SDK, no ad network. Free, with no purchases or subscriptions. |
| Will the data be shared with any third parties? | No. Nothing is collected, so nothing is shared and nothing is stored on a server. There is no server. The app makes no network requests; every file, the recorded voice lines included, is inside the app. |
| Is the app collecting any user or device data for other purposes? | No. No accounts, no sign-up, no permissions, no advertising identifier or other device identifier. |

Also said, because a complete answer needs it:

- What stays on the device: each child's stars, levels and settings, an animal badge, an optional first name a grown-up may type, and the pictures a child makes. They are in the web view's local storage and IndexedDB, with a copy of the progress in UserDefaults for the family's own device backup (privacy manifest reason `CA92.1`).
- Behind the parental gate a parent can save a copy of the progress as a file with the system share sheet and bring one back with the file picker. The app sends the file nowhere.
- Third-party code: Capacitor, `@capacitor/preferences`, `@capacitor-community/text-to-speech` (the device's own speech), Phaser and Zod. None collects or transmits data in this app.
- No links out, no purchases, no chat; the gate is a 3-second hold and then a sum; the privacy manifest declares no tracking and no collected data; App Privacy says "Data Not Collected".

Not raised by Apple, but seen while going over the listing on 2026-12-24, for the next version:

- The subtitle and description say "ages 3 to 7" and the Kids age band is "5 and under".
- The in-app privacy text named Android and Google, and the credits named `@capacitor/android`. Guideline 2.3.10 says not to name other mobile platforms in the app. **Fixed in 1.1.1** (2026-12-24): each app shows its own wording (`privacyPolicyFor`, `creditsFor`). The build is on TestFlight and goes to review after 1.1.0 is approved (docs/ios.md, "Version 1.1.1 and TestFlight").
- An iPad held upright shows the game as a band with black bars. That is how iPadOS 26 shows every landscape-only app; nothing to change (docs/ios.md, "An iPad held upright").

## Before the first upload (decide once, cannot change later)

- [x] **App name.** "Ramble Hollow" (`appName` in `capacitor.config.ts`; the Android and iPad projects carry it too). Listing text: docs/store-listing.md.
- [x] **App id / bundle id.** `app.ramblehollow`, confirmed by the founder on 2026-12-22. It is permanent on both stores after the first upload.
- [ ] **Developer accounts.** Google Play: a one-time registration fee and identity verification. Apple Developer Program: a yearly fee. Both are the founder's. The app itself stays free.
- [ ] **Upload key** generated and stored (docs/android.md). On Apple, signing comes from the founder's team (docs/ios.md).
- [x] **Privacy policy hosted**: `https://ramblehollow.app/privacy.html`.
- [ ] **Developer contact email** for both store pages.
- [ ] **A short screen recording of each world** on the review page (README, release rule).

## Keeping it true

If a future change adds anything the forms above answer "no" to (a network call, an analytics or crash SDK, a link out, a permission, a purchase, an account, any sync that is not the device's own backup), the Data safety form, App Privacy answers, privacy manifest and privacy policy must change first, and the Families and Kids Category rules may forbid it outright. The guard test in `tests/unit/privacy.test.ts` is there to make that a deliberate decision.
