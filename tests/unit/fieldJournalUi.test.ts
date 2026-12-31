// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openFieldJournal } from '../../src/ui/fieldJournal';
import { lessons, type JournalSave } from '../../src/core/lantern/fieldJournal';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech and saving are recorded; lines end at once; no motion (calm). */
function open(save?: JournalSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: JournalSave[] = [];
  const svc = {
    progress: { child: { calm: true, journal: save }, setJournal: (s: JournalSave) => saves.push(s) },
    lines: { say: (id: string) => (said.push(id), false), setSlot: () => {}, stop: () => {}, onSpeak: () => () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openFieldJournal(svc, resume);
  const dialog = document.querySelector('dialog.journal') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const slot = (i: number) => button(`spot ${i + 1}`);
  return { dialog, button, slot, said, saves, resume, dismiss };
}

afterEach(() => document.body.replaceChildren());

describe('the field journal dialog (PANT-2850)', () => {
  it('names edges and textures: a wrong find repeats the cue, the right one is rubbed in and greyed out', () => {
    const { button, slot, said, saves, dialog } = open();
    expect(dialog.dataset.lesson).toBe('words');
    expect(said).toEqual(['journal.word-lobed']);
    button('pine').click();
    expect(said.at(-1)).toBe('journal.word-lobed');
    button('oak').click();
    expect(said.slice(-2)).toEqual(['journal.rubbed', 'journal.word-toothed']);
    expect(slot(0).dataset.find).toBe('oak');
    expect(button('oak').disabled).toBe(true);
    for (const f of ['birch', 'pine', 'feather', 'bark']) button(f).click();
    expect(said.slice(-2)).toEqual(['journal.page', 'journal.tree']);
    expect(dialog.dataset.lesson).toBe('trees');
    expect(saves.at(-1)?.step).toBe(1);
  });

  it('sorts by tree: the glowing find goes to its tree; finishing opens free play', () => {
    const { button, said, dialog } = open({ step: 1 });
    expect(said).toEqual(['journal.tree']);
    expect(button('oak').classList.contains('hint')).toBe(true);
    expect(button('pine tree').hidden).toBe(false);
    // Tapping a find while sorting only repeats the cue.
    button('oak').click();
    expect(said.at(-1)).toBe('journal.tree');
    button('pine tree').click();
    expect(said.at(-1)).toBe('journal.tree');
    for (const t of ['oak', 'pine', 'birch', 'pine', 'dogwood']) button(t + ' tree').click();
    expect(said.at(-1)).toBe('journal.light');
    expect(dialog.dataset.lesson).toBe('free');
    button('Guided play').click();
    expect(dialog.dataset.lesson).toBe('seasons');
    expect(said.at(-1)).toBe('journal.season-autumn');
    expect(button('pine tree').hidden).toBe(true);
  });

  it('help wiggles the leaf for the season', () => {
    const { button, said } = open({ step: 2 });
    button('Help').click();
    expect(said.at(-1)).toBe('journal.help');
    const hinted = lessons[2].tray.findIndex(f => f.crayon === 'red');
    expect(button(`leaf ${hinted + 1}`).classList.contains('hint')).toBe(true);
  });

  it('the size lesson glows the next spot, smallest leaf first', () => {
    const sizes = open({ step: 3 });
    expect(sizes.said.at(-1)).toBe('journal.size');
    expect(sizes.slot(0).classList.contains('hint')).toBe(true);
    const smallest = lessons[3].tray.findIndex(f => f.size === 1);
    sizes.button(`leaf ${smallest + 1}`).click();
    expect(sizes.slot(0).dataset.find).toBe('oak');
    expect(sizes.slot(1).classList.contains('hint')).toBe(true);
  });

  it('free play rubs a find in a crayon, stamps it, washes, turns the page and clears', () => {
    const { button, slot, said, saves, resume, dismiss, dialog } = open({ step: 2 });
    button('Free play').click();
    expect(said.at(-1)).toBe('journal.free');
    slot(2).click();
    expect(said.at(-1)).toBe('journal.first');
    button('feather').click();
    expect(said.at(-1)).toBe('journal.pick-find');
    button('blue').click();
    slot(2).click();
    expect(slot(2).dataset.find).toBe('feather');
    button('snail').click();
    slot(2).click();
    expect(slot(2).querySelector('.stamped')).not.toBeNull();
    expect(saves.at(-1)?.pages?.[0].slots[2]).toEqual({ find: 'feather', crayon: 'blue', size: 3, stamp: 'snail' });
    button('Wash').click();
    expect(said.at(-1)).toBe('journal.wash');
    expect(saves.at(-1)?.pages?.[0].wash).toBe('sky');
    button('Turn page').click();
    expect(said.at(-1)).toBe('journal.turn');
    expect(dialog.querySelector<HTMLElement>('.sheet')?.dataset.page).toBe('2');
    expect(slot(2).dataset.find).toBe('');
    button('Turn page').click();
    button('Turn page').click();
    button('Turn page').click();
    expect(slot(2).dataset.find).toBe('feather');
    button('Clear').click();
    expect(said.at(-1)).toBe('journal.clear');
    expect(slot(2).dataset.find).toBe('');
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.journal')).toBeNull();
  });

  it('every touch target is a labelled button, and guided play hides the free-play tools', () => {
    const { dialog, button } = open();
    for (const b of dialog.querySelectorAll('button')) expect(b.ariaLabel).toBeTruthy();
    for (const name of ['Wash', 'Turn page', 'Clear', 'red', 'acorn', 'oak tree']) expect(button(name).hidden).toBe(true);
  });
});
