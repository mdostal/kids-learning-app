import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CREDITS, creditsFor } from '../../src/parent/credits';

it('credits each runtime dependency with its installed copyright notice', () => {
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
  const notices = CREDITS.sections.flatMap(({ paragraphs }) => [...paragraphs]);
  for (const name of Object.keys(dependencies)) {
    // First-party @dostal/* packages (the dostal-tools motion kit) are the maker's own private, UNLICENSED code:
    // the app's own copyright line covers them. If one is ever published under a licence, it needs a credit here.
    if (name.startsWith('@dostal/')) {
      expect(JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).license, name).toBe('UNLICENSED');
      continue;
    }
    const file = name === 'phaser' ? 'LICENSE.md' : 'LICENSE';
    const licence = readFileSync(`node_modules/${name}/${file}`, 'utf8');
    const copyright = licence.split(/\r?\n/).find((line) => line.startsWith('Copyright'));
    expect(notices.find((line) => line.includes(name)), name).toContain(copyright);
  }
});

it('each tablet app credits only the app framework parts inside it', () => {
  const lines = (platform: 'web' | 'android' | 'ios') => creditsFor(platform).flatMap(({ paragraphs }) => [...paragraphs]);
  // Apple's guideline 2.3.10: the iPad app does not name Android.
  expect(lines('ios').join(' ')).not.toMatch(/android/i);
  expect(lines('ios')).toContain('@capacitor/core and @capacitor/ios — Copyright (c) 2017-present Drifty Co.');
  expect(lines('android')).toContain('@capacitor/core and @capacitor/android — Copyright (c) 2017-present Drifty Co.');
  expect(lines('android').join(' ')).not.toContain('@capacitor/ios');
  expect(creditsFor('web')).toEqual(CREDITS.sections);
  for (const platform of ['android', 'ios'] as const) {
    expect(creditsFor(platform).map((s) => s.heading)).toEqual(CREDITS.sections.map((s) => s.heading));
    expect(lines(platform)).toHaveLength(lines('web').length);
  }
});
