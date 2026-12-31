import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  FieldJournal, LIGHT, PAGES, SIZE_SLOTS, SLOTS, answers, described, goalFind, lessons, readJournalSave, readPages, seasonLeaf, treeOf,
  type Goal, type Outcome,
} from '../../src/core/lantern/fieldJournal';

/** Answer one goal the way a child tapping the glowing thing would. */
function answer(journal: FieldJournal, goal: Goal): Outcome {
  if (goal.kind === 'tree') {
    const find = goal.find;
    return journal.tree(treeOf[find]!);
  }
  const tray = journal.lesson!.tray;
  const i = tray.findIndex((f, at) => !journal.used.has(at) && answers(goal, f));
  return journal.pick(i);
}

function finishLesson(journal: FieldJournal) {
  let out = answer(journal, journal.goal!);
  while (out === 'ok') out = answer(journal, journal.goal!);
  return out;
}

describe('nature rubbing field journal rules (PANT-2850)', () => {
  it('every word describes at least one find on the tray, and every tray find answers one word', () => {
    const tray = lessons[0].tray.map(f => f.find);
    for (const list of Object.values(described)) expect(list.some(f => tray.includes(f))).toBe(true);
    for (const find of tray) expect(Object.values(described).some(list => list.includes(find))).toBe(true);
  });

  it('names leaf edges and textures: a wrong find does nothing, the right one is rubbed onto the page', () => {
    const journal = new FieldJournal();
    expect(journal.lesson?.id).toBe('words');
    expect(journal.goal).toEqual({ kind: 'word', word: 'lobed' });
    const tray = journal.lesson!.tray;
    expect(journal.pick(tray.findIndex(f => f.find === 'pine'))).toBe(false);
    expect(journal.sheet.slots.some(Boolean)).toBe(false);
    expect(journal.pick(tray.findIndex(f => f.find === 'oak'))).toBe('ok');
    expect(journal.sheet.slots[0]?.find).toBe('oak');
    // A find already rubbed cannot be picked twice.
    expect(journal.pick(tray.findIndex(f => f.find === 'oak'))).toBe(false);
    expect(finishLesson(journal)).toBe('lesson');
    expect(journal.lesson?.id).toBe('trees');
    expect(journal.sheet.slots.some(Boolean)).toBe(false);
  });

  it('smooth and rough each take either of their finds', () => {
    const journal = new FieldJournal();
    const tray = journal.lesson!.tray;
    for (let i = 0; i < 3; i++) answer(journal, journal.goal!);
    expect(journal.goal).toEqual({ kind: 'word', word: 'smooth' });
    expect(journal.pick(tray.findIndex(f => f.find === 'bark'))).toBe(false);
    expect(journal.pick(tray.findIndex(f => f.find === 'feather'))).toBe('ok');
    expect(journal.pick(tray.findIndex(f => f.find === 'pinecone'))).toBe('lesson');
  });

  it('sorts finds by tree: a pinecone goes to the pine; finishing opens free play', () => {
    const journal = new FieldJournal({ step: 1 });
    expect(journal.goal).toEqual({ kind: 'tree', find: 'oak' });
    expect(goalFind(journal.lesson, journal.goal)).toBe(journal.lesson!.tray.findIndex(f => f.find === 'oak'));
    expect(journal.tree('pine')).toBe(false);
    expect(journal.tree('oak')).toBe('ok');
    expect(journal.used.has(goalFind(lessons[1], { kind: 'tree', find: 'oak' })!)).toBe(true);
    expect(journal.tree('pine')).toBe('ok');
    expect(journal.tree('pine')).toBe(false);
    expect(journal.tree('birch')).toBe('ok');
    expect(journal.goal).toEqual({ kind: 'tree', find: 'pinecone' });
    expect(journal.tree('pine')).toBe('ok');
    expect(journal.tree('dogwood')).toBe('light');
    expect(journal.step).toBe(LIGHT);
    expect(journal.free).toBe(true);
  });

  it('matches the oak leaf to each season by its color and size', () => {
    const journal = new FieldJournal({ step: 2 });
    expect(journal.lesson?.id).toBe('seasons');
    const tray = journal.lesson!.tray;
    // Every season's leaf is on the tray exactly once.
    for (const [, leaf] of Object.entries(seasonLeaf)) {
      expect(tray.filter(f => f.crayon === leaf.crayon && f.size === leaf.size)).toHaveLength(1);
    }
    expect(journal.goal).toEqual({ kind: 'season', season: 'autumn' });
    expect(journal.pick(tray.findIndex(f => f.crayon === 'green'))).toBe(false);
    expect(finishLesson(journal)).toBe('lesson');
    expect(journal.lesson?.id).toBe('sizes');
  });

  it('lays out a page from the smallest leaf to the biggest', () => {
    const journal = new FieldJournal({ step: 3 });
    const tray = journal.lesson!.tray;
    // The smallest is never first on the tray, so a child who taps the first leaf hears the cue again.
    expect(tray[0].size).not.toBe(1);
    expect(journal.pick(0)).toBe(false);
    const sizes: number[] = [];
    let out: Outcome = 'ok';
    while (out === 'ok') {
      const goal = journal.goal!;
      if (goal.kind !== 'size') throw new Error('size lesson');
      const i = tray.findIndex(f => f.size === goal.size);
      out = journal.pick(i);
      if (out === 'ok') sizes.push(journal.sheet.slots[goal.slot]!.size);
    }
    expect(sizes).toEqual([1, 2, 3]);
    expect(out).toBe('all');
    expect(SIZE_SLOTS.every(s => s < SLOTS)).toBe(true);
    expect(journal.step).toBe(0);
    expect(journal.free).toBe(true);
  });

  it('free play rubs any find in any crayon, keeps stamps under a new rubbing, washes and turns pages', () => {
    const journal = new FieldJournal({ step: 2 });
    expect(journal.rub(0, 'feather', 'blue')).toBe(false);
    journal.toggle();
    expect(journal.rub(0, 'feather', 'blue')).toBe('ok');
    expect(journal.stamp(1, 'snail')).toBe(false);
    expect(journal.stamp(0, 'snail')).toBe('ok');
    expect(journal.rub(0, 'bark', 'brown')).toBe('ok');
    expect(journal.sheet.slots[0]).toEqual({ find: 'bark', crayon: 'brown', size: 3, stamp: 'snail' });
    expect(journal.stamp(0, null)).toBe('ok');
    expect(journal.sheet.slots[0]?.stamp).toBeUndefined();
    expect(journal.rub(SLOTS, 'oak', 'red')).toBe(false);
    expect(journal.wash('moss')).toBe('ok');
    expect(journal.sheet.wash).toBe('moss');
    for (let i = 1; i < PAGES; i++) expect(journal.turn()).toBe('ok');
    expect(journal.page).toBe(PAGES - 1);
    expect(journal.sheet.wash).toBe('cream');
    journal.turn();
    expect(journal.page).toBe(0);
    expect(journal.sheet.wash).toBe('moss');
    journal.clear();
    expect(journal.sheet.slots.some(Boolean)).toBe(false);
    expect(journal.sheet.wash).toBe('cream');
  });

  it('saves and restores the lesson, the journal and the open page', () => {
    const journal = new FieldJournal({ step: 2 });
    journal.toggle();
    journal.turn();
    journal.rub(3, 'pinecone', 'orange', 2);
    journal.wash('peach');
    const saved = readJournalSave(JSON.parse(JSON.stringify(journal.save())));
    expect(saved).toEqual({ step: 2, page: 1, pages: expect.any(Array) });
    const back = new FieldJournal(saved);
    back.toggle();
    expect(back.page).toBe(1);
    expect(back.sheet.wash).toBe('peach');
    expect(back.sheet.slots[3]).toEqual({ find: 'pinecone', crayon: 'orange', size: 2 });
    // The save is a copy: rubbing more does not touch it.
    back.rub(0, 'oak', 'red');
    expect(saved?.pages?.[1].slots[0]).toBeNull();
  });

  it('reads a damaged save safely and keeps nothing worth nothing', () => {
    expect(readJournalSave(undefined)).toBeUndefined();
    expect(readJournalSave({ step: 0 })).toBeUndefined();
    expect(readJournalSave({ step: 99, page: -1, pages: 'x' })).toBeUndefined();
    const pages = readPages([{ wash: 'neon', slots: [{ find: 'oak', crayon: 'red', size: 42, stamp: 'dragon' }, { find: 'rock' }, ...Array(50).fill(null)] }, 7, null, {}, {}, {}]);
    expect(pages).toHaveLength(PAGES);
    expect(pages[0].wash).toBe('cream');
    expect(pages[0].slots).toHaveLength(SLOTS);
    expect(pages[0].slots[0]).toEqual({ find: 'oak', crayon: 'red', size: 3 });
    expect(pages[0].slots[1]).toBeNull();
    expect(new FieldJournal({ step: 1.5 } as never).step).toBe(0);
  });
});

describe('field journal progress (PANT-2850)', () => {
  it('keeps the journal per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const journal = new FieldJournal({ step: 2 });
    journal.free = true;
    journal.rub(0, 'oak', 'red');
    p.setJournal(journal.save());
    expect(new Progress(store).child.journal?.pages?.[0].slots[0]?.crayon).toBe('red');
    expect(new Progress(store).child.journal?.step).toBe(2);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.journal).toBeUndefined();
    p.setJournal(new FieldJournal().save());
    expect(p.child.journal).toBeUndefined();
    p.setJournal(journal.save());
    p.reset();
    expect(new Progress(store).child.journal).toBeUndefined();
  });
});
