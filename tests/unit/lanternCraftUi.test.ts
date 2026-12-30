// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openLanternCraft } from '../../src/ui/lanternCraft';
import { plain, type CraftSave } from '../../src/core/lantern/lanternCraft';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech and saving are recorded; lines end at once; no motion (calm). */
function open(save?: CraftSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: CraftSave[] = [];
  const svc = {
    progress: { child: { calm: true, lanternCraft: save }, setLanternCraft: (s: CraftSave) => saves.push(s) },
    lines: { say: (id: string) => (said.push(id), false), setSlot: () => {}, stop: () => {}, onSpeak: () => () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openLanternCraft(svc, resume);
  const dialog = document.querySelector('dialog.craft') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  return { dialog, button, said, saves, resume, dismiss };
}

afterEach(() => document.body.replaceChildren());

describe('the lantern workshop dialog (PANT-2836)', () => {
  it('names the shapes, unfolds the halves, and opens free play', () => {
    const { button, said, saves, dialog } = open();
    expect(said).toEqual(['craft.name-circle']);
    button('star').click();
    expect(said.at(-1)).toBe('craft.name-circle');
    for (const s of ['circle', 'triangle', 'star', 'crescent']) button(s).click();
    expect(said.at(-1)).toBe('craft.unfold');
    expect(dialog.querySelector('.fold')?.hasAttribute('hidden')).toBe(false);
    for (const s of ['star', 'circle', 'crescent']) button(s).click();
    expect(said.slice(-2)).toEqual(['craft.unfolded', 'craft.unfold']);
    button('triangle').click();
    expect(said.slice(-2)).toEqual(['craft.unfolded', 'craft.light']);
    expect(saves.at(-1)?.step).toBe(2);
    expect(button('Guided play').hidden).toBe(false);
    expect(button('Hang').hidden).toBe(false);
  });

  it('a warm lantern: a cool color repeats the cue, the glowing panel takes warm paper', () => {
    const { button, said, dialog } = open({ step: 2 });
    expect(said).toEqual(['craft.warm']);
    expect(button('panel 1').classList.contains('hint')).toBe(true);
    button('blue').click();
    expect(said.at(-1)).toBe('craft.warm');
    expect(button('panel 1').dataset.paper).toBe('');
    button('red').click();
    expect(button('panel 1').dataset.paper).toBe('red');
    expect(button('panel 2').classList.contains('hint')).toBe(true);
    button('yellow').click();
    button('panel 3').click();
    button('orange').click();
    expect(said.slice(-2)).toEqual(['craft.lit', 'craft.cool']);
    expect(dialog.dataset.lesson).toBe('cool');
  });

  it('free play tints, cuts, ties a tassel and hangs the lantern on a post', () => {
    const { button, said, saves, resume, dismiss } = open({ step: 2 });
    button('Free play').click();
    expect(said.at(-1)).toBe('craft.free');
    button('panel 1').click();
    expect(said.at(-1)).toBe('craft.first');
    button('green').click();
    button('panel 1').click();
    button('tassel').click();
    expect(said.at(-1)).toBe('craft.tassel');
    button('star').click();
    button('panel 1').click();
    button('border 1').click();
    expect(saves.at(-1)?.lantern).toMatchObject({ tints: ['green', null, null, null], cuts: ['star', null, null, null], tassel: 'green' });
    expect(saves.at(-1)?.lantern?.border[0]).toBe('star');
    expect(document.querySelector('[aria-label="empty post 1"]')).not.toBeNull();
    button('Hang').click();
    expect(said.at(-1)).toBe('craft.hang');
    expect(saves.at(-1)?.hung).toHaveLength(1);
    expect(saves.at(-1)?.lantern).toEqual(plain());
    expect(document.querySelector('[aria-label="lantern 1"]')).not.toBeNull();
    button('Day').click();
    expect(said.at(-1)).toBe('craft.day');
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('help wiggles the right control; guided hides the free-play tools', () => {
    const { button, said } = open({ step: 3 });
    button('Help').click();
    expect(said.at(-1)).toBe('craft.help');
    expect(button('blue').classList.contains('hint')).toBe(true);
    expect(button('Hang').hidden).toBe(true);
    expect(button('Clear').hidden).toBe(true);
  });
});
