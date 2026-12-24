// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openQuiltStudio } from '../../src/ui/quilt';
import { lessons, PINWHEEL, type QuiltSave } from '../../src/core/lantern/quilt';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech and saving are recorded; lines end at once; no motion (calm). */
function open(save?: QuiltSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: QuiltSave[] = [];
  const svc = {
    progress: { child: { calm: true, quilt: save }, setQuilt: (s: QuiltSave) => saves.push(s) },
    lines: { say: (id: string) => (said.push(id), false), setSlot: () => {}, stop: () => {}, onSpeak: () => () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openQuiltStudio(svc, resume);
  const dialog = document.querySelector('dialog.quilt') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const patch = (cell: number) => button(`patch ${cell + 1}`);
  return { dialog, button, patch, said, saves, resume, dismiss };
}

afterEach(() => document.body.replaceChildren());

describe('the quilt corner dialog (PANT-2837)', () => {
  it('names the shapes, then tiles the half-square triangles', () => {
    const { button, patch, said, saves, dialog } = open();
    expect(dialog.dataset.lesson).toBe('tiles');
    expect(said).toEqual(['quilt.name-square']);
    button('triangle').click();
    expect(said.at(-1)).toBe('quilt.name-square');
    button('square').click();
    button('triangle').click();
    expect(said.at(-1)).toBe('quilt.tile');
    const tiles = lessons[0].goals.map(g => (g.kind === 'tile' ? g.cell : -1)).filter(c => c >= 0);
    expect(patch(tiles[0]).classList.contains('hint')).toBe(true);
    // A tap on another patch only repeats the cue.
    patch(0).click();
    expect(said.at(-1)).toBe('quilt.tile');
    for (const cell of tiles) {
      patch(cell).click();
      expect(said.at(-1)).toBe('quilt.tile');
      button('triangle').click();
    }
    expect(said.slice(-3)).toEqual(['quilt.tiled', 'quilt.sewn', 'quilt.warm']);
    expect(dialog.dataset.lesson).toBe('families');
    expect(saves.at(-1)?.step).toBe(1);
  });

  it('warm and cool families: a wrong family repeats the cue; finishing lights free play', () => {
    const { button, said, saves, dialog } = open({ step: 1 });
    expect(said).toEqual(['quilt.warm']);
    button('blue').click();
    expect(said.at(-1)).toBe('quilt.warm');
    for (const g of lessons[1].goals) {
      if (g.kind !== 'family') throw new Error('family lesson');
      button(g.family === 'warm' ? 'red' : 'green').click();
    }
    expect(said.at(-1)).toBe('quilt.light');
    expect(saves.at(-1)?.step).toBe(2);
    // Unlocking free play opens it; the guided button goes back to the checkerboard.
    expect(dialog.dataset.lesson).toBe('free');
    button('Guided play').click();
    expect(dialog.dataset.lesson).toBe('checker');
    expect(said.at(-1)).toBe('quilt.checker');
  });

  it('the pinwheel: tapping the glowing blade turns it until it points the right way', () => {
    const { patch, said, dialog } = open({ step: 3 });
    expect(said).toEqual(['quilt.pinwheel']);
    const [first, second] = PINWHEEL;
    patch(second[0]).click();
    expect(said.at(-1)).toBe('quilt.pinwheel');
    patch(first[0]).click();
    expect(said.at(-1)).toBe('quilt.turn');
    patch(first[0]).click();
    expect(said.at(-1)).toBe('quilt.pinwheel');
    expect(patch(second[0]).classList.contains('hint')).toBe(true);
    expect(dialog.dataset.lesson).toBe('pinwheel');
  });

  it('free play lays patches, sews a motif, drapes on the picnic glade and clears', () => {
    const { button, patch, said, saves, resume, dismiss, dialog } = open({ step: 2 });
    button('Free play').click();
    expect(said.at(-1)).toBe('quilt.free');
    expect(dialog.querySelector('.stage')?.getAttribute('data-drape')).toBe('bed');
    patch(5).click();
    expect(said.at(-1)).toBe('quilt.first');
    button('purple').click();
    expect(said.at(-1)).toBe('quilt.pick-fabric');
    patch(5).click();
    expect(patch(5).dataset.fabric).toBe('purple');
    button('heart').click();
    patch(5).click();
    expect(patch(5).querySelector('.sewn')).not.toBeNull();
    expect(saves.at(-1)?.quilt?.[5]).toMatchObject({ shape: 'square', fabric: 'purple', motif: 'heart' });
    button('Picnic').click();
    expect(said.at(-1)).toBe('quilt.picnic');
    expect(dialog.querySelector('.stage')?.getAttribute('data-drape')).toBe('picnic');
    expect(saves.at(-1)?.drape).toBe('picnic');
    button('Clear').click();
    expect(said.at(-1)).toBe('quilt.clear');
    expect(patch(5).dataset.fabric).toBe('');
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.quilt')).toBeNull();
  });

  it('every touch target is a labelled button, and guided play hides the free-play tools', () => {
    const { dialog, button } = open();
    for (const b of dialog.querySelectorAll('button')) expect(b.ariaLabel).toBeTruthy();
    expect(button('Picnic').hidden).toBe(true);
    expect(button('Clear').hidden).toBe(true);
    expect(button('heart').hidden).toBe(true);
  });
});
