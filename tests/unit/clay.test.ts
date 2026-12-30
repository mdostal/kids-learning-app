import { describe, expect, it } from 'vitest';
import { ClayHut, GLAZE_GOALS, RIM, SHAPE_GOALS, SHELF, lump, parseClay, patternAt, potName } from '../../src/core/lantern/clay';

/** Play Guided Light through: shape each silhouette and fire it. */
function playShapes(hut: ClayHut) {
  for (const goal of SHAPE_GOALS) {
    expect(hut.cue).toBe(goal.cue);
    expect(hut.shape(goal.form)).toBe(goal.handle ? 'changed' : 'good');
    if (goal.handle) expect(hut.toggle('handle')).toBe(goal.spout ? 'changed' : 'good');
    if (goal.spout) expect(hut.toggle('spout')).toBe('good');
    expect(hut.cue).toBe('kiln');
    expect(hut.fire()).toBe('good');
  }
}

/** Play Guided Deeper through: a glaze from each family, the border, then the kiln. */
function playGlazes(hut: ClayHut) {
  const pick = { blue: 'navy', warm: 'orange', green: 'teal' } as const;
  for (const goal of GLAZE_GOALS) {
    expect(hut.cue).toBe(goal.cue);
    expect(hut.paint(pick[goal.family])).toBe('good');
    for (let i = goal.given; i < RIM; i++) expect(hut.stamp(patternAt(goal.unit, i))).toBe('good');
    expect(hut.fire()).toBe('good');
  }
}

