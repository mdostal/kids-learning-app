// @vitest-environment node
/**
 * Room in the first download (story gdd-00): which spoken lines a first level can say, and the rule
 * that such a line is never sent with the later download.
 *
 * What a child meets: a line she can hear at a first level, on the map, in the opening or on a card is
 * in the recorded voice from the first moment, offline too. Only a line no first level can say may
 * arrive later (content/voice-later.json), and no clip is kept for words that are in no line.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import * as lines from '../../src/core/lines';
import * as voicePack from '../../src/core/voicePack';
import * as model from '../../src/core/lineLevels';
import { FAMILIES, FAMILY_CALLERS, familyLinesAt, familyReach, lineLevels, PLAYS, SAYERS, seeded, stringsIn, type NamedIn, type Reach } from '../../src/core/lineLevels';
import { KINDS } from '../../src/core/skills';
// @ts-expect-error a plain script, no types
import { clipLevels, laterProblems, namedInSource, readKept, summarize } from '../../tools/voice/line-levels.mjs';

const IDS = [...LINES.keys()];
let reach: Map<string, Reach>;
beforeAll(() => {
  reach = familyReach((id) => LINES.has(id));
}, 120_000);

const levelOf = (id: string): number | undefined => reach.get(id)?.level;

describe('the plays', () => {
  it('are the same every run', () => {
    const a = seeded(42);
    const b = seeded(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seeded(1)()).not.toBe(seeded(2)());
  });

  it('find every word the rules dealt, however deep', () => {
    expect(stringsIn({ rounds: [{ answer: 'cat', choices: new Set(['dog']) }], more: new Map([['k', { word: 'sun' }]]), n: 3 }).sort()).toEqual(['cat', 'dog', 'k', 'sun']);
  });

  it('play every level each game has', () => {
    for (const s of SAYERS) if (s.game in KINDS) expect(s.levels, s.game).toBe(KINDS[s.game as keyof typeof KINDS].levels);
  });
});

describe('the lowest level a game can say a family line', () => {
  it('a traced word as long as a first level: level 1; a four-letter word: level 2; a two-letter word: level 3', () => {
    // The print sets trace a word as long as the level's rounds: 3, then 4, then 2 (content/writing/levels.json).
    expect(levelOf('writing.word.fit')).toBe(1);
    expect(levelOf('writing.word.lift')).toBe(2);
    expect(levelOf('writing.word.hi')).toBe(3);
  });

  it('the numerals a first level traces are level 1, the rest level 2', () => {
    for (const d of '012345') expect(levelOf(`writing.digit.${d}`), d).toBe(1);
    for (const d of '6789') expect(levelOf(`writing.digit.${d}`), d).toBe(2);
  });

  it('firefly hints follow the level table: to 5, to 10, to 20, then by twos', () => {
    expect(levelOf('woods.firefly-numbers.after.4')).toBe(1);
    expect(levelOf('woods.firefly-numbers.after.9')).toBe(2);
    expect(levelOf('woods.firefly-numbers.after.19')).toBe(3);
    expect(levelOf('woods.firefly-numbers.twos.2')).toBe(4);
  });

  it('a three-letter word is said at a first level by some game', () => {
    for (const w of ['cat', 'dog', 'sun']) expect(levelOf(`words.${w}`), w).toBe(1);
    expect(levelOf('letters.bee.say.cat')).toBe(1);
  });

  it('the back jumps of the number line come at level 2', () => {
    expect(levelOf('cove.number-line.ask.forward.3')).toBe(1);
    expect(levelOf('cove.number-line.ask.back.3')).toBe(2);
  });

  it('every family line is dealt by some play, so none is left to a guess', () => {
    const family = IDS.filter((id) => FAMILIES.some((f) => id.startsWith(f)));
    expect(family.length).toBeGreaterThan(500);
    expect(family.filter((id) => !reach.has(id))).toEqual([]);
  });

  it('other plays of a first level say nothing the answer puts above it', () => {
    // The answer comes from PLAYS seeded plays. Plays with other seeds must not turn up a first-level line it missed.
    const missed: string[] = [];
    for (const s of SAYERS) {
      for (const mode of ['easy', 'hard', 'play'] as const) {
        for (let i = 0; i < 200; i++) {
          for (const id of s.says(seeded(5_000_000 + i * 31), 0, mode)) if (LINES.has(id) && FAMILIES.some((f) => id.startsWith(f)) && levelOf(id) !== 1) missed.push(`${s.game}: ${id}`);
        }
      }
    }
    expect([...new Set(missed)]).toEqual([]);
  }, 120_000);

  it('a first level is fully found well before the last play', () => {
    // Half the plays already find every first-level line: the answer does not hang on the last few seeds.
    for (const s of SAYERS) {
      const half = [...familyLinesAt(s, 0, PLAYS / 2)].filter((id) => LINES.has(id)).sort();
      const all = [...familyLinesAt(s, 0)].filter((id) => LINES.has(id)).sort();
      expect(half, s.game).toEqual(all);
    }
  }, 120_000);
});

describe('every screen that says a family line is played', () => {
  const GAMES = 'src/scenes/activities';
  /** The kits define the helpers; they are not a game's screen. */
  const KITS = new Set(['letters/kit.ts', 'writing/kit.ts']);
  const files: { file: string; src: string }[] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.ts')) files.push({ file: p.slice(GAMES.length + 1), src: readFileSync(p, 'utf8') });
    }
  };
  walk(GAMES);

  for (const [key, listed] of Object.entries(FAMILY_CALLERS)) {
    it(`${key} is called only by the files the plays cover`, () => {
      const needle = key.startsWith('group:') ? `lineGroup('${key.slice('group:'.length)}` : key;
      // A call, not a helper of a longer name (wordLine inside anyWordLine) and not its own definition.
      const calls = (src: string): boolean => {
        for (let at = src.indexOf(needle); at >= 0; at = src.indexOf(needle, at + 1)) {
          const before = src.slice(Math.max(0, at - 9), at);
          if (/[A-Za-z]$/.test(before) && !key.startsWith('group:')) continue;
          if (/function $/.test(before)) continue;
          return true;
        }
        return false;
      };
      const found = files.filter((f) => !KITS.has(f.file) && calls(f.src)).map((f) => f.file);
      expect(found.sort()).toEqual([...listed].sort());
    });
  }
});

