import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  LIGHT, MAX_LINES, MAX_NEBULAE, MAX_STARS, SKY, SKY_H, SKY_W, Stargazer, lessons, readSky, readStargazerSave, starCount,
  type Goal,
} from '../../src/core/lantern/stargazer';

/** Answer one goal the way a child tapping the glowing thing would. */
function answer(studio: Stargazer, goal: Goal) {
  return goal.kind === 'star' ? studio.tapStar(goal.star) : studio.moon(goal.phase);
}

function finishLesson(studio: Stargazer) {
  let out = answer(studio, studio.goal!);
  while (out === 'ok') out = answer(studio, studio.goal!);
  return out;
}

describe('stargazer rules (PANT-2849)', () => {
  it('Guided Light counts one to ten: a kite, a crown, a dipper and a bear', () => {
    expect(lessons.slice(0, LIGHT).map(l => [l.id, starCount(l)])).toEqual([['kite', 4], ['crown', 5], ['dipper', 7], ['bear', 10]]);
  });

  it('every lesson is answerable, its stars are in the sky and far enough apart to tap', () => {
    for (const lesson of lessons) {
      for (const g of lesson.goals) if (g.kind === 'star') expect(g.star).toBeLessThan(lesson.stars.length);
      for (const [i, a] of lesson.stars.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x).toBeLessThanOrEqual(SKY_W);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeLessThanOrEqual(SKY_H);
        // 18 sky units is well over a 72 px star at the smallest studio size.
        for (const b of lesson.stars.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${lesson.id}`).toBeGreaterThanOrEqual(18);
      }
    }
  });

  it('only the glowing star joins the line; the count goes up once per star', () => {
    const studio = new Stargazer();
    expect(studio.lesson?.id).toBe('kite');
    expect(studio.tapStar(2)).toBe(false);
    expect(studio.tapStar(99)).toBe(false);
    expect(studio.tapStar(0)).toBe('ok');
    expect(studio.counted).toBe(1);
    expect(studio.tapStar(1)).toBe('ok');
    expect(studio.lines).toEqual([[0, 1]]);
    studio.tapStar(2);
    studio.tapStar(3);
    expect(studio.counted).toBe(4);
    // Closing the kite back on the first star finishes it.
    expect(studio.tapStar(0)).toBe('lesson');
    expect(studio.lesson?.id).toBe('crown');
    expect(studio.lines).toEqual([]);
  });

  it('finishing Light opens free play; Deeper traces letters and shapes, then the moon grows', () => {
    const studio = new Stargazer();
    for (let i = 0; i < LIGHT - 1; i++) expect(finishLesson(studio)).toBe('lesson');
    expect(finishLesson(studio)).toBe('light');
    expect(studio.free).toBe(true);
    studio.toggle();
    expect(studio.lesson?.id).toBe('letter-m');
    for (const id of ['letter-m', 'triangle', 'letter-z', 'square']) {
      expect(studio.lesson?.id).toBe(id);
      expect(finishLesson(studio)).toBe('lesson');
    }
    expect(studio.lesson?.id).toBe('moon');
    expect(studio.moon('full')).toBe(false);
    expect(studio.tapStar(0)).toBe(false);
    expect(studio.moon('crescent')).toBe('ok');
    expect(studio.moon('half')).toBe('ok');
    expect(studio.moon('full')).toBe('all');
    expect(studio.free).toBe(true);
    expect(studio.step).toBe(0);
  });

  it('free play joins stars, places new ones, paints clouds and names a creature', () => {
    const studio = new Stargazer({ step: LIGHT });
    expect(studio.place(10, 10)).toBe(false);
    expect(studio.name('owl')).toBe(false);
    studio.toggle();
    expect(studio.tapStar(0)).toBe('ok');
    expect(studio.held).toBe(0);
    expect(studio.tapStar(1)).toBe('ok');
    expect(studio.lines).toEqual([[0, 1]]);
    // The same line twice, or a star joined to itself, adds nothing.
    studio.tapStar(1);
    studio.tapStar(0);
    studio.tapStar(2);
    studio.tapStar(2);
    expect(studio.lines).toEqual([[0, 1]]);
    // A held star joins a new star placed in the sky.
    studio.tapStar(3);
    expect(studio.place(500, -4)).toBe('ok');
    expect(studio.sky.stars).toEqual([{ x: SKY_W, y: 0 }]);
    expect(studio.lines.at(-1)).toEqual([3, SKY.length]);
    expect(studio.stars).toHaveLength(SKY.length + 1);
    expect(studio.paint(20, 30, 'teal')).toBe('ok');
    expect(studio.name('dragon')).toBe('ok');
    const save = studio.save();
    expect(save.sky).toMatchObject({ creature: 'dragon', nebulae: [{ x: 20, y: 30, color: 'teal' }] });
    studio.clear();
    expect(studio.sky).toEqual({ stars: [], lines: [], nebulae: [] });
  });

  it('the free sky is bounded', () => {
    const studio = new Stargazer();
    studio.toggle();
    for (let i = 0; i < MAX_STARS; i++) expect(studio.place(i * 10, 50)).toBe('ok');
    expect(studio.place(5, 5)).toBe(false);
    for (let i = 0; i < MAX_NEBULAE + 3; i++) studio.paint(i, i, 'pink');
    expect(studio.sky.nebulae).toHaveLength(MAX_NEBULAE);
    expect(studio.sky.nebulae[0].x).toBe(3);
    let joined = 0;
    for (let a = 0; a < studio.stars.length && joined < MAX_LINES + 5; a++) {
      for (let b = a + 1; b < studio.stars.length && joined < MAX_LINES + 5; b++, joined++) {
        studio.tapStar(a);
        studio.tapStar(b);
      }
    }
    expect(studio.lines).toHaveLength(MAX_LINES);
  });

  it('reads saves defensively', () => {
    expect(readStargazerSave(undefined)).toBeUndefined();
    expect(readStargazerSave({ step: 0 })).toBeUndefined();
    expect(readStargazerSave({ step: 99 })).toBeUndefined();
    expect(readStargazerSave({ step: 3 })).toEqual({ step: 3 });
    const sky = readSky({
      stars: [{ x: 1, y: 2 }, { x: 'a', y: 2 }, { x: Infinity, y: 0 }, { x: 999, y: -5 }],
      lines: [[0, 1], [0, 0], [0, 99], 'x', [SKY.length, 1]],
      nebulae: [{ x: 4, y: 4, color: 'plaid' }, { x: 5, y: 6, color: 'gold' }],
      creature: 'unicorn',
    });
    expect(sky).toEqual({ stars: [{ x: 1, y: 2 }, { x: SKY_W, y: 0 }], lines: [[0, 1], [SKY.length, 1]], nebulae: [{ x: 5, y: 6, color: 'gold' }] });
    expect(new Stargazer({ step: -1, sky: { stars: 'no' } as never }).step).toBe(0);
  });

  it('is kept per child, survives a reload and is wiped by a reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const studio = new Stargazer({ step: 2 });
    studio.toggle();
    studio.tapStar(0);
    studio.tapStar(1);
    studio.name('owl');
    p.setStargazer(studio.save());
    expect(new Progress(store).child.stargazer).toEqual({ step: 2, sky: { stars: [], lines: [[0, 1]], nebulae: [], creature: 'owl' } });
    p.selectChild(p.addChild('owl')!);
    expect(p.child.stargazer).toBeUndefined();
    p.setStargazer(new Stargazer().save());
    expect(p.child.stargazer).toBeUndefined();
    p.setStargazer(studio.save());
    p.reset();
    expect(new Progress(store).child.stargazer).toBeUndefined();
  });
});
