# iOS build (iPad)

The iOS app is the same web build wrapped with Capacitor 8 (`ios/`, Swift Package Manager, no CocoaPods). It is iPad only, landscape only, full screen with no status bar.

An iOS build needs a Mac with Xcode, and signing needs the founder's Apple Developer account. Pantheon never builds on the founder's Mac and never types, stores or asks for his Apple ID, password or two-factor codes. So signing and upload are the founder's steps, by one of the two paths below. Pantheon prepares everything up to that point on dragon.

## What is already set up (in git)

- Bundle id `app.ramblehollow`, display name "Ramble Hollow" (from `capacitor.config.ts`; the founder confirmed both on 2026-12-22. The bundle id cannot change after the first upload).
- `ios/App/App/Info.plist`: landscape left and right only, `UIRequiresFullScreen`, status bar hidden, `ITSAppUsesNonExemptEncryption` false (the app uses no encryption of its own, so no export-compliance question at upload).
- `ios/App/App.xcodeproj`: iPad only (`TARGETED_DEVICE_FAMILY = 2`), version 1.0.1 (`MARKETING_VERSION`), build 1 (`CURRENT_PROJECT_VERSION`; raise it for every upload), automatic signing with no team set.
- `ios/App/App/PrivacyInfo.xcprivacy`: the privacy manifest: no tracking, no tracking domains, no data collected, no required-reason APIs.
- App icon (1024 px) and launch screen rendered from `public/icons/icon.svg` by `scripts/make-native-icons.mjs`.
- Speech uses iOS's own voices through `@capacitor-community/text-to-speech`, with the `ambient` audio category, so the silent switch mutes it and other audio is not stopped.

## Before either path: refresh the web files

On dragon (or anywhere with Node 22):

```sh
npm ci
npm run build
npx cap sync ios      # copies dist/ into ios/App/App/public and updates the plugin list
```

`ios/App/App/public` is ignored by git, so the Mac needs this step too (path A) or CI runs it (path B).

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

## What is not verified yet

- No iOS build has run: dragon has no Mac or Xcode. The project is the stock Capacitor 8 template with the changes listed above, so the first real build (path A or B) is its first check.
- The app has not run on an iPad yet. Same for Android: dragon has no emulator.

## Store submission

The founder's step, in App Store Connect. The kids-category checklist is in docs/store.md.