describe('the level of every line', () => {
  const named: NamedIn = { games: new Set(['cove.count-tap.intro']), elsewhere: new Set(['lantern.welcome', 'words.star']), groupsInGames: ['numbers.', 'words.'], groupsElsewhere: ['shop.item.'] };
  const played = new Map<string, Reach>([
    ['words.cat', { game: 'spin-blocks', level: 1 }],
    ['words.ship', { game: 'letter-wheel', level: 3 }],
    ['words.star', { game: 'letter-wheel', level: 3 }],
  ]);
  const of = (id: string) => lineLevels([id], named, played)[0];

  it('a line the map, a card or a place names is level 0, whatever the games say', () => {
    expect(of('lantern.welcome')).toMatchObject({ level: 0, source: 'outside-games' });
    expect(of('shop.item.cocoa')).toMatchObject({ level: 0, source: 'outside-games' });
    expect(of('words.star')).toMatchObject({ level: 0, source: 'outside-games' });
  });

  it("a line named one by one in a game's code counts as a first-level line", () => {
    expect(of('cove.count-tap.intro')).toMatchObject({ level: 1, source: 'named-in-game' });
  });

  it('a family line takes its level from the plays; one no play dealt counts as first-level', () => {
    expect(of('words.cat')).toEqual({ id: 'words.cat', level: 1, game: 'spin-blocks', source: 'played' });
    expect(of('words.ship')).toEqual({ id: 'words.ship', level: 3, game: 'letter-wheel', source: 'played' });
    expect(of('words.zebra')).toMatchObject({ level: 1, source: 'not-dealt' });
  });

  it('a line of a family that is not worked out counts as first-level, and one only the content names is level 0', () => {
    expect(of('numbers.57')).toMatchObject({ level: 1, source: 'family-not-worked-out' });
    expect(of('china.arrive')).toMatchObject({ level: 0, source: 'outside-games' });
  });
});

describe('the recorded voice, as it is in the repo', () => {
  interface Clip {
    hash: string;
    where: 'first' | 'later';
    level: number;
    bytes: number;
    lines: string[];
  }
  let all: { clips: Clip[]; dead: { hash: string }[]; lines: { id: string; level: number }[] };
  beforeAll(async () => {
    all = await clipLevels('.', { model: { ...model, lineLevels: (ids: string[], named: NamedIn) => lineLevels(ids, named, reach) }, lines, voicePack });
  }, 120_000);

  it('reads where src/ names lines, in games and outside them', () => {
    const named = namedInSource('.') as NamedIn;
    expect(named.elsewhere.has('lantern.here.any')).toBe(true);
    expect(named.games.has('writing.trace.again.start')).toBe(true);
    expect(named.groupsInGames).toContain('words.');
    expect(named.groupsElsewhere).toContain('stickers.name.');
    // This file's own list of callers must not read as a line group named outside the games.
    for (const f of FAMILIES) expect(named.groupsElsewhere, f).not.toContain(f);
  });

  it('gives every line a level', () => {
    expect(all.lines).toHaveLength(LINES.size);
    expect(all.lines.every((l) => Number.isInteger(l.level) && l.level >= 0)).toBe(true);
  });

  it('a line a first level, the opening, the map or a card can say is in the first download', () => {
    // The clips the founder sent later on 2026-12-22 are listed in content/voice-later-kept.json; no clip may join them.
    expect(laterProblems(all.clips, readKept('.'))).toEqual([]);
    // The check itself: a first-level clip in the later download that is not on that list is a problem.
    const one = all.clips.find((c) => c.where === 'first' && c.level === 1)!;
    expect(laterProblems([{ ...one, where: 'later' }], readKept('.'))).toHaveLength(1);
    const above = all.clips.find((c) => c.level >= 2)!;
    expect(laterProblems([{ ...above, where: 'later' }], new Set())).toEqual([]);
  });

  it('the kept list holds only clips that are still in the later download', () => {
    const later = new Set(all.clips.filter((c) => c.where === 'later').map((c) => c.hash));
    expect([...(readKept('.') as Set<string>)].filter((h) => !later.has(h))).toEqual([]);
  });

  it('keeps no clip whose words are in no line', () => {
    expect(all.dead.map((d) => d.hash)).toEqual([]);
  });

  it('reports the clips used only above a first level, with their bytes', () => {
    const s = summarize(all);
    expect(s.firstDownload.aboveFirstLevel.clips).toBeGreaterThan(0);
    expect(s.firstDownload.aboveFirstLevel.bytes).toBe(all.clips.filter((c) => c.where === 'first' && c.level >= 2).reduce((n, c) => n + c.bytes, 0));
    expect(Object.values(s.firstDownload.aboveByGame as Record<string, { clips: number }>).reduce((n, g) => n + g.clips, 0)).toBe(s.firstDownload.aboveFirstLevel.clips);
  });
});
