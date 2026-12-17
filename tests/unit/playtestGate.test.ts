import { describe, expect, it } from 'vitest';
import { isPlaytestToolsEnabled } from '../../src/core/playtestGate';

describe('isPlaytestToolsEnabled (release build kid-safety gate)', () => {
  it('returns false in release builds when DEV is false and VITE_PLAYTEST_TOOLS is unset', () => {
    expect(isPlaytestToolsEnabled({ DEV: false })).toBe(false);
    expect(isPlaytestToolsEnabled({ DEV: false, VITE_PLAYTEST_TOOLS: '' })).toBe(false);
    expect(isPlaytestToolsEnabled({ DEV: false, VITE_PLAYTEST_TOOLS: '0' })).toBe(false);
  });

  it('returns true in Vite dev mode or when VITE_PLAYTEST_TOOLS=1 is set at build time', () => {
    expect(isPlaytestToolsEnabled({ DEV: true })).toBe(true);
    expect(isPlaytestToolsEnabled({ DEV: false, VITE_PLAYTEST_TOOLS: '1' })).toBe(true);
  });
});
