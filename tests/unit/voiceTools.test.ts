// @vitest-environment node
/**
 * The two measuring tools of story gdd-00 (tools/voice/later-timing.mjs, first-level-offline.mjs).
 *
 * What a child meets: nothing directly. These hold the measurements true: the connection really is
 * held to the speed asked for, and the "first-level lines of ten games" really are those lines.
 */
import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import * as lines from '../../src/core/lines';
import * as model from '../../src/core/lineLevels';
import { KINDS } from '../../src/core/skills';
import * as voicePack from '../../src/core/voicePack';
// @ts-expect-error a plain script, no types
import { firstLevelLines, TEN_GAMES } from '../../tools/voice/first-level-offline.mjs';
// @ts-expect-error a plain script, no types
import { sharedLimit } from '../../tools/voice/later-timing.mjs';

describe('the held connection', () => {
  it('lets no more through than the speed asked for, whoever asks', async () => {
    let clock = 0;
    const waits: number[] = [];
    const limit = sharedLimit(
      1000,
      () => clock,
      async (ms: number) => {
        waits.push(ms);
      },
    );
    // Three askers at the same moment: each waits for the ones before it.
    await Promise.all([limit.take(1000), limit.take(500), limit.take(1000)]);
    expect(waits).toEqual([1000, 1500, 2500]);
    expect(limit.sent).toBe(2500);
    // After a quiet spell the line is free again: only this chunk's own time is waited.
    clock = 10_000;
    await limit.take(250);
    expect(waits.at(-1)).toBe(250);
  });
});

describe('the first-level lines of ten games', () => {
  it('names ten different games, each with its name, what it asks, what you do and the lines of its first level', async () => {
    const games = (await firstLevelLines('.', { lines, voicePack, model })) as { game: string; lines: { id: string; text: string; audio?: string }[] }[];
    expect(games.map((g) => g.game)).toEqual(TEN_GAMES.map((g: { game: string }) => g.game));
    expect(new Set(games.map((g) => g.game)).size).toBe(10);
    for (const g of games) {
      expect(Object.keys(KINDS), g.game).toContain(g.game);
      const ids = g.lines.map((l) => l.id);
      for (const id of ids) expect(LINES.has(id), id).toBe(true);
      for (const part of ['name', 'ask', 'do']) expect(ids, g.game).toContain(`games.${part}.${g.game}`);
      // More than the three shared lines: the game's own words are there too.
      expect(ids.length, g.game).toBeGreaterThan(8);
    }
    const idsOf = (game: string) => games.find((g) => g.game === game)!.lines.map((l) => l.id);
    // A first level's own lines are in, a higher level's are not.
    expect(idsOf('firefly-numbers')).toContain('woods.firefly-numbers.after.4');
    expect(idsOf('firefly-numbers')).not.toContain('woods.firefly-numbers.twos.2');
    expect(idsOf('trace-numbers')).toContain('writing.digit.3');
    expect(idsOf('trace-numbers')).not.toContain('writing.digit.9');
  }, 120_000);
});
