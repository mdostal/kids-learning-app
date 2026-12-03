import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRIVACY_POLICY, privacyPage } from '../../src/parent/privacy';

const PAGE = 'public/privacy.html';
const APP_NAME = 'Kids Learning App';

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
