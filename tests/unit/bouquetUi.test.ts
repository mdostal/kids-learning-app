import { afterEach, describe, expect, it, vi } from 'vitest';
import { openBouquet } from '../../src/ui/bouquet';
import { RING, SORT, plantParts, warmthOf, type BouquetSave } from '../../src/core/lantern/bouquet';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; no motion (calm). */
function open(save?: BouquetSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: BouquetSave[] = [];
  const svc = {
    progress: { child: { calm: true }, bouquet: save, setBouquet: (s: BouquetSave) => saves.push(s) },
    lines: { say: (id: string) => said.push(id), setSlot: () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openBouquet(svc, resume);
  const dialog = document.querySelector('dialog.bouquet') as HTMLDialogElement;
  const find = (name: string) => [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
  const button = (name: string) => {
    const b = find(name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const tap = (...names: string[]) => { for (const n of names) button(n).click(); };
  const shown = (name: string) => !button(name).hidden;
  const onPlant = (part: string) => part + ' on the plant';
  const plantShown = () => !dialog.querySelector<HTMLElement>('.plant')!.hidden;
  const hinted = () => [...dialog.querySelectorAll('button.hint')].map(b => b.ariaLabel);
  return { dialog, button, find, tap, shown, hinted, onPlant, plantShown, said, saves, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the bouquet bar dialog', () => {
  it('teaches the plant parts and warm and cool, and only glows the answer after a miss', () => {
    vi.useFakeTimers();
    const { tap, shown, hinted, onPlant, plantShown, said, saves } = open();
    expect(said).toEqual(['bouquet.stem']);
    expect(plantShown()).toBe(true);
    expect(shown('warm basket')).toBe(false);
    expect(shown('red')).toBe(false);
    expect(hinted()).toEqual([]);
    tap(onPlant('berry'));
    expect(said.at(-1)).toBe('bouquet.stem');
    expect(hinted()).toEqual([onPlant('stem')]);
    tap(...plantParts.map(onPlant));
    expect(said.at(-1)).toBe('bouquet.sort');
    expect(plantShown()).toBe(false);
    expect(shown('warm basket') && shown('cool basket')).toBe(true);
    tap('cool basket');
    expect(hinted()).toEqual(['warm basket']);
    for (const bloom of SORT) tap(warmthOf[bloom.colour!] + ' basket');
    expect(said.at(-1)).toBe('bouquet.give');
    // Every friend glows to take the bouquet.
    expect(hinted()).toEqual(['Nubbin', 'Pip', 'Mallow', 'Plum']);
    tap('Pip');
    expect(said.at(-1)).toBe('bouquet.light');
    expect(saves.at(-1)?.gifts).toHaveLength(1);
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(1);
    expect(said.at(-1)).toBe('bouquet.ring-0');
  });

  it('weaves the crown patterns and fills the vase tall to short in Guided Deeper', () => {
    vi.useFakeTimers();
    const { button, find, tap, shown, said, saves } = open({ done: 1, gifts: [] });
    expect(said).toEqual(['bouquet.ring-0']);
    expect(button('Place 1 daisy')).toBeTruthy();
    expect(button('Place 2 leaf')).toBeTruthy();
    tap('rose');
    expect(said.at(-1)).toBe('bouquet.ring-0');
    expect(button('daisy').classList.contains('hint')).toBe(true);
    for (let i = 2; i < RING; i++) tap(i % 2 ? 'leaf' : 'daisy');
    expect(button('Place 8 leaf')).toBeTruthy();
    expect(said.at(-1)).toBe('bouquet.give-crown');
    tap('Plum');
    expect(said.at(-1)).toBe('bouquet.thanks');
    expect(button('Plum, wearing a crown')).toBeTruthy();
    vi.advanceTimersByTime(2500);
    expect(said.at(-1)).toBe('bouquet.ring-1');
    for (let i = 4; i < RING; i++) tap(['daisy', 'leaf', 'rose', 'leaf'][i % 4]);
    tap('Nubbin');
    vi.advanceTimersByTime(2500);
    // The bench offers each stem; the tallest goes in first.
    expect(said.at(-1)).toBe('bouquet.tall');
    expect(shown('tall stem') && shown('middle stem') && shown('short stem')).toBe(true);
    expect(button('tall stem').style.order).toBe('2');
    tap('short stem');
    expect(said.at(-1)).toBe('bouquet.tall');
    tap('tall stem');
    expect(find('tall stem')?.hidden).toBe(true);
    expect(button('Stem 1 rose')).toBeTruthy();
    tap('middle stem', 'short stem');
    expect(said.at(-1)).toBe('bouquet.give');
    tap('Mallow');
    expect(said.at(-1)).toBe('bouquet.deeper');
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(2);
    expect(said.at(-1)).toBe('bouquet.free');
    expect(button('Mallow, holding flowers')).toBeTruthy();
  });

  it('free play makes crowns and bouquets in any colour that friends wear', () => {
    const { button, find, tap, shown, plantShown, said, saves } = open({ done: 2, gifts: [] });
    expect(said).toEqual(['bouquet.free']);
    expect(plantShown()).toBe(false);
    expect(shown('tall')).toBe(false);
    tap('Pip');
    expect(said.at(-1)).toBe('bouquet.empty');
    tap('blue', 'rose', 'leaf');
    expect(button('blue').ariaPressed).toBe('true');
    expect(button('Place 1 rose').querySelector('.piece')?.getAttribute('style')).toContain('#4a7fe0');
    // Tap a place to take it out.
    tap('Place 1 rose');
    expect(button('Place 1 leaf')).toBeTruthy();
    for (let i = 1; i < RING; i++) tap('daisy');
    tap('berry');
    expect(said.at(-1)).toBe('bouquet.full');
    tap('Pip');
    expect(said.at(-1)).toBe('bouquet.wear');
    expect(button('Pip, wearing a crown')).toBeTruthy();
    expect(find('Place 1 leaf')).toBeUndefined();
    tap('Vase');
    expect(said.at(-1)).toBe('bouquet.vase');
    tap('tall', 'tulip', 'short', 'berry');
    expect(button('Stem 1 tulip')).toBeTruthy();
    expect(button('Stem 2 berry')).toBeTruthy();
    tap('Empty');
    expect(said.at(-1)).toBe('bouquet.fresh');
    expect(find('Stem 1 tulip')).toBeUndefined();
    tap('tulip', 'Plum');
    expect(said.at(-1)).toBe('bouquet.hold');
    expect(saves.at(-1)?.gifts.map(g => g.friend)).toEqual(['pip', 'plum']);
  });

  it('switches to the lessons and back, and leaving mid-celebration still saves the lesson', () => {
    vi.useFakeTimers();
    const { tap, onPlant, said, saves, resume, dismiss } = open({ done: 2, gifts: [] });
    tap('Guided play');
    expect(said.at(-1)).toBe('bouquet.stem');
    tap(...plantParts.map(onPlant));
    for (const bloom of SORT) tap(warmthOf[bloom.colour!] + ' basket');
    tap('Nubbin');
    expect(said.at(-1)).toBe('bouquet.light');
    dismiss();
    expect(saves.at(-1)?.done).toBe(2);
    expect(saves.at(-1)?.gifts).toHaveLength(1);
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.bouquet')).toBeNull();
  });
});
