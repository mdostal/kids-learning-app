import { afterEach, describe, expect, it, vi } from 'vitest';
import { openKitchen } from '../../src/ui/kitchen';
import { GROUP_GOALS, groupOf, type KitchenSave } from '../../src/core/lantern/kitchen';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; no motion (calm). */
function open(save?: KitchenSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: KitchenSave[] = [];
  const svc = {
    progress: { child: { calm: true }, kitchen: save, setKitchen: (s: KitchenSave) => saves.push(s) },
    lines: { say: (id: string) => said.push(id), setSlot: () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openKitchen(svc, resume);
  const dialog = document.querySelector('dialog.kitchen') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const tap = (...names: string[]) => { for (const n of names) button(n).click(); };
  const shown = (name: string) => !button(name).hidden;
  return { dialog, button, tap, shown, said, saves, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

const names: Record<string, string> = { sweetpotato: 'sweet potato', bokchoy: 'bok choy' };

describe('the garden kitchen dialog', () => {
  it('teaches the food groups with wash, prep and pack, and only glows the answer after a miss', () => {
    vi.useFakeTimers();
    const { button, tap, shown, said, saves, dialog } = open();
    expect(said).toEqual(['kitchen.root']);
    // Three foods to choose from; nothing else from the lesson's later steps.
    const offered = ['carrot', 'sweet potato', 'bok choy', 'rice', 'strawberry', 'apple', 'basil', 'mint'].filter(shown);
    expect(offered).toHaveLength(3);
    expect(shown('Wash')).toBe(false);
    expect(shown('Soup')).toBe(false);
    expect(button('carrot').classList.contains('hint')).toBe(false);
    const wrong = offered.find(n => n !== 'carrot')!;
    tap(wrong);
    expect(said.at(-1)).toBe('kitchen.root');
    expect(button('carrot').classList.contains('hint')).toBe(true);
    tap('carrot');
    expect(said.at(-1)).toBe('kitchen.wash');
    expect(button('Wash').classList.contains('hint')).toBe(true);
    tap('Wash');
    expect(said.at(-1)).toBe('kitchen.slice');
    tap('slice', 'slice', 'slice');
    expect(said.at(-1)).toBe('kitchen.pack');
    expect(button('Box 2').classList.contains('hint')).toBe(true);
    tap('Box 2');
    expect(button('Box 2 carrot')).toBeTruthy();
    expect(said.at(-1)).toBe('kitchen.leafy');
    // The rest of the box, one group at a time.
    for (const goal of GROUP_GOALS.slice(1)) {
      const food = Object.keys(groupOf).find(f => groupOf[f as keyof typeof groupOf] === goal.group && shown(names[f] ?? f))!;
      tap(names[food] ?? food, 'Wash');
      // One prep button, named for what this food needs: tear the leaves, roll the rice, pluck the herb.
      const prep = [...dialog.querySelectorAll('button')].find(b => ['slice', 'tear', 'roll', 'pluck'].includes(b.ariaLabel!))!.ariaLabel!;
      expect(said.at(-1)).toBe('kitchen.' + prep);
      for (let i = 0; i < goal.beats; i++) tap(prep);
      // The glowing place: rice goes to the rice corner, the rest fill the side places.
      dialog.querySelector<HTMLButtonElement>('.box button.hint')!.click();
    }
    expect(said.at(-1)).toBe('kitchen.serve');
    expect(button('Serve').classList.contains('hint')).toBe(true);
    tap('Serve');
    expect(said.at(-1)).toBe('kitchen.light');
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(1);
    expect(said.at(-1)).toBe('kitchen.want-crunchy');
  });

  it('Guided Deeper fills a rainbow box, then makes bear and bunny faces on the rice ball', () => {
    vi.useFakeTimers();
    const { button, tap, shown, said, saves, dialog } = open({ done: 1, table: [] });
    expect(said).toEqual(['kitchen.want-crunchy']);
    expect(button('Box 1 rice')).toBeTruthy();
    expect(shown('round ears')).toBe(false);
    tap('strawberry');
    expect(said.at(-1)).toBe('kitchen.want-crunchy');
    expect(button('apple').classList.contains('hint')).toBe(true);
    tap('apple', 'sweet potato', 'basil', 'strawberry');
    expect(said.at(-1)).toBe('kitchen.serve');
    tap('Serve');
    expect(said.at(-1)).toBe('kitchen.served');
    vi.advanceTimersByTime(3000);
    expect(said.at(-1)).toBe('kitchen.bear');
    expect(shown('round ears')).toBe(true);
    expect(button('round ears').classList.contains('hint')).toBe(true);
    tap('long ears');
    expect(said.at(-1)).toBe('kitchen.bear');
    tap('round ears', 'eyes', 'nose', 'cheeks');
    expect(dialog.querySelector('[aria-label="Lunchbox, bear"]')).toBeTruthy();
    tap('Serve');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('kitchen.bunny');
    tap('long ears', 'eyes', 'nose', 'whiskers', 'Serve');
    expect(said.at(-1)).toBe('kitchen.deeper');
    expect(dialog.querySelectorAll('.plate')).toHaveLength(3);
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(2);
    expect(said.at(-1)).toBe('kitchen.free');
    expect(button('Guided play')).toBeTruthy();
  });

  it('free play makes goofy bentos and bubbling soups with tasting giggles', () => {
    const { button, tap, said, saves, dialog } = open({ done: 2, table: [] });
    expect(said).toEqual(['kitchen.free']);
    tap('Serve');
    expect(said.at(-1)).toBe('kitchen.empty');
    tap('rice', 'mint', 'mint', 'apple', 'carrot', 'basil');
    expect(said.at(-1)).toBe('kitchen.full');
    tap('pointy ears', 'eyes', 'nose', 'whiskers');
    expect(dialog.querySelector('[aria-label="Lunchbox, cat"]')).toBeTruthy();
    expect(button('eyes').ariaPressed).toBe('true');
    tap('Box 5 carrot');
    expect(button('Box 5')).toBeTruthy();
    tap('Serve');
    expect(said.at(-1)).toBe('kitchen.taste-bento');
    expect(dialog.querySelector('.plate')?.ariaLabel).toBe('cat bento');
    tap('Soup');
    expect(said.at(-1)).toBe('kitchen.soup');
    tap('Stir');
    expect(said.at(-1)).toBe('kitchen.empty');
    tap('tomato broth', 'carrot', 'basil', 'Stir');
    expect(said.at(-1)).toBe('kitchen.stir');
    tap('Serve');
    expect(said.at(-1)).toBe('kitchen.taste');
    expect(dialog.querySelector('.plate')?.ariaLabel).toBe('tomato soup');
    expect(saves.at(-1)?.table).toHaveLength(2);
    tap('carrot', 'Empty');
    expect(said.at(-1)).toBe('kitchen.fresh');
  });

  it('switches to free play and back, and leaving resumes the world', () => {
    const { tap, said, resume, dialog } = open();
    tap('Free play');
    expect(said.at(-1)).toBe('kitchen.free');
    tap('Guided play');
    expect(said.at(-1)).toBe('kitchen.root');
    tap('Repeat');
    expect(said.at(-1)).toBe('kitchen.root');
    tap('Help');
    expect(said.at(-1)).toBe('kitchen.help');
    tap('Back');
    expect(resume).toHaveBeenCalledOnce();
    expect(dialog.isConnected).toBe(false);
  });

  it('leaving mid-celebration still counts the lesson', () => {
    vi.useFakeTimers();
    const { tap, saves, dismiss } = open({ done: 1, table: [] });
    tap('apple', 'rice', 'mint', 'apple', 'Serve');
    vi.runOnlyPendingTimers();
    tap('round ears', 'eyes', 'nose', 'cheeks', 'Serve');
    vi.runOnlyPendingTimers();
    tap('long ears', 'eyes', 'nose', 'whiskers', 'Serve');
    dismiss();
    expect(saves.at(-1)?.done).toBe(2);
  });
});
