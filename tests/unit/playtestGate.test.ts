import { describe, expect, it } from 'vitest';
import { isPlaytestToolsEnabled } from '../../src/core/playtestGate';

describe('isPlaytestToolsEnabled (release build kid-safety gate)', () => {
  it('returns false in release builds when DEV is false and VITE_PLAYTEST_TOOLS is unset', () => {
    expect(isPlaytestToolsEnabled({ DEV: false })).toBe(false);
    expect(isPlaytestToolsEnabled({ DEV: false, VITE_PLAYTEST_TOOLS: '' })).toBe(false);
    expect(isPlaytestToolsEnabled({ DEV: false, VITE_PLAYTEST_TOOLS: '0' })).toBe(false);
  });

  it('keeps the switches available on dev and preview hosts in opted-in builds', () => {
    expect(isPlaytestToolsEnabled({ DEV: true })).toBe(true);
    for (const hostname of ['localhost', 'kids-learning-app-git-dev.vercel.app']) {
      expect(isPlaytestToolsEnabled({ DEV: false, VITE_PLAYTEST_TOOLS: '1' }, { hostname })).toBe(true);
    }
  });

  it('blocks both URL switches and saved tools on kid hosts and in the store app', () => {
    for (const search of ['', '?tools=1&debug=1&feedback=1&dev=1']) {
      const env = { VITE_PLAYTEST_TOOLS: '1' };
      for (const hostname of ['kids-learning-app-jade.vercel.app', 'ramblehollow.app', 'www.ramblehollow.com']) {
        expect(isPlaytestToolsEnabled(env, { hostname, search })).toBe(false);
      }
      expect(isPlaytestToolsEnabled(env, { hostname: 'localhost', isNative: true, search })).toBe(false);
    }
  });
});
