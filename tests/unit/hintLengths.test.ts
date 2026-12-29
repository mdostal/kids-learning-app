import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CLIP_MS, LINES, VOICE_LAYERS } from '../../src/content';
import { HINT_LONGEST_MS } from '../../src/core/listen';
import { defaultLayers, withVoicePacks } from '../../src/core/voicePack';

/**
 * After a wrong try the next tap waits as long as the try-again line, and that line is 4 seconds
 * at most, so that within a question a child never waits more than 8 seconds (src/core/listen.ts;
 * games deep dive, Rule 1 "The longest wait"). This holds every try-again and hint line to it, on
 * the real length of its clip.
 *
 * What counts as such a line: a line whose key has the word `again`, `hint` or `miss` in it
 * (`cove.balance.again`, `letters.find.hint-hard`, `calm.sound.miss`), and `activity.slow-down`.
 * Not a place's "you played it again" line (`christmas.again`, `worlds.*.again`).
 *
 * 40 lines were longer than 4 seconds when this was written (2026-12-26). They are listed in
 * content/hints-too-long.json, which may only get shorter: the game stops waiting for them at
 * 4 seconds while the last words are still said, and the stories that rewrite the try-again lines
 * (games deep dive, 07 and 08) take them off the list. A new line that is too long fails here.
 */
const HINT_KEY = /(^|[.-])(again|hint|miss)([.-]|$)/;

function hintLines(): { id: string; ms: number }[] {
  const voiced = withVoicePacks(LINES, defaultLayers(VOICE_LAYERS));
  const out: { id: string; ms: number }[] = [];
  for (const line of voiced.values()) {
    const [file, ...rest] = line.id.split('.');
    const key = rest.join('.');
    const isHint = line.id === 'activity.slow-down' || (HINT_KEY.test(key) && key !== 'again' && file !== 'worlds');
    if (!isHint) continue;
    const ms = CLIP_MS(line.audio);
    if (ms !== null) out.push({ id: line.id, ms });
  }
  return out;
}

describe('try-again and hint lines are 4 seconds at most', () => {
  const kept = JSON.parse(readFileSync('content/hints-too-long.json', 'utf8')) as { lines: string[] };
  const lines = hintLines();

  it('there are hint lines to measure', () => {
    expect(lines.length).toBeGreaterThan(100);
  });

  it('no line is longer than 4 seconds, but the ones listed as too long today', () => {
    const tooLong = lines.filter((l) => l.ms > HINT_LONGEST_MS && !kept.lines.includes(l.id)).map((l) => `${l.id} (${l.ms} ms)`);
    expect(tooLong, 'say it in fewer words: a try-again line is 4 seconds at most').toEqual([]);
  });

  it('the list of lines that are too long only gets shorter', () => {
    const byId = new Map(lines.map((l) => [l.id, l.ms]));
    const fixed = kept.lines.filter((id) => (byId.get(id) ?? 0) <= HINT_LONGEST_MS);
    expect(fixed, 'these are short enough now (or gone): take them off content/hints-too-long.json').toEqual([]);
    expect(kept.lines.length).toBeLessThanOrEqual(40);
    expect([...kept.lines].sort()).toEqual(kept.lines);
  });
});
