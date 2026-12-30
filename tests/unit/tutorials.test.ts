import { describe, expect, it } from 'vitest';
import { ACTIVITY_BAR, ACTIVITY_NAME, ACTIVITY_PANEL, HUD, MIN_TOUCH_TARGET } from '../../src/core/layout';
import {
  allTutorialKinds,
  DEMO_KINDS,
  DEMO_SAMPLE,
  firstTimeTutorialsOn,
  TEST_TUTORIALS_GLOBAL,
  TUTORIAL_CARD,
  TUTORIALS,
  tutorialDots,
  tutorialFor,
  tutorialsOf,
} from '../../src/core/tutorials';
import { GAME_LIST } from '../../src/core/gameList';
import type { ActivityKind } from '../../src/core/worlds';
import { STICKER_TEX } from '../../src/scenes/stickers';
import { Tex } from '../../src/scenes/textures';

/** The games played by walking the guide to a thing (CollectView, the scavenger list and the treasure map). */
const WALKING_GAMES: readonly ActivityKind[] = [
  'leaf-sort', 'shell-sort', 'tide-pool-count', 'color-hunt', 'firefly-numbers', 'ornament-hunt', 'wreath-walk', 'gelt-hunt',
  'dreidel-letters', 'harvest-walk', 'corn-for-each', 'letter-leaves', 'shape-walk', 'rhyme-basket', 'first-sound-hunt',
  'season-sort', 'scavenger-list', 'treasure-map',
];

/** Every sample of every game: its own and its level variants. */
const everySample = () => allTutorialKinds().flatMap((kind) => tutorialsOf(kind));

