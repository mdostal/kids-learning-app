# F-Droid preparation (PANT-5058)

This is an **unvalidated draft**, not a submission or a released APK. Nothing
has been submitted to F-Droid or IzzyOnDroid. The owner approves publication
and sends the submission. Do not register a package scope or change the
existing Android id, `app.ramblehollow`.

## What is prepared

- The unused Google Services classpath and conditional plugin application
  are removed. AndroidX still uses Google's Maven repository; that repository
  is not the Google Services plugin.
- `bash scripts/android-build.sh unsigned` builds an unsigned release APK
  without reading signing credentials. It clears all four upload-key
  environment variables before invoking build tools. Existing `release` mode
  still requires the Play upload key.
- `fastlane/metadata/android/en-US/` contains listing text, the existing icon
  and three unchanged screenshots copied from
  `docs/story/shots/2026-12-30-tailor-stay-wide/`: `02-home.jpg`, `03-map.jpg`
  and `04-sticker-book.jpg`. These are existing browser captures, **not new
  Android release verification**. Confirm them against the final APK before
  publishing. No new images or audio were generated.
- `fdroid/app.ramblehollow.yml` is a disabled recipe draft. Its commit is an
  explicit placeholder until a tested release is tagged. It deliberately has
  no scanner exceptions and no automatic updates.

## Validation and release still required

Run on an authorized dragon runner, in a fresh checkout. Hive must not run
the full suite or heavy Android builds. The 2027-01-02 preparation run could
reach dragon over Tailscale, but SSH as `dostal` was denied by tailnet policy.
No full test, APK build or F-Droid scan result is claimed.

1. Install the locked npm dependencies with `npm ci`, then run
   `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
   Save the logs before opening the PR against `dev`.
2. Resolve the F-Droid Node/npm toolchain with the maintainers. This project
   requires Node >=22, JDK 21, platform `android-36`, build-tools `36.0.0`
   and Gradle 8.14.3. The recipe currently expects these to exist; it does not
   yet provision the F-Droid builder. `npm ci` installs native build tools
   (for example the bundler/image toolchain); inspect scanner findings and
   document each remedy. Do not hide all of `node_modules` with scanignore.
3. After review and the asset-policy response, choose the release version
   and monotonically increasing Android versionCode together with the owner.
   The draft uses the current 1.2.0 / 12, which is not a reserved new release.
   Add `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt` for the
   approved version. Update the recipe's version fields.
4. Tag the reviewed commit locally (for example `v<version>-fdroid`), and
   replace `REPLACE_WITH_VERIFIED_TAG_COMMIT` with the full result of
   `git rev-parse '<tag>^{commit}'` in the recipe used for validation. Never
   move an existing release tag. Do not push the tag or create a GitHub Release
   until the owner approves publication. This preparation creates no tag.
5. Build from that tag in a **new Linux container**, with no host home,
   credentials, `.npmrc`, Gradle cache, signing keys or `node_modules` mounted.
   Provision the agreed toolchain, clone the public repo, check out the exact
   tag, run `npm ci`, then `bash scripts/android-build.sh unsigned`.
   Expected output: `build/android/kids-learning-app-release-unsigned.apk`.
   Inspect its package/version with `aapt dump badging` and confirm with
   `apksigner verify` that it is unsigned. An unsigned APK cannot be installed
   directly; F-Droid signs its build. Use a separate throwaway-key copy for
   device testing, never the Play key.
6. In an fdroiddata checkout, copy the recipe to
   `metadata/app.ramblehollow.yml`, remove the per-build `disable` only for
   local validation, and run `fdroid lint app.ramblehollow`,
   `fdroid scanner app.ramblehollow:12` and
   `fdroid build --server app.ramblehollow:12` (replace 12 if changed).
   Save the fdroidserver version, scanner signatures, complete logs, commit,
   toolchain/image identifiers and APK SHA-256. Investigate every finding;
   a disabled build being skipped is not a successful scan. The scanner and
   clean-container build are both acceptance requirements.
7. Give the owner the validated recipe, logs, screenshot review and policy
   reply. Only the owner sends the F-Droid request. Do not submit to
   IzzyOnDroid. Keep this ticket blocked until required access is available;
   do not represent preparation as successful validation.

F-Droid's signing key will differ from Play's. An existing Play install cannot
normally be updated in place with that build. Test and document a safe progress
transfer before recommending a switch to families; never tell them to uninstall
without explaining loss of local data.

## Asset-policy inquiry — draft, not sent

Send to F-Droid's team or forum before submitting the app. The owner reviews
this text under the issue's “prepare everything, publish nothing” rule.

> Subject: Pre-submission question: Ramble Hollow generated artwork and speech
>
> We are preparing Ramble Hollow, an offline children's learning app, for
> F-Droid. The source is https://github.com/mdostal/kids-learning-app and the
> repository carries an MIT license. We are asking about eligibility before
> submitting a listing or build recipe.
>
> The app credits disclose images made with Gemini image models, synthetic
> Leda narration made with Google Chirp 3 HD, a Kore sample made with Gemini
> speech synthesis, maker-recorded speech, and music made with Lyria 3.
> These are bundled assets; the Android app does not call those generation
> services. Some unrecorded lines use the installed Android TTS engine.
>
> What provenance, license grants and generation-service terms do you need
> for these assets? Are generated images, synthetic voices and generated
> music acceptable under the current inclusion policy, and would any
> Anti-Feature declaration be required? We can supply an asset inventory
> and the applicable terms for owner review, and will not assume the
> repository's MIT label alone settles third-party asset rights.
>
> We would also appreciate guidance for the Node >=22/npm build toolchain
> in a Capacitor app so that the recipe can pass the source and APK scanners
> without broad binary exceptions. This is an eligibility inquiry, not an
> application submission.

No policy answer is on record for this task. The owner still needs to verify
asset rights and supply the relevant generation terms/provenance.

References checked 2027-01-02:

- [Inclusion policy](https://f-droid.org/en/docs/Inclusion_Policy/)
- [Build metadata](https://f-droid.org/en/docs/Build_Metadata_Reference/)
- [Fastlane text and screenshots](https://f-droid.org/en/docs/All_About_Descriptions_Graphics_and_Screenshots/)
- [F-Droid contact channels](https://f-droid.org/en/about/) (team@f-droid.org;
  the forum is preferred for support questions)
