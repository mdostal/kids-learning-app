// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openOrigami } from '../../src/ui/origami';
import { RECIPES, type OrigamiSave } from '../../src/core/lantern/origami';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech and saving are recorded; no motion (calm). */
function open(save?: OrigamiSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: OrigamiSave[] = [];
  const svc = {
    progress: { child: { calm: true, origami: save }, setOrigami: (s: OrigamiSave) => saves.push(s) },
    lines: { say: (id: string) => (said.push(id), false), setSlot: () => {}, stop: () => {}, onSpeak: () => () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openOrigami(svc, resume);
  const dialog = document.querySelector('dialog.origami') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find((el) => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  return { dialog, button, said, saves, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the origami folding bench dialog (PANT-2847)', () => {
  it('Guided Light: pick the crease, tap the paper to fold, a wrong crease repeats the cue', () => {
    const { button, said } = open();
    expect(said).toEqual(['origami.half']);
    // Only three creases are offered; the hidden one cannot be the answer.
    const shown = ['half', 'corner to corner', 'triangle', 'diamond'].filter((n) => !button(n).hidden);
    expect(shown).toHaveLength(3);
    expect(shown).toContain('half');
    const wrong = shown.find((n) => n !== 'half')!;
    button(wrong).click();
    expect(said.at(-1)).toBe('origami.half');
    expect(button('half').classList.contains('hint')).toBe(true);
    button('half').click();
    expect(said.at(-1)).toBe('origami.fold');
    expect(button('Paper').classList.contains('hint')).toBe(true);
    button('Paper').click();
    expect(said.at(-1)).toBe('origami.corner');
  });

  it('first, next, last, then floating the boat finishes the lesson and opens Guided Deeper', () => {
    vi.useFakeTimers();
    const { button, said, saves } = open();
    for (const fold of ['half', 'corner to corner', 'triangle', 'diamond']) {
      button(fold).click();
      button('Paper').click();
    }
    expect(said.at(-1)).toBe('origami.first');
    button('boat').click();
    expect(said.at(-1)).toBe('origami.first');
    for (const card of ['square', 'folded', 'boat']) button(card).click();
    expect(said.at(-1)).toBe('origami.float');
    button('Float').click();
    expect(said.at(-1)).toBe('origami.light');
    vi.advanceTimersByTime(8000);
    expect(said.at(-1)).toBe('origami.boat');
    expect(saves.at(-1)?.done).toBe(1);
    expect(saves.at(-1)?.fleet).toHaveLength(1);
  });

  it('Guided Deeper: five folds make the boat, and the race asks which hull was fastest', () => {
    const { button, said, saves, dialog } = open({ done: 1, fleet: [] });
    expect(said).toEqual(['origami.boat']);
    const names = { half: 'half', corner: 'corner to corner', triangle: 'triangle', diamond: 'diamond' } as const;
    for (const f of RECIPES.boat) button(names[f]).click();
    expect(dialog.querySelector('.steps')?.textContent).toBe('●●●●●');
    button('Float').click();
    expect(said.at(-1)).toBe('origami.floated');
    expect(saves.at(-1)?.fleet.at(-1)?.figure).toBe('boat');
    expect(dialog.querySelectorAll('.brook .craft')).toHaveLength(1);
  });

  it('free play: stamp a sheet, fold a frog, float it; back closes and resumes', () => {
    const { button, said, saves, resume, dismiss, dialog } = open({ done: 2, fleet: [] });
    expect(said).toEqual(['origami.free']);
    button('Float').click();
    expect(said.at(-1)).toBe('origami.unfolded');
    button('sun paper').click();
    button('heart stamp').click();
    button('frog').click();
    expect(button('pointy hull').hidden).toBe(true);
    button('Fold').click();
    button('Float').click();
    expect(said.at(-1)).toBe('origami.hop');
    expect(saves.at(-1)?.fleet.at(-1)).toMatchObject({ figure: 'frog', paper: 'sun', stamps: ['heart'] });
    expect(dialog.querySelector('.brook .craft')?.getAttribute('data-move')).toBe('hop');
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.origami')).toBeNull();
  });

  it('every touch target is a labelled button, and guided play hides the free-play tools', () => {
    const { dialog, button } = open();
    for (const b of dialog.querySelectorAll('button')) expect(b.ariaLabel).toBeTruthy();
    expect(button('Fold').hidden).toBe(true);
    expect(button('Fresh sheet').hidden).toBe(true);
    expect(button('star stamp').hidden).toBe(true);
  });
});
