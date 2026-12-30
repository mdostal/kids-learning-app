# GitHub topics and awesome lists

## Topics (applied 2026-12-26)

`mdostal/kids-learning-app`: dropped `threejs` (no file imports `three` any more; the package is still in
`package.json`), added `privacy-first`, `no-tracking`, `coppa`, `kids`, `children`, `early-childhood-education`,
`homeschool`, `edtech`, `offline`, `android`, `ipad`. The repo description now says 118 games and no longer names
Three.js.

`mdostal/ramble-hollow-phonics-sounds`: added `phonics-sounds`, `literacy`, `early-childhood-education`,
`teaching-resources`, `homeschool`, `open-educational-resources`, `kids`, `speech-sounds`.

## Awesome lists

A PR to someone else's list reaches its maintainer, so **the founder opens each one** (or says go for that one). Each
list's rules were read on 2026-12-26.

| List | Stars | Rule that decides it | Ready? |
| --- | --- | --- | --- |
| [hemanth/awesome-pwa](https://github.com/hemanth/awesome-pwa), "Education and Reading" | ~5k | "Contributions are welcome! Please check the guidelines and open a PR." No age or star bar | **Now** |
| [offa/android-foss](https://github.com/offa/android-foss), "Games, Educational" | ~12k | FOSS, no ads or spyware, stable, documented, free, **"At least 6 months active development time"** | From **2027-05-28** (first commit 2026-11-28) |
| [michelpereira/awesome-open-source-games](https://github.com/michelpereira/awesome-open-source-games), "Mobile Games, Android" | ~3.5k | **"more than 30 days old and the repo should have at least 40 stars"** | When the repo has 40 stars (0 today) |
| [bobeff/open-source-games](https://github.com/bobeff/open-source-games) | ~19k | Personal bookmarks, added "only if it seems interesting to me"; no educational section | Long shot; skip for now |
| [pluja/awesome-privacy](https://github.com/pluja/awesome-privacy), "Games" | ~20k | Sections are open alternatives to named big games (Mario Kart, Minecraft); no kids-learning section | Not a fit today |

### hemanth/awesome-pwa (ready now)

Add at the end of `### Education and Reading` in `README.md`, matching the entries around it:

```markdown
* [Ramble Hollow](https://ramblehollow.app): Free learning game for kids aged 3 to 7: 118 voice-guided games (phonics, counting, writing, music) in a painted village. Works offline after install; no ads, accounts or tracking. [GitHub](https://github.com/mdostal/kids-learning-app)
```

PR title: `Add Ramble Hollow (free offline learning game for kids)`

PR body:

> Adds Ramble Hollow to Education and Reading: a free, open-source (MIT) PWA for children aged 3 to 7. It precaches its
> voice and art so it plays fully offline after "Add to Home Screen", and it makes no network requests while playing.

To open it (founder, from any folder):

```bash
gh repo fork hemanth/awesome-pwa --clone && cd awesome-pwa
git checkout -b add-ramble-hollow
# paste the line above at the end of "### Education and Reading" in README.md
git commit -am "Add Ramble Hollow" && git push -u origin add-ramble-hollow
gh pr create --repo hemanth/awesome-pwa --title "Add Ramble Hollow (free offline learning game for kids)" --body-file -
```

### offa/android-foss (from 2027-05-28)

Entries are sorted alphabetically under `### • Educational` (in the Games part). If the app is on F-Droid or
IzzyOnDroid by then, add that link the same way the other entries do; otherwise the plain entry:

```markdown
* [**Ramble Hollow**](https://github.com/mdostal/kids-learning-app)
```

### michelpereira/awesome-open-source-games (at 40 stars)

Add to the bottom of `### Android` under `## Mobile Games`. Their rules: no marketing taglines, not title case.

```markdown
- [Ramble Hollow](https://github.com/mdostal/kids-learning-app) - Voice-guided learning games for ages 3 to 7 in a painted village, playable offline.
```
