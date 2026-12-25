import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appPlatform, PRIVACY_POLICY, privacyPage, privacyPolicyFor } from '../../src/parent/privacy';

const PAGE = 'public/privacy.html';
const APP_NAME = 'Ramble Hollow';

describe('privacy policy', () => {
  it('the published page matches the policy shown in the parent area', () => {
    const want = privacyPage(APP_NAME);
    if (process.env.UPDATE_PRIVACY) writeFileSync(PAGE, want);
    expect(readFileSync(PAGE, 'utf8')).toBe(want);
  });

  it('promises what the kids-safety rules require', () => {
    const all = PRIVACY_POLICY.flatMap((p) => p.text).join(' ');
    for (const word of ['collects nothing', 'no accounts', 'no ads', 'no purchases', 'no analytics', 'no tracking', 'never sent']) {
      expect(all).toContain(word);
    }
  });

  it('inside each tablet app the policy does not name the other kind of tablet', () => {
    const words = (platform: 'web' | 'android' | 'ios') => privacyPolicyFor(platform).flatMap((p) => p.text).join(' ');
    // Apple's guideline 2.3.10: nothing in the iPad app names another mobile platform.
    expect(words('ios')).not.toMatch(/Android|Google/);
    expect(words('ios')).toContain('iCloud');
    expect(words('android')).not.toMatch(/iCloud|iPad|Apple/);
    expect(words('android')).toContain('Google backup');
    // The browser and the published page keep the full text.
    expect(words('web')).toContain('Google or iCloud');
    expect(words('web')).toContain('On Android');
  });

  it('each app keeps every part and every promise of the full policy', () => {
    for (const platform of ['android', 'ios'] as const) {
      const parts = privacyPolicyFor(platform);
      expect(parts.map((p) => p.heading)).toEqual(PRIVACY_POLICY.map((p) => p.heading));
      expect(parts.map((p) => p.text.length)).toEqual(PRIVACY_POLICY.map((p) => p.text.length));
      const all = parts.flatMap((p) => p.text).join(' ');
      for (const word of ['collects nothing', 'no accounts', 'no ads', 'no purchases', 'no analytics', 'no tracking', 'never sent', 'makes no network requests', 'second copy']) {
        expect(all, `${platform}: ${word}`).toContain(word);
      }
    }
  });

  it('says for each tablet how its own backup brings the progress back', () => {
    const words = (platform: 'web' | 'android' | 'ios') => privacyPolicyFor(platform).flatMap((p) => p.text).join(' ');
    // Android puts the backed-up copy back when the app is installed again; an iPad only with a full restore.
    expect(words('android')).toContain('when the app is installed again');
    expect(words('ios')).toContain('when the whole tablet is restored from that backup');
    expect(words('ios')).not.toContain('when the app is installed again');
    // On Android only the second copy is in the backup (android/app/src/main/res/xml/backup_rules.xml).
    expect(words('android')).not.toContain("can include the app's storage");
    expect(readFileSync('android/app/src/main/res/xml/backup_rules.xml', 'utf8')).toContain('CapacitorStorage.xml');
  });

  it('the app shell hands its platform to the grown-ups area', () => {
    expect(readFileSync('src/main.ts', 'utf8')).toContain('appPlatform: appPlatform(nativePlatform())');
  });

  it('reads the platform name the app shell gives', () => {
    expect(appPlatform('ios')).toBe('ios');
    expect(appPlatform('android')).toBe('android');
    expect(appPlatform('web')).toBe('web');
    expect(appPlatform('electron')).toBe('web');
  });

  it('uses the same app name as the apps', () => {
    expect(readFileSync('capacitor.config.ts', 'utf8')).toContain(`appName: '${APP_NAME}'`);
  });
});

describe('no network in the app (kids-safety rules)', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => [f, readFileSync(join('src', f), 'utf8')] as const);

  it('no code that talks to a server or opens a link', () => {
    const banned = [/\bfetch\s*\(/, /XMLHttpRequest/, /\bWebSocket\b/, /sendBeacon/, /\bEventSource\b/, /window\.open\s*\(/, /_blank/, /location\.href\s*=/];
    const hits = files.flatMap(([f, src]) => banned.filter((re) => re.test(src)).map((re) => `${f}: ${re}`));
    expect(hits).toEqual([]);
  });

  it('no outside addresses in the code (SVG namespaces aside)', () => {
    const hits = files.flatMap(([f, src]) =>
      [...src.matchAll(/(?:https?|wss?):\/\/[^\s'"`)]+/g)].map((m) => m[0]).filter((u) => !u.startsWith('http://www.w3.org/')).map((u) => `${f}: ${u}`),
    );
    expect(hits).toEqual([]);
  });
});
