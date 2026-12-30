# Common Sense: what is open, and the drafts

Read 2026-12-26 at https://commonsense.org/education/how-we-rate-and-review:

- **Common Sense Education (edtech reviews for teachers) is paused.** "As of January 2026, Common Sense Education is
  taking a break from publishing and updating edtech reviews." The program ran 2013 to 2025. Requests already on file
  are kept in case reviews resume; there are no timelines. No request form is linked any more.
- **Common Sense Privacy evaluations are still taken**, by email: `privacyratings@commonsenseprivacy.org`. For an app
  whose whole pitch is "collects nothing", this is the review that fits best.
- **Common Sense Media (the parent-facing reviews)**: no published way for a developer to submit an app was found. The
  site's contact form is https://commonsense.my.site.com/membersupport/s/contactsupport. Not verified: whether they read
  title suggestions sent there.

So the drafts below are (A) a privacy evaluation request and (B) a short suggestion through the Media contact form. The
founder sends each one, or says no. Neither asks for a rating outcome or offers anything.

## A. Privacy evaluation request (email, founder sends)

To: privacyratings@commonsenseprivacy.org
Subject: Privacy evaluation request: Ramble Hollow (free kids' learning app, collects nothing)

> Hello,
>
> I'd like to ask for a privacy evaluation of Ramble Hollow, a free learning game for children aged 3 to 7.
>
> - Android: https://play.google.com/store/apps/details?id=app.ramblehollow (on Google Play since December 25, 2026)
> - iPad: in App Store review
> - Web: https://ramblehollow.app
> - Privacy policy: https://ramblehollow.app/privacy.html
> - Source code (MIT): https://github.com/mdostal/kids-learning-app
>
> What it does with data: nothing leaves the device. There are no accounts, ads, analytics, crash reporting,
> third-party SDKs, purchases or links out of the kids' area. Progress and drawings stay on the tablet. A unit test
> (`tests/unit/privacy.test.ts`) fails the build if any app code makes a network request.
>
> It is free and will stay free; there is nothing to sell. I'm happy to answer questions or give access to anything you
> need.
>
> Thank you,
> Mathew Dostal

The privacy URL is the one the Play listing links to (checked 2026-12-26; it loads).

## B. Suggestion to Common Sense Media (contact form, founder sends)

> Hi, I make Ramble Hollow, a free learning game for ages 3 to 7 (phonics, counting, writing, music and winter-holiday
> games, all voice-guided so no reading is needed). It has no ads, accounts, purchases or tracking and works offline.
> It's on Google Play (https://play.google.com/store/apps/details?id=app.ramblehollow) and the web
> (https://ramblehollow.app). If your editors are looking at free preschool apps, I'd be glad if you considered it.
> Thanks for the reviews you do. — Mathew Dostal

## Checks before either goes out

- The Play listing is live and says free, no ads (checked 2026-12-26: the page loads and shows "Everyone" and "Ages up
  to 12").
- Every number in the message matches `docs/reach/README.md`.
