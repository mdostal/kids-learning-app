import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES, VOICE_LAYERS } from '../../src/content';
import { withVoicePacks } from '../../src/core/voicePack';
import { BALANCE_ASK, balanceAskPans } from '../../src/scenes/activities/numbers/layout';
import { balanceAgainLine, measureAgainLine, moreAgainLine } from '../../src/scenes/activities/numbers/hintLines';

/*
 * The comparing games after a wrong try (games deep dive, story 04). Each had one hint line, written for
 * "more", "longer" and "heavier", and said it whatever was asked: with "fewer", "shorter" or "lighter"
 * asked, the line sent the child to the other answer. And the balance's picture card copied the real
 * tilt, so its hand sat on the answer's side.
 */

const text = (id: string): string => LINES.get(id)!.text;

describe('a hint line that fits the word asked', () => {
  it('more or less: "fewer" has its own line, and it does not ask for the side with fish left over', () => {
    expect(moreAgainLine('more')).toBe('cove.more-or-less.again');
    expect(moreAgainLine('fewer')).not.toBe(moreAgainLine('more'));
    expect(text(moreAgainLine('more'))).toMatch(/left over/);
    expect(text(moreAgainLine('fewer'))).not.toMatch(/left over|more/i);
  });

  it('measuring: "shorter" has its own line, and it does not ask which one goes farther', () => {
    expect(measureAgainLine('longer')).toBe('cove.measure.again');
    expect(measureAgainLine('shorter')).not.toBe(measureAgainLine('longer'));
    expect(text(measureAgainLine('longer'))).toMatch(/farther/);
    expect(text(measureAgainLine('shorter'))).not.toMatch(/farther|longer/i);
    // The plants (tap from shortest to tallest) keep the line they have: that is another story's.
    expect(measureAgainLine('taller')).toBe('cove.measure.again');
  });

  it('heavier or lighter: "lighter" has its own line, and it does not ask which pulls the hand down more', () => {
    expect(balanceAgainLine({ task: 'heavier', ask: 'heavier' })).toBe('cove.balance.again');
    const lighter = balanceAgainLine({ task: 'heavier', ask: 'lighter' });
    expect(lighter).not.toBe('cove.balance.again');
    expect(text('cove.balance.again')).toMatch(/down more/);
    expect(text(lighter)).not.toMatch(/down more|heavier/i);
    // Only the two-pan question is asked both ways: the order level and the number weights keep their line.
    for (const task of ['order', 'weights'] as const) for (const ask of ['heavier', 'lighter'] as const) expect(balanceAgainLine({ task, ask })).toBe('cove.balance.again');
  });

  it('each new line is short enough for a try-again line (four seconds: twelve words at most)', () => {
    for (const id of [moreAgainLine('fewer'), measureAgainLine('shorter'), balanceAgainLine({ task: 'heavier', ask: 'lighter' })]) {
      expect(text(id).split(/\s+/).length, id).toBeLessThanOrEqual(12);
    }
  });

  it('each new line has a clip in the recorded voice, and the clip is in the first download', () => {
    // Leda's own set: the game voice. Another set having the words would not do.
    const voiced = withVoicePacks(LINES, VOICE_LAYERS.filter((l) => l.voice === 'leda'));
    const later = new Set<string>(JSON.parse(readFileSync('content/voice-later.json', 'utf8')).leda ?? []);
    for (const id of [moreAgainLine('fewer'), measureAgainLine('shorter'), balanceAgainLine({ task: 'heavier', ask: 'lighter' })]) {
      const audio = voiced.get(id)?.audio;
      expect(audio, `${id} is spoken by the device`).toMatch(/^audio\/voice\/leda\/[0-9a-f]{8}\.ogg$/);
      expect(existsSync(`public/${audio}`), `${id}: public/${audio}`).toBe(true);
      const hash = audio!.split('/').pop()!.replace('.ogg', '');
      expect(later.has(hash), `${id} arrives with the later download`).toBe(false);
    }
  });
});

describe("the balance's picture card", () => {
  it('is drawn one fixed way: the low pan on the left, the high pan on the right, whatever the big balance does', () => {
    const pans = balanceAskPans();
    expect(pans.low.x).toBeLessThan(0);
    expect(pans.high.x).toBeGreaterThan(0);
    expect(pans.low.y - pans.high.y).toBeGreaterThanOrEqual(12);
    expect(pans.low).toEqual({ x: -BALANCE_ASK.pan.x, y: BALANCE_ASK.pan.low });
    expect(pans.high).toEqual({ x: BALANCE_ASK.pan.x, y: BALANCE_ASK.pan.high });
    // Nothing to give it a side: the pans are the same for every round.
    expect(balanceAskPans.length).toBe(0);
  });
});
