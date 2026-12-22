// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openKiteWorkshop } from '../../src/ui/kites';
import { BELL_ROUNDS, MAX_BOWS, STEADY, lessons, type KiteSave } from '../../src/core/lantern/kites';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech and saving are recorded; lines end at once; no motion (calm). */
function open(save?: KiteSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: KiteSave[] = [];
  const svc = {
    progress: { child: { calm: true, kites: save }, setKites: (s: KiteSave) => saves.push(s) },
    lines: { say: (id: string) => (said.push(id), false), setSlot: () => {}, stop: () => {}, onSpeak: () => () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openKiteWorkshop(svc, resume);
  const dialog = document.querySelector('dialog.kites') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const kite = () => dialog.querySelector('.kite') as HTMLElement;
  return { dialog, button, kite, said, saves, resume, dismiss };
}

afterEach(() => document.body.replaceChildren());

describe('the kite workshop dialog (PANT-2846)', () => {
  it('names the kite shapes, each with a little fact, and moves on to counting', () => {
    const { button, kite, said, saves, dialog } = open();
    expect(dialog.dataset.lesson).toBe('shapes');
    expect(said).toEqual(['kites.shape']);
    button('box').click();
    expect(said.at(-1)).toBe('kites.shape');
    button('diamond').click();
    expect(said.slice(-2)).toEqual(['kites.about-diamond', 'kites.shape']);
    button('box').click();
    expect(kite().dataset.shape).toBe('box');
    button('dragon').click();
    expect(said.slice(-3)).toEqual(['kites.about-dragon', 'kites.built', 'kites.count']);
    expect(dialog.dataset.lesson).toBe('tails');
    expect(saves.at(-1)?.step).toBe(1);
    // Counting shows only the bow.
    expect(button('diamond').hidden).toBe(true);
    expect(button('bow').hidden).toBe(false);
  });

  it('counts bows out loud and ties them on the tail', () => {
    const { button, said, dialog } = open({ step: 1 });
    button('bow').click();
    expect(said.at(-1)).toBe('kites.bow');
    expect(dialog.querySelectorAll('.tied')).toHaveLength(1);
    button('bow').click();
    expect(said.slice(-2)).toEqual(['kites.bow', 'kites.count']);
    expect(dialog.querySelectorAll('.tied')).toHaveLength(0);
  });

  it('the wind words are two cards; a wrong tap repeats, finishing them opens free play', () => {
    const { button, said, dialog } = open({ step: 2 });
    expect(said).toEqual(['kites.breeze']);
    expect((dialog.querySelector('.bench') as HTMLElement).hidden).toBe(true);
    button('right').click();
    expect(said.at(-1)).toBe('kites.breeze');
    for (const goal of lessons[2].goals) {
      if (goal.kind !== 'word') throw new Error('word lesson');
      button(goal.answer ? 'right' : 'left').click();
    }
    expect(said.at(-1)).toBe('kites.light-done');
    expect(dialog.dataset.lesson).toBe('free');
  });

  it('balance: the right wing glows and only the matching colour paints it, then the kite flies', () => {
    const { button, kite, said, dialog } = open({ step: 3 });
    expect(said).toEqual(['kites.panel']);
    expect(button('right wing').classList.contains('hint')).toBe(true);
    expect(kite().dataset.flight).toBe('tilt');
    button('blue').click();
    expect(said.at(-1)).toBe('kites.panel');
    button('red').click();
    button('blue').click();
    expect(said.at(-1)).toBe('kites.launch');
    expect(kite().classList.contains('hint')).toBe(true);
    expect(button('Fly').hidden).toBe(false);
    button('Fly').click();
    expect(said.slice(-3)).toEqual(['kites.steady', 'kites.built', 'kites.weigh']);
    expect(dialog.dataset.lesson).toBe('steady');
    expect(kite().dataset.flight).toBe('spin');
  });

  it('steady: bows weigh the spinning tail down, then a tap on the kite flies it', () => {
    const { button, kite, said, saves } = open({ step: 4 });
    for (let i = 0; i < STEADY; i++) button('bow').click();
    expect(kite().dataset.flight).toBe('steady');
    expect(said.at(-1)).toBe('kites.launch');
    button('left wing').click();
    expect(said.slice(-2)).toEqual(['kites.steady', 'kites.all']);
    expect(saves.at(-1)?.step).toBe(0);
  });

  it('help wiggles the answer', () => {
    const { button, said } = open({ step: 3 });
    button('Help').click();
    expect(said.at(-1)).toBe('kites.help');
    expect(button('red').classList.contains('hint')).toBe(true);
  });

  it('free play paints wings, ties bows and ribbons, flies and catches bells, and is kept', () => {
    const { button, kite, said, saves, resume, dismiss, dialog } = open({ step: 3 });
    button('Free play').click();
    expect(said.at(-1)).toBe('kites.free');
    button('left wing').click();
    expect(said.at(-1)).toBe('kites.first');
    button('dragon').click();
    expect(button('dragon').ariaPressed).toBe('true');
    button('yellow').click();
    expect(said.at(-1)).toBe('kites.pick-color');
    button('left wing').click();
    expect(button('left wing').dataset.color).toBe('yellow');
    for (let i = 0; i < MAX_BOWS; i++) button('bow').click();
    button('bow').click();
    expect(said.at(-1)).toBe('kites.full');
    button('snip').click();
    button('ribbon').click();
    expect(said.at(-1)).toBe('kites.ribbon');
    expect(dialog.querySelectorAll('.tail')).toHaveLength(2);
    expect(saves.at(-1)?.kite).toEqual({ shape: 'dragon', left: 'yellow', tails: 2, bows: MAX_BOWS - 1 });
    // Mismatched wings still fly, with a gentle hint.
    button('Fly').click();
    expect(said.at(-1)).toBe('kites.tilting');
    expect(dialog.dataset.lesson).toBe('sky');
    expect((dialog.querySelector('.sky') as HTMLElement).hidden).toBe(false);
    expect(dialog.querySelectorAll('.bell')).toHaveLength(3);
    for (const cell of BELL_ROUNDS[0]) button(`sky ${cell + 1}`).click();
    expect(said.at(-1)).toBe('kites.bells');
    expect(saves.at(-1)?.round).toBe(1);
    expect(dialog.querySelectorAll('.bell')).toHaveLength(3);
    button('Land').click();
    expect(said.at(-1)).toBe('kites.land');
    expect(kite().dataset.shape).toBe('dragon');
    button('New kite').click();
    expect(said.at(-1)).toBe('kites.fresh');
    expect(kite().dataset.shape).toBe('diamond');
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.kites')).toBeNull();
  });

  it('every touch target is a labelled button, and guided play hides the free-play tools', () => {
    const { dialog, button } = open();
    for (const b of dialog.querySelectorAll('button')) expect(b.ariaLabel).toBeTruthy();
    expect(button('New kite').hidden).toBe(true);
    expect(button('snip').hidden).toBe(true);
    expect(button('ribbon').hidden).toBe(true);
    expect(button('Fly').hidden).toBe(true);
  });
});