describe('the clay hut rules', () => {
  it('names pieces by their shape', () => {
    expect(potName({ form: 'tall', handle: false, spout: false })).toBe('vase');
    expect(potName({ form: 'wide', handle: false, spout: false })).toBe('bowl');
    expect(potName({ form: 'tall', handle: true, spout: false })).toBe('mug');
    expect(potName({ form: 'round', handle: true, spout: true })).toBe('teapot');
    expect(potName({ form: 'snail', handle: false, spout: false })).toBe('snail');
  });

  it('Guided Light: a wrong shape only changes the clay; the right one asks for the kiln', () => {
    const hut = new ClayHut();
    expect(hut.cue).toBe('tall');
    expect(hut.outline?.form).toBe('tall');
    expect(hut.shape('wide')).toBe('changed');
    expect(hut.cue).toBe('tall');
    expect(hut.fire()).toBe('wrong');
    expect(hut.shape('tall')).toBe('good');
    expect(hut.fire()).toBe('good');
    expect(hut.fired?.form).toBe('tall');
    expect(hut.pot.form).toBe('lump');
    expect(hut.cue).toBe('wide');
  });

  it('an extra handle must come off again before the silhouette matches', () => {
    const hut = new ClayHut();
    hut.shape('tall');
    expect(hut.toggle('handle')).toBe('changed');
    expect(hut.phase).toBe('shape');
    expect(hut.toggle('handle')).toBe('good');
    expect(hut.phase).toBe('fire');
  });

  it('a figurine drops its handle, spout and border', () => {
    const hut = new ClayHut({ done: 2, shelf: [] });
    hut.shape('round');
    hut.toggle('handle');
    hut.stamp('leaf');
    hut.shape('snail');
    expect(hut.pot).toMatchObject({ form: 'snail', handle: false, spout: false });
    expect(hut.pot.rim.every((s) => s === null)).toBe(true);
    expect(hut.toggle('spout')).toBe('wrong');
    expect(hut.stamp('leaf')).toBe('wrong');
  });

  it('plays both lessons, then opens free play', () => {
    const hut = new ClayHut();
    playShapes(hut);
    expect(hut.finished).toBe(true);
    hut.next();
    expect(hut.done).toBe(1);
    expect(hut.level).toBe(1);
    expect(hut.pot.form).toBe('wide');
    playGlazes(hut);
    hut.next();
    expect(hut.done).toBe(2);
    expect(hut.free).toBe(true);
    expect(hut.cue).toBe('free');
    expect(hut.shelf.length).toBe(SHAPE_GOALS.length + GLAZE_GOALS.length);
  });

  it('Guided Deeper: only the family glaze counts, and only the next stamp of the pattern', () => {
    const hut = new ClayHut({ done: 1, shelf: [] });
    expect(hut.cue).toBe('blue');
    expect(hut.shape('tall')).toBe('wrong');
    expect(hut.paint('red')).toBe('wrong');
    expect(hut.paint('rainbow')).toBe('wrong');
    expect(hut.stamp('leaf')).toBe('wrong');
    expect(hut.paint('blue')).toBe('good');
    expect(hut.cue).toBe('border');
    expect(hut.stampGoal).toEqual({ at: 4, stamp: 'leaf' });
    expect(hut.stamp('flower')).toBe('wrong');
    expect(hut.stamp('leaf', 6)).toBe('wrong');
    expect(hut.stamp('leaf', 4)).toBe('good');
    expect(hut.stampGoal).toEqual({ at: 5, stamp: 'flower' });
    expect(hut.fire()).toBe('wrong');
  });

  it('a guided restart begins the lesson again; the three-stamp border repeats leaf, shell, star', () => {
    const hut = new ClayHut({ done: 1, shelf: [] });
    hut.step = 2;
    hut.switchMode();
    hut.switchMode();
    expect(hut.step).toBe(0);
    const deeper = new ClayHut({ done: 1, shelf: [] });
    deeper.step = 2;
    expect(deeper.paint('green')).toBe('good');
    expect(deeper.cue).toBe('border3');
    const all = new ClayHut({ done: 1, shelf: [] });
    playGlazes(all);
    expect(all.shelf.at(-1)?.rim).toEqual(['leaf', 'shell', 'star', 'leaf', 'shell', 'star', 'leaf', 'shell']);
  });

  it('free play: glaze anything, stamp any rim place, squish back to a lump', () => {
    const hut = new ClayHut({ done: 2, shelf: [] });
    expect(hut.paint('rainbow')).toBe('wrong');
    hut.shape('wide');
    expect(hut.paint('rainbow')).toBe('changed');
    expect(hut.stamp('star', 5)).toBe('changed');
    expect(hut.pot.rim[5]).toBe('star');
    expect(hut.stamp('star', 5)).toBe('changed');
    expect(hut.pot.rim[5]).toBe(null);
    expect(hut.stamp('leaf')).toBe('changed');
    expect(hut.pot.rim[0]).toBe('leaf');
    expect(hut.squish()).toBe(true);
    expect(hut.pot).toEqual(lump());
    expect(new ClayHut().squish()).toBe(false);
  });

  it('keeps the shelf bounded, oldest first', () => {
    const hut = new ClayHut({ done: 2, shelf: [] });
    for (let i = 0; i < SHELF + 3; i++) {
      hut.shape(i % 2 ? 'tall' : 'wide');
      hut.fire();
    }
    expect(hut.shelf.length).toBe(SHELF);
    expect(hut.shelf[0].form).toBe('tall');
  });

  it('switching to guided and back never loses the shelf', () => {
    const hut = new ClayHut({ done: 2, shelf: [] });
    hut.shape('flat');
    hut.fire();
    hut.switchMode();
    expect(hut.free).toBe(false);
    expect(hut.level).toBe(0);
    hut.switchMode();
    expect(hut.free).toBe(true);
    expect(hut.shelf.length).toBe(1);
  });

  it('parses saves defensively', () => {
    expect(parseClay(undefined)).toBeUndefined();
    expect(parseClay({ done: 0, shelf: [] })).toBeUndefined();
    expect(parseClay({ done: 7, shelf: 'x' })).toBeUndefined();
    const save = parseClay({
      done: 2,
      shelf: [
        { form: 'snail', handle: true, glaze: 'pink', rim: ['leaf'] },
        { form: 'flat', spout: true, handle: true, glaze: 'nope', rim: ['star', 'bad', 'leaf', 1, 'shell', 'star', 'leaf', 'leaf', 'leaf', 'leaf'] },
        { form: 'cube' },
        null,
      ],
    });
    expect(save?.done).toBe(2);
    expect(save?.shelf).toEqual([
      { form: 'snail', handle: false, spout: false, glaze: 'pink', rim: Array(RIM).fill(null) },
      { form: 'flat', handle: true, spout: false, rim: ['star', null, 'leaf', null, 'shell', 'star', 'leaf', 'leaf'] },
    ]);
    const many = parseClay({ done: 1, shelf: Array.from({ length: 40 }, () => ({ form: 'tall' })) });
    expect(many?.shelf.length).toBe(SHELF);
  });
});
