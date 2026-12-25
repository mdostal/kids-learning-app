/**
 * The privacy policy, shown in the parent area (behind the grown-up gate) and published as
 * public/privacy.html for the store listings (docs/store.md). A unit test keeps the two the same.
 */

export const PRIVACY_UPDATED = '2026-12-24';

export interface PolicyPart {
  readonly heading: string;
  readonly text: readonly string[];
}

/** Where the game runs: a browser (or the installed web app), the Android app, or the iPad app. */
export type AppPlatform = 'web' | 'android' | 'ios';

/**
 * One paragraph of the policy. A plain string reads the same everywhere. A paragraph that speaks
 * about one kind of tablet has its own wording inside each app, so the iPad app never talks about
 * Android and the other way round (the stores ask for that: Apple's guideline 2.3.10). `all` is the
 * full paragraph, for the published page and the browser.
 */
type PolicyLine = string | { readonly all: string; readonly android: string; readonly ios: string };

interface PolicySource {
  readonly heading: string;
  readonly text: readonly PolicyLine[];
}

const REMOVE_START = "Reset progress in this area clears a child's stars. Removing a child removes everything the app kept about that child. Deleting the app removes everything it kept on this tablet.";
const BACKUP_END = "that backup can include the app's storage. That is your own backup, controlled by your device settings; we never see it.";
const MIRROR_START = "So that such a backup can bring the progress back on a new or reset tablet, ";
const MIRROR_COPY = " a second copy of each child's stars, levels and settings (with the first name, if one was typed) in the app's own settings on the device.";
const MIRROR_END = ' The app adds no account for this and sends nothing itself: whether your device backs up, and where to, is your own device setting.';

const POLICY: readonly PolicySource[] = [
  {
    heading: 'In short',
    text: [
      'This app collects nothing. It is free, with no accounts, no sign-up, no ads, no purchases, no analytics and no tracking. Nothing about your child or your family leaves the device.',
    ],
  },
  {
    heading: 'What stays on the device',
    text: [
      "Stars, levels and settings for each child, the animal badge and the optional first name a grown-up types, and the pictures saved in the app. They are kept in the app's own storage on this tablet and are never sent anywhere.",
      {
        all: `${REMOVE_START} If the tablet's own backup is on, it can bring the progress back: on an Android tablet when the app is installed again, on an iPad when the whole iPad is restored from its backup.`,
        android: `${REMOVE_START} If the tablet's own backup is on, it can bring the progress back when the app is installed again.`,
        ios: `${REMOVE_START} If the tablet's own backup is on, it can bring the progress back when the whole tablet is restored from that backup.`,
      },
      {
        all: `If you back up the whole tablet (for example with your Google or iCloud backup), ${BACKUP_END}`,
        android: 'If your Google backup is on, it carries one small part of the app: the second copy described next. That is your own backup, controlled by your device settings; we never see it.',
        ios: `If you back up the whole tablet (for example with your iCloud backup), ${BACKUP_END}`,
      },
      {
        all: `${MIRROR_START}the tablet apps keep${MIRROR_COPY} On Android that copy is the only part of the app your Google backup carries.${MIRROR_END}`,
        android: `${MIRROR_START}the app keeps${MIRROR_COPY} That copy is the only part of the app your Google backup carries.${MIRROR_END}`,
        ios: `${MIRROR_START}the app keeps${MIRROR_COPY}${MIRROR_END}`,
      },
    ],
  },
  {
    heading: 'A copy you keep yourself',
    text: [
      "In the grown-ups' area you can save a copy of the progress as a small file, and bring a copy back into the app on this device or another one. The file holds each child's stars, levels and settings, and the first name if one was typed. It does not hold the grown-up PIN or the saved pictures.",
      'The file goes only where you put it. The app does not send it anywhere, and we never see it. Anyone you give the file to can read what is in it, so keep it as you would any family file.',
    ],
  },
  {
    heading: 'Voice',
    text: [
      "The guide's spoken lines come from pre-recorded voice packs bundled inside the app (with optional built-in device speech as a fallback). The app never records your child's voice and never sends audio or typed text anywhere.",
    ],
  },
  {
    heading: 'Permissions and links',
    text: [
      'The app asks for no camera, microphone, location, contacts or photos. Its in-game camera only saves a picture of what the child made, inside the app.',
      {
        all: "The app makes no network requests. On Android the app framework's standard network permission is listed, but the app does not use it.",
        android: "The app makes no network requests. The app framework's standard network permission is listed, but the app does not use it.",
        ios: 'The app makes no network requests.',
      },
      "When the app is used in a web browser, the browser downloads the app's own files and, while the app is open, looks now and then for a newer version of them. That request carries nothing about your child or what was played.",
      'There are no links out of the app, no chat, no store links and no ads in any screen.',
    ],
  },
  {
    heading: 'Children',
    text: [
      "The app is made for young children. Because it collects no personal information, there is nothing to review or delete on our side. This follows the US Children's Online Privacy Protection Act (COPPA) and the app stores' rules for kids' apps.",
    ],
  },
  {
    heading: 'Changes and questions',
    text: [
      'If this policy changes, the new version comes with an app update and shows the date it was updated. Operated by Mathew Dostal (Ramble Hollow Open Source Project). For privacy questions, email me@mdostal.com.',
    ],
  },
];

/**
 * The policy as one place shows it: the full text for 'web' (and the published page), and inside
 * the Android and iPad apps the same text with each tablet-specific paragraph in that tablet's words.
 */
export function privacyPolicyFor(platform: AppPlatform): readonly PolicyPart[] {
  const pick = (line: PolicyLine): string => (typeof line === 'string' ? line : platform === 'web' ? line.all : line[platform]);
  return POLICY.map((part) => ({ heading: part.heading, text: part.text.map(pick) }));
}

/** The full policy: what public/privacy.html prints and what a browser shows. */
export const PRIVACY_POLICY: readonly PolicyPart[] = privacyPolicyFor('web');

/** Capacitor's platform name as an AppPlatform; anything unknown reads as the browser. */
export function appPlatform(name: string): AppPlatform {
  return name === 'android' || name === 'ios' ? name : 'web';
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * public/privacy.html, the page the store listings link to. Regenerate it after editing the
 * policy: UPDATE_PRIVACY=1 npx vitest run tests/unit/privacy.test.ts
 */
export function privacyPage(appName: string): string {
  const body = PRIVACY_POLICY.map(
    (part) => `  <h2>${escape(part.heading)}</h2>\n${part.text.map((t) => `  <p>${escape(t)}</p>`).join('\n')}`,
  ).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escape(appName)}: privacy policy</title>
  <style>body{font-family:system-ui,sans-serif;max-width:40em;margin:2em auto;padding:0 1em;line-height:1.5;color:#23354d}</style>
</head>
<body>
  <h1>${escape(appName)}: privacy policy</h1>
  <p>Updated ${PRIVACY_UPDATED}.</p>
${body}
</body>
</html>
`;
}