describe('universal game tutorials', () => {
  it('requires an explicit sample for every game, without a family fallback', () => {
    expect(Object.keys(TUTORIALS).sort()).toEqual(Object.keys(GAME_LIST).sort());
    expect(Object.keys(DEMO_SAMPLE).sort()).toEqual([...DEMO_KINDS].sort());
    for (const { kind, demo, sample } of everySample()) expect(sample[DEMO_SAMPLE[demo]], kind).toBeDefined();
  });

  it.each(['menorah', 'kinara', 'dreidel', 'latkes'] as const)('shows the %s board on its own tutorial', (kind) => {
    expect(tutorialFor(kind)).toMatchObject({ demo: 'holiday', sample: { board: kind } });
  });

  it('provides a complete animated tutorial for every game in GAME_LIST: two steps and the star, and one step more where a game has a help button of its own to show', () => {
    const kinds = allTutorialKinds();
    expect(kinds.length).toBe(Object.keys(GAME_LIST).length);
    expect(kinds.length).toBeGreaterThan(100);

    for (const spec of everySample()) {
      const { kind } = spec;
      expect(spec.title.length, `${kind} title`).toBeGreaterThan(0);
      expect(spec.summary.length, `${kind} summary`).toBeGreaterThan(0);
      // The jigsaw's framed picture is a button nothing else explains: its card has a step for it.
      expect(spec.steps, kind).toHaveLength(kind === 'jigsaw' ? 4 : 3);
      expect(spec.steps.map((s) => s.badge), kind).toEqual(kind === 'jigsaw' ? ['Step 1', 'Step 2', 'Step 3', 'Star!'] : ['Step 1', 'Step 2', 'Star!']);
      for (const step of spec.steps) {
        expect(step.badge.length, `${kind} badge`).toBeGreaterThan(0);
        expect(step.caption.length, `${kind} caption`).toBeGreaterThan(8);
        // Three lines of the card at most (about 48 letters a line).
        expect(step.caption.length, `${kind} caption fits: ${step.caption}`).toBeLessThanOrEqual(100);
      }
      expect(spec.steps[spec.steps.length - 1].caption.toLowerCase(), `${kind} final step mentions star`).toContain('star');
    }
  });

  it("the jigsaw's card has a step for the framed picture, while the board still has a hole in it: press it to see the finished picture", () => {
    const steps = tutorialFor('jigsaw').steps;
    expect(steps[0].caption).toMatch(/tap a puzzle piece/i);
    expect(steps[1].caption).toMatch(/press the little framed picture/i);
    expect(steps[1].caption).toMatch(/whole picture/i);
    expect(steps[2].caption).toMatch(/drag/i);
    for (const step of steps.slice(0, 3)) expect(step.caption).not.toMatch(/star/i);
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

// Founder, 2026-12-22: "the example is how to play the game, not a simplified version".
describe('a sample shows the real way to play', () => {
  it.each(WALKING_GAMES)('%s: the guide walks, on every level', (kind) => {
    for (const spec of tutorialsOf(kind)) {
      expect(spec.demo, kind).toBe('walk');
      const walk = spec.sample.walk!;
      expect(walk.things.length).toBeGreaterThanOrEqual(2);
      expect(walk.bins.length).toBeGreaterThanOrEqual(1);
      for (const thing of walk.things) expect(thing.bin, `${kind}: a thing's basket is there`).toBeLessThan(walk.bins.length);
      // The words say the guide does the walking (the child may have picked any guide, so no name).
      expect(spec.steps.map((s) => s.caption).join(' '), kind).toMatch(/your guide walks/i);
    }
  });

  it('leaf sort: tap a leaf, the guide carries it, then tap its basket', () => {
    const spec = tutorialFor('leaf-sort');
    expect(spec.demo).toBe('walk');
    expect(spec.sample.walk).toMatchObject({ style: 'carry', ground: 'grass' });
    // Real leaves and the real leaf baskets, the wanted leaf shown beside each, as in the game.
    expect(spec.sample.walk!.things[0].art).toMatchObject({ art: 'leaf' });
    expect(spec.sample.walk!.bins).toHaveLength(2);
    for (const bin of spec.sample.walk!.bins) expect(bin).toMatchObject({ holder: { art: 'tex', key: Tex.LeafBasket }, cue: { art: 'leaf', color: 'cream' }, beside: true });
    expect(spec.steps[0].caption).toBe('Tap a leaf. Your guide walks over and picks it up.');
    expect(spec.steps[1].caption).toBe('Now tap the basket with the same leaf shape.');
    // Level 3 sorts by color too: its baskets show colored leaves and its words say so.
    const third = tutorialFor('leaf-sort', 2);
    expect(third.steps[1].caption).toContain('color');
    expect(third.sample.walk!.bins.map((b) => b.cue)).toEqual([expect.objectContaining({ color: 'green' }), expect.objectContaining({ color: 'orange' })]);
  });

  it('a level played another way has its own sample, and the others share the game\'s', () => {
    // The harvest walk collects on level 1 and carries to a basket from level 2 on.
    expect(tutorialFor('harvest-walk', 0).sample.walk?.style).toBe('collect');
    expect(tutorialFor('harvest-walk', 1).sample.walk?.style).toBe('carry');
    expect(tutorialFor('harvest-walk', 2).sample.walk?.style).toBe('carry');
    // The color hunt is the other way round.
    expect(tutorialFor('color-hunt').sample.walk?.style).toBe('collect');
    expect(tutorialFor('color-hunt', 2).sample.walk?.style).toBe('carry');
    // No variant: the same sample at any level.
    expect(tutorialFor('count', 2)).toBe(tutorialFor('count'));
    expect(tutorialFor('leaf-sort', 1)).toBe(tutorialFor('leaf-sort'));
    expect(tutorialsOf('leaf-sort')).toHaveLength(2);
  });

  it('never shows a drag where the game is tapped', () => {
    // Christmas: the ornament and the present are tapped (they were shown dragged).
    expect(tutorialFor('decorate')).toMatchObject({ demo: 'holiday', sample: { board: 'tree' } });
    expect(tutorialFor('presents')).toMatchObject({ demo: 'holiday', sample: { board: 'presents' } });
    // Kwanzaa: the next bead is tapped.
    expect(tutorialFor('pattern').sample.pattern).toMatchObject({ tap: true, kwanzaa: true });
    // These spell by tapping a key, a wheel letter or a word.
    for (const kind of ['spelling-bee', 'letter-wheel', 'sentence-builder', 'order-numbers'] as const) expect(tutorialFor(kind).sample.spell?.style, kind).toBe('tap');
    // Counting by eye: only the number is tapped.
    for (const kind of ['count', 'harvest', 'hop-in', 'fly-away'] as const) expect(tutorialFor(kind).sample.count?.touch, kind).toBe(false);
    // Sliding games slide; the maker games tap the tray, then the scene.
    for (const kind of ['slide-sled', 'read-reveal'] as const) expect(tutorialFor(kind).demo, kind).toBe('slide-word');
    for (const kind of ['trim-tree', 'gingerbread', 'hanukkah-window', 'kwanzaa-table', 'snow-friend', 'sticker-scene', 'season-tree', 'build-house', 'my-room'] as const) {
      expect(tutorialFor(kind).demo, kind).toBe('build-place');
      expect(tutorialFor(kind).sample.build?.scene, kind).toMatchObject({ art: 'stage' });
    }
  });

  it('uses only pictures the game has loaded, and no emoji', () => {
    const known = new Set<string>([...(Object.values(Tex) as string[]), ...Object.keys(STICKER_TEX)]);
    const missing: string[] = [];
    const look = (node: unknown, path: string): void => {
      if (!node || typeof node !== 'object') return;
      for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        const here = `${path}.${key}`;
        const isKey = key === 'key' || key === 'rider' || /Art$/.test(key) || (key === 'picture' && path.endsWith('.slide')) || (key === 'picture' && path.endsWith('.drum'));
        if (typeof value === 'string' && isKey && !known.has(value)) missing.push(`${here}=${value}`);
        if (Array.isArray(value) && (key === 'choiceArt' || key === 'pictures')) for (const v of value) if (typeof v === 'string' && !known.has(v)) missing.push(`${here}=${v}`);
        look(value, here);
      }
    };
    for (const kind of allTutorialKinds()) look(TUTORIALS[kind], kind);
    expect(missing).toEqual([]);
    // Original art only: nothing here may fall back to a device's emoji font.
    expect(JSON.stringify(TUTORIALS)).not.toMatch(/\p{Emoji_Presentation}/u);
  });

  it('says "your guide", never one guide\'s name', () => {
    for (const spec of everySample()) for (const step of spec.steps) expect(step.caption, spec.kind).not.toMatch(/nubbin/i);
  });
});

describe('the card and its controls', () => {
  const c = TUTORIAL_CARD.controls;
  const card = { left: TUTORIAL_CARD.x - TUTORIAL_CARD.width / 2, right: TUTORIAL_CARD.x + TUTORIAL_CARD.width / 2, top: TUTORIAL_CARD.top, bottom: TUTORIAL_CARD.top + TUTORIAL_CARD.height };
  const boxes = [
    { name: 'prev', x: c.prev.x, w: c.size },
    { name: 'next', x: c.next.x, w: c.size },
    { name: 'again', x: c.again.x, w: c.again.width },
    { name: 'play', x: c.play.x, w: c.play.width },
  ];

  it('every control is a big touch target, on the card, clear of its neighbours', () => {
    expect(c.size).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    for (const b of boxes) {
      expect(b.w, b.name).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(b.x - b.w / 2, b.name).toBeGreaterThanOrEqual(card.left + 12);
      expect(b.x + b.w / 2, b.name).toBeLessThanOrEqual(card.right - 12);
    }
    const sorted = [...boxes].sort((a, b) => a.x - b.x);
    // The step dots sit between the two arrows, three of them or four, clear of each other (a dot is
    // 9 px round and the step it shows a quarter bigger).
    expect(tutorialDots(3)).toEqual([...c.dots]);
    for (const count of [3, 4]) {
      const dots = tutorialDots(count);
      expect(dots).toHaveLength(count);
      for (const dot of dots) {
        expect(dot - 12, `${count} dots`).toBeGreaterThan(c.prev.x + c.size / 2);
        expect(dot + 12, `${count} dots`).toBeLessThan(c.next.x - c.size / 2);
      }
      for (let i = 1; i < dots.length; i++) expect(dots[i] - dots[i - 1], `${count} dots`).toBeGreaterThanOrEqual(24);
      expect((dots[0] + dots[count - 1]) / 2, `${count} dots`).toBe(c.dots[1]);
    }
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i - 1].name === 'prev') continue;
      expect(sorted[i].x - sorted[i].w / 2, `${sorted[i - 1].name} | ${sorted[i].name}`).toBeGreaterThanOrEqual(sorted[i - 1].x + sorted[i - 1].w / 2 + 8);
    }
    expect(c.y + c.size / 2).toBeLessThanOrEqual(card.bottom - 12);
    // The way out is the biggest thing on the row.
    expect(c.play.width).toBeGreaterThan(c.again.width);
  });

  it('the card sits inside the game panel, with the stage and the words above the controls', () => {
    expect(card.top).toBeGreaterThan(ACTIVITY_PANEL.y);
    expect(card.bottom).toBeLessThan(ACTIVITY_PANEL.y + ACTIVITY_PANEL.height);
    const stageBottom = TUTORIAL_CARD.stage.y + TUTORIAL_CARD.stage.height / 2;
    // Three lines of words (about 80 px) fit between the stage and the controls.
    expect(TUTORIAL_CARD.captionY - 40).toBeGreaterThanOrEqual(stageBottom);
    expect(TUTORIAL_CARD.captionY + 40).toBeLessThanOrEqual(c.y - c.size / 2);
  });

  it('the game\'s close button is beside the card, never under a control', () => {
    // A tap on the X while the card is up lands on the shield beside the card: it closes the instructions only.
    expect(ACTIVITY_BAR.close.x - 44).toBeGreaterThan(card.right + 10);
    expect(ACTIVITY_BAR.close.y + 44).toBeLessThan(card.top);
  });

  it('the controls are where the browser specs tap them (tests/e2e/tutorials.spec.ts, layout.spec.ts)', () => {
    expect(c).toMatchObject({ y: 712, prev: { x: 311 }, next: { x: 481 }, again: { x: 601 }, play: { x: 795 } });
    expect(TUTORIAL_CARD.stage).toMatchObject({ y: 434 });
    expect(TUTORIAL_CARD.x).toBe(590);
  });

  it('first-time instructions are on unless a browser spec turned them off', () => {
    expect(firstTimeTutorialsOn(undefined)).toBe(true);
    expect(firstTimeTutorialsOn('on')).toBe(true);
    expect(firstTimeTutorialsOn('off')).toBe(false);
    expect(TEST_TUTORIALS_GLOBAL).toBe('__klaTestTutorials');
  });
});
