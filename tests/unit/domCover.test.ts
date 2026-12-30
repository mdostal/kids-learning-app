import { describe, expect, it } from 'vitest';
import { isCovered, setCover } from '../../src/core/domCover';

describe('domCover: DOM sheets say when they cover the game', () => {
  it('stays covered until every sheet has gone, and a repeated close is harmless', () => {
    expect(isCovered()).toBe(false);
    expect(setCover('trail', true)).toBe(true);
    expect(setCover('parent', true)).toBe(true);
    expect(setCover('parent', false)).toBe(true); // the path is still open under the gate
    expect(setCover('trail', false)).toBe(false);
    expect(setCover('trail', false)).toBe(false);
    expect(isCovered()).toBe(false);
  });
});
