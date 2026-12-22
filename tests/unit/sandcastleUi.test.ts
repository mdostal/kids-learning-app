// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openSandcastle } from '../../src/ui/sandcastle';
import { ARCH_RIGHT, LEVELS, STEP_COL, lessons, type SandSave } from '../../src/core/lantern/sandcastle';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech and saving are recorded; lines end at once; no motion (calm). */
function open(save?: SandSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: SandSave[] = [];
  const svc = {
    progress: { child: { calm: true, sandcastle: save }, setSandcastle: (s: SandSave) => saves.push(s) },
    lines: { say: (id: string) => (said.push(id), false), setSlot: () => {}, stop: () => {}, onSpeak: () => () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openSandcastle(svc, resume);
  const dialog = document.querySelector('dialog.sandcastle') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const tower = (col: number) => button(`tower ${col + 1}`);
  return { dialog, button, tower, said, saves, resume, dismiss };
}

afterEach(() => document.body.replaceChildren());

describe('the sand beach dialog (PANT-2845)', () => {
  it('compares on two cards: a wrong tap repeats the cue, the right one moves on', () => {
    const { button, said, saves, dialog } = open();
    expect(dialog.dataset.lesson).toBe('compare');
    expect(said).toEqual(['sandcastle.tall']);
    expect((dialog.querySelector('.beach') as HTMLElement).hidden).toBe(true);
    button('left').click();
    expect(said.at(-1)).toBe('sandcastle.tall');
    button('right').click();
    expect(said.at(-1)).toBe('sandcastle.short');
    for (const goal of lessons[0].goals.slice(1)) {
      if (goal.kind !== 'compare') throw new Error('compare lesson');
      button(goal.answer ? 'right' : 'left').click();
    }
    expect(said.slice(-2)).toEqual(['sandcastle.built', 'sandcastle.treasure']);
    expect(dialog.dataset.lesson).toBe('treasures');
    expect(saves.at(-1)?.step).toBe(1);
  });

  it('names the treasures, each with a little fact, and opens free play', () => {
    const { button, said, dialog } = open({ step: 1 });
    button('conch').click();
    expect(said.at(-1)).toBe('sandcastle.treasure');
    button('scallop').click();
    expect(said.slice(-2)).toEqual(['sandcastle.about-scallop', 'sandcastle.treasure']);
    button('conch').click();
    button('kelp').click();
    button('driftwood').click();
    expect(said.slice(-2)).toEqual(['sandcastle.about-driftwood', 'sandcastle.light-done']);
    expect(dialog.dataset.lesson).toBe('free');
    button('Guided play').click();
    expect(dialog.dataset.lesson).toBe('stepped');
    expect(said.at(-1)).toBe('sandcastle.stepped-wide');
  });

  it('the stepped tower grows on the glowing spot, only with the right bucket', () => {
    const { button, tower, said, dialog } = open({ step: 2 });
    expect(tower(STEP_COL).classList.contains('hint')).toBe(true);
    button('narrow').click();
    expect(said.at(-1)).toBe('sandcastle.stepped-wide');
    expect(tower(STEP_COL).dataset.height).toBe('0');
    button('wide').click();
    expect(said.at(-1)).toBe('sandcastle.stepped-middle');
    // A tap on the sand somewhere else only repeats the cue.
    tower(0).click();
    expect(said.at(-1)).toBe('sandcastle.stepped-middle');
    button('middle').click();
    button('narrow').click();
    expect(said.slice(-2)).toEqual(['sandcastle.built', 'sandcastle.arch']);
    expect(dialog.dataset.lesson).toBe('arch');
    expect(tower(ARCH_RIGHT).querySelectorAll('.block.hint')).toHaveLength(1);
  });

  it('help wiggles the answer', () => {
    const { button, said } = open({ step: 3 });
    button('Help').click();
    expect(said.at(-1)).toBe('sandcastle.help');
    expect(button('scallop').classList.contains('hint')).toBe(true);
  });

  it('free play packs towers, presses shells, plants flags, digs a moat and lets the tide in', () => {
    const { button, tower, said, saves, resume, dismiss, dialog } = open({ step: 2 });
    button('Free play').click();
    expect(said.at(-1)).toBe('sandcastle.free');
    tower(1).click();
    expect(said.at(-1)).toBe('sandcastle.first');
    button('wide').click();
    expect(said.at(-1)).toBe('sandcastle.pick-size');
    expect(button('wide').ariaPressed).toBe('true');
    for (let i = 0; i < LEVELS; i++) tower(1).click();
    expect(tower(1).dataset.height).toBe(String(LEVELS));
    tower(1).click();
    expect(said.at(-1)).toBe('sandcastle.full');
    button('crab').click();
    tower(1).click();
    button('driftwood').click();
    expect(said.at(-1)).toBe('sandcastle.flag');
    tower(1).click();
    expect(tower(1).querySelector('.flag')).not.toBeNull();
    expect(saves.at(-1)?.beach?.[1]).toMatchObject({ flag: true });
    expect(saves.at(-1)?.beach?.[1].blocks[0]).toEqual({ size: 'wide', deco: 'crab' });
    button('scoop').click();
    tower(1).click();
    expect(tower(1).dataset.height).toBe(String(LEVELS - 1));
    button('Moat').click();
    expect(said.at(-1)).toBe('sandcastle.moat');
    expect((dialog.querySelector('.moat') as HTMLElement).hidden).toBe(false);
    expect(saves.at(-1)?.moat).toBe(true);
    button('Tide').click();
    expect(said.at(-1)).toBe('sandcastle.tide');
    expect(tower(1).dataset.height).toBe('0');
    expect((dialog.querySelector('.moat') as HTMLElement).hidden).toBe(true);
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.sandcastle')).toBeNull();
  });

  it('every touch target is a labelled button, and guided play hides the free-play tools', () => {
    const { dialog, button } = open();
    for (const b of dialog.querySelectorAll('button')) expect(b.ariaLabel).toBeTruthy();
    expect(button('Moat').hidden).toBe(true);
    expect(button('Tide').hidden).toBe(true);
    expect(button('crab').hidden).toBe(true);
    expect(button('scoop').hidden).toBe(true);
  });
});
