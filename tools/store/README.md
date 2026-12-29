# Store tools (Apple)

Small Node scripts for the App Store side of a release. No dependencies; Node 22 or newer.

They talk to the App Store Connect API with a team API key. Set three environment variables first:

```sh
export ASC_KEY_PATH=/path/to/AuthKey_XXXXXXXXXX.p8   # the key file, kept outside the repo
export ASC_KEY_ID=XXXXXXXXXX
export ASC_ISSUER_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

The key is made in App Store Connect under Users and Access, Integrations, App Store Connect API. The App Manager role is enough for everything here. Apple lets the `.p8` file be downloaded once, so store it in the vault straight away.

## `asc.mjs`: one API call

```sh
node tools/store/asc.mjs GET "/v1/apps?filter[bundleId]=app.ramblehollow"
node tools/store/asc.mjs POST /v1/bundleIds body.json
```

Prints the HTTP status on stderr and the JSON body on stdout. It is how the bundle id and the App Store provisioning profile were made for 1.0.0 (docs/ios.md, path C).

## `asc-listing.mjs`: fill the listing

```sh
node tools/store/asc-listing.mjs tools/store/apple-listing.json status
node tools/store/asc-listing.mjs tools/store/apple-listing.json text
node tools/store/asc-listing.mjs tools/store/apple-listing.json screenshots
```

- `status` prints what Apple has now.
- `text` sets the name, subtitle, privacy policy URL, categories, version number, copyright, description, keywords, promotional text and the support and marketing URLs.
- `screenshots` replaces the 13-inch iPad screenshot set with the PNG files in `screenshotDir` (2752 x 2064, landscape), in file-name order.

`apple-listing.json` holds the words. They are the same words as docs/store-listing.md; change both together.

Limits to know:

- Apple's API cannot create the app record. Make it once in the App Store Connect website (New App), then these scripts can find it by bundle id.
- The App Privacy answers ("data not collected") and the Kids age band are set in the website.
- `text` and `screenshots` ran against the real app record on 2026-12-23 (version 1.0.1) and worked first time.

## What the first release also needed

`asc.mjs` did these once for 1.0.1; none of them is in `asc-listing.mjs` yet:

| Step | Call |
| --- | --- |
| Age rating answers (every content question "NONE", every yes/no question `false`; `kidsAgeBand` left for the owner) | `PATCH /v1/ageRatingDeclarations/<appInfo id>` |
| Price: free | `POST /v1/appPriceSchedules` with the USA price point whose `customerPrice` is `0.0` (`GET /v1/apps/<id>/appPricePoints?filter[territory]=USA`) |
| Availability: every territory, and new ones as Apple adds them | `POST /v2/appAvailabilities` with one `territoryAvailabilities` entry per id from `GET /v1/territories?limit=200` |
| Notes for the reviewer | `POST /v1/appStoreReviewDetails` for the version (contact name, phone and email are the owner's to add) |
| Attach the processed build to the version | `PATCH /v1/appStoreVersions/<version id>/relationships/build` once `GET /v1/builds?filter[app]=<id>` shows `processingState` `VALID` (a few minutes after `xcrun altool --upload-app`) |

## When Apple sends a version back

The API shows only the states. Apple's message, and the box to reply in, are on the website: the app's page, App Review, the submission. After replying (and after any change to the listing), open the version page and press **Update Review**, then **Resubmit to App Review** on the submission page. Until Update Review is pressed the Resubmit button is greyed and `PATCH /v1/reviewSubmissions/<id>` with `submitted: true` answers 409. What happened on 2026-12-24 is in docs/ios.md; the answers to Apple's Kids Category questions are in docs/store.md.

Still website only, and the account owner's to do: publishing the App Privacy answers (the Publish dialog is a legal statement), the Kids age band (permanent), the Content Rights question, the review contact, and Add for Review.
