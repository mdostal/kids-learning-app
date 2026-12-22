import { describe, expect, it } from 'vitest';
import { ACTIVITY_BAR, ACTIVITY_NAME, HUD } from '../../src/core/layout';
import { allTutorialKinds, TUTORIALS, tutorialFor, type DemoKind, type TutorialSample } from '../../src/core/tutorials';
import { GAME_LIST } from '../../src/core/gameList';

describe('universal game tutorials', () => {
  it('requires an explicit sample for every game, without a family fallback', () => {
    expect(Object.keys(TUTORIALS).sort()).toEqual(Object.keys(GAME_LIST).sort());
    const prop: Record<DemoKind, keyof TutorialSample> = {
      'drag-match': 'match', 'spell-blocks': 'spell', 'tap-choice': 'choice', 'count-tap': 'count',
      'trace-stroke': 'trace', 'sort-bins': 'sort', 'pattern-next': 'pattern', 'build-place': 'build',
      'paint-tap': 'paints', 'memory-flip': 'memory', 'music-tap': 'notes', 'calm-breathe': 'breath',
      'hunt-find': 'hunt', 'picture-pair': 'pictures', holiday: 'board',
    };
    for (const kind of allTutorialKinds()) {
      const { demo, sample } = tutorialFor(kind);
      expect(sample[prop[demo]], kind).toBeDefined();
    }
  });

  it.each(['menorah', 'kinara', 'dreidel', 'latkes'] as const)('shows the %s board on its own tutorial', (kind) => {
    expect(tutorialFor(kind)).toMatchObject({ demo: 'holiday', sample: { board: kind } });
  });

  it('provides a complete 3-step animated tutorial for every game in GAME_LIST', () => {
    const kinds = allTutorialKinds();
    expect(kinds.length).toBe(Object.keys(GAME_LIST).length);
    expect(kinds.length).toBeGreaterThan(100);

    for (const kind of kinds) {
      const spec = tutorialFor(kind);
      expect(spec.kind).toBe(kind);
      expect(spec.title.length, `${kind} title`).toBeGreaterThan(0);
      expect(spec.summary.length, `${kind} summary`).toBeGreaterThan(0);
      expect(spec.steps).toHaveLength(3);
      for (const step of spec.steps) {
        expect(step.badge.length, `${kind} badge`).toBeGreaterThan(0);
        expect(step.caption.length, `${kind} caption`).toBeGreaterThan(8);
      }
      expect(spec.steps[2].caption.toLowerCase(), `${kind} final step mentions star`).toContain('star');
    }
  });

  it('gives picture-word the cat/dog drag-match sample and letter-tiles the C-A-T block sample', () => {
    const pw = tutorialFor('picture-word');
    expect(pw.demo).toBe('drag-match');
    expect(pw.sample.match?.map((m) => m.card)).toEqual(['cat', 'dog', 'sun']);
    expect(pw.steps[0].caption.toLowerCase()).toContain('cat');
    expect(pw.steps[1].caption.toLowerCase()).toContain('dog');

    const lt = tutorialFor('letter-tiles');
    expect(lt.demo).toBe('spell-blocks');
    expect(lt.sample.spell?.tokens).toEqual(['c', 'a', 't']);

    const ls = tutorialFor('letter-sounds');
    expect(ls.demo).toBe('tap-choice');
    expect(ls.sample.choice?.choices).toContain('m');
  });

  it('places the "?" help button clear of the name plate, top bar row, and grown-up lock', () => {
    const help = ACTIVITY_BAR.help;
    const helpRadius = 34;
    // Clear of normal and hub name plates (right edge = centre + maxWidth / 2 + border)
    const normalPlateRight = ACTIVITY_NAME.x + ACTIVITY_NAME.maxWidth / 2 + ACTIVITY_NAME.border;
    expect(help.x - helpRadius).toBeGreaterThan(normalPlateRight);
    // Clear of grown-up padlock (left edge ~ 1010 - 34 = 976)
    expect(help.x + helpRadius).toBeLessThan(HUD.grownUp.x - 34);
    // Clear of the y=178 top bar row (top edge ~ 178 - 44 = 134)
    expect(help.y + helpRadius).toBeLessThan(ACTIVITY_BAR.close.y - 44);
  });
});
