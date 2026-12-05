import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS script with no types
import { holds, named, namesIn } from '../../scripts/simman-walk.mjs';

/*
 * The name-it walk (PANT-1836, docs/dev.md "The tester walk"): before tapping,
 * the tester names every sign on a screen from its picture alone. Its list is
 * scored against tests/simman/signs/answers.json.
 */
const screens = JSON.parse(readFileSync('tests/simman/walk/screens.json', 'utf8')) as {
  pictures: Record<string, string>;
  worlds: { id: string; zones: { id: string; games: string[] }[] }[];
};
const { answers } = JSON.parse(readFileSync('tests/simman/signs/answers.json', 'utf8')) as { answers: Record<string, string[]> };

describe('the name-it walk', () => {
  it('has a walk per screen that names the signs without giving away a picture, then opens each game', () => {
    for (const w of screens.worlds)
      for (const z of w.zones) {
        const file = `tests/simman/signs/signs-${w.id}-${z.id}.yaml`;
        expect(existsSync(file), file).toBe(true);
        const text = readFileSync(file, 'utf8');
        // The naming steps, which come before any sign is tapped.
        const before = text.slice(text.indexOf('Before tapping anything, name every round sign'), text.indexOf('Tap the picture sign'));
        expect(before).toContain('Before tapping anything, guess what each game is');
        for (const kind of z.games) {
          const p = screens.pictures[`${kind}@${w.id}`] ?? screens.pictures[kind];
          expect(before, `${file} gives away ${kind}`).not.toContain(p);
          expect(text, `${file} ${kind}`).toContain(`[${kind}] Tap the picture sign`);
        }
      }
  });

  it('has accepted names for every game picture', () => {
    expect(Object.keys(answers).sort()).toEqual(Object.keys(screens.pictures).sort());
    for (const [k, words] of Object.entries(answers)) expect(words.length, k).toBeGreaterThan(0);
  });

  it("reads the tester's numbered list", () => {
    expect(namesIn('1. Crab with a star, 2. Blue bucket, 3. Green turtle, 4. Sailboat, 5. Fishing net with two fish')).toEqual([
      'Crab with a star',
      'Blue bucket',
      'Green turtle',
      'Sailboat',
      'Fishing net with two fish',
    ]);
    expect(namesIn('1) a number 3 sign; 2) a red drum')).toEqual(['a number 3 sign', 'a red drum']);
    expect(namesIn('Small green pine tree\\n2. Red gift box')).toEqual(['Small green pine tree', 'Red gift box']);
    expect(namesIn(undefined)).toEqual([]);
  });

  it('matches a word at the start or end of a word, not inside one', () => {
    expect(holds('Sailboat', 'boat')).toBe(true);
    expect(holds('two crabs', 'crab')).toBe(true);
    expect(holds('a heart', 'ear')).toBe(false);
    expect(holds('an ear with waves', 'ear')).toBe(true);
  });

  it('lets one name count for one sign only', () => {
    const a = { 'leaf-sort': ['basket', 'leaf'], 'letter-leaves': ['leaf'], 'first-sound-hunt': ['basket', 'ear'] };
    expect(named(Object.keys(a), ['a basket of leaves'], a)).toEqual({ 'leaf-sort': 'a basket of leaves', 'letter-leaves': null, 'first-sound-hunt': null });
    expect(named(Object.keys(a), ['a basket of leaves', 'a big leaf with A', 'an ear over a basket'], a)).toEqual({
      'leaf-sort': 'a basket of leaves',
      'letter-leaves': 'a big leaf with A',
      'first-sound-hunt': 'an ear over a basket',
    });
  });
});
