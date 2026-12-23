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
- `text` and `screenshots` had not been run against a real app record when this was written (2026-12-23): Apple would not create the record until the account holder accepted an updated agreement. Expect to fix small things on the first run.
