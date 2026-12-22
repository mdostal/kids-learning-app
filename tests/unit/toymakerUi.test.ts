import { afterEach, describe, expect, it, vi } from 'vitest';
import { openToymaker } from '../../src/ui/toymaker';
import type { ToymakerSave } from '../../src/core/lantern/toymaker';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; no motion (calm). */
function open(save?: ToymakerSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: ToymakerSave[] = [];
  const svc = {
    progress: { child: { calm: true }, toymaker: save, setToymaker: (s: ToymakerSave) => saves.push(s) },
    lines: { say: (id: string) => said.push(id), setSlot: () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openToymaker(svc, resume);
  const dialog = document.querySelector('dialog.toymaker') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const tap = (...names: string[]) => { for (const n of names) button(n).click(); };
  return { dialog, button, tap, said, saves, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the toymaker bench dialog', () => {
  it('teaches the part names and pairs of wheels, then the engineering goals, then opens free play', () => {
    vi.useFakeTimers();
    const { button, tap, said, saves, dialog } = open();
    expect(said).toEqual(['toymaker.plank']);
    // A naming step offers three parts and nothing glows until a miss.
    const shown = [...dialog.querySelectorAll('.toy-rack button')].filter(b => !(b as HTMLButtonElement).hidden);
    expect(shown).toHaveLength(3);
    expect(button('plank').classList.contains('hint')).toBe(false);
    tap('axle');
    expect(said.at(-1)).toBe('toymaker.plank');
    expect(button('plank').classList.contains('hint')).toBe(true);
    tap('plank');
    expect(said.at(-1)).toBe('toymaker.axle');
    tap('axle', 'wheel', 'peg');
    expect(said.at(-1)).toBe('toymaker.roll');
    expect(button('Ramp').classList.contains('hint')).toBe(true);
    expect(button('cart')).toBeTruthy();
    tap('Ramp');
    expect(said.at(-1)).toBe('toymaker.rolled');
    vi.advanceTimersByTime(4000);
    expect(said.at(-1)).toBe('toymaker.runners');
    tap('runners', 'peg', 'fin', 'Ramp');
    vi.runOnlyPendingTimers();
    // Counting: only axles and wheels show, and the pairs are counted out loud.
    expect(said.at(-1)).toBe('toymaker.pairs2');
    expect(button('peg').hidden).toBe(true);
    tap('axle');
    expect(said.at(-1)).toBe('toymaker.wheel');
    tap('wheel');
    expect(said.at(-1)).toBe('toymaker.count1');
    tap('axle', 'wheel');
    expect(said.at(-1)).toBe('toymaker.counted2');
    tap('Ramp');
    vi.runOnlyPendingTimers();
    tap('axle', 'wheel', 'axle', 'wheel', 'axle', 'wheel', 'Ramp');
    expect(said.at(-1)).toBe('toymaker.light');
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(1);
    // Deeper: balance the sled with the seats.
    expect(said.at(-1)).toBe('toymaker.balance');
    expect(button('right seat 0').classList.contains('hint')).toBe(true);
    tap('right seat 0', 'right seat 1', 'Ramp');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('toymaker.fit');
    tap('plank');
    expect(said.at(-1)).toBe('toymaker.fitwheels');
    tap('axle', 'wheel', 'Ramp');
    vi.runOnlyPendingTimers();
    // Mirror: the asked paint and its stripe glow; tapping the glowing stripe alone paints it.
    expect(said.at(-1)).toBe('toymaker.mirror');
    expect(button('blue paint').classList.contains('hint')).toBe(true);
    expect(button('Stripe 4').classList.contains('hint')).toBe(true);
    tap('red paint');
    expect(said.at(-1)).toBe('toymaker.mirror');
    tap('Stripe 4', 'yellow paint', 'red paint', 'Ramp');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('toymaker.mirror2');
    tap('purple paint', 'green paint', 'pink paint', 'Ramp');
    expect(said.at(-1)).toBe('toymaker.deeper');
    vi.runAllTimers();
    expect(said.at(-1)).toBe('toymaker.free');
    expect(saves.at(-1)?.done).toBe(2);
    expect(saves.at(-1)?.shelf.length).toBe(8);
    expect(dialog.querySelectorAll('.shelf canvas').length).toBe(8);
    expect(button('Guided play').hidden).toBe(false);
  });

  it('free play: build a rainbow mega-train, roll it, take a toy apart; leaving resumes the world', () => {
    const { button, tap, said, saves, resume, dialog } = open({ done: 2, shelf: [] });
    expect(said).toEqual(['toymaker.free']);
    tap('Ramp');
    expect(said.at(-1)).toBe('toymaker.start');
    // Only body parts show on the bare bench.
    expect(button('wheel').hidden).toBe(true);
    tap('plank', 'plank', 'plank');
    expect(button('train')).toBeTruthy();
    tap('Ramp');
    expect(said.at(-1)).toBe('toymaker.nowheels');
    tap('axle', 'wheel', 'wings', 'rainbow paint', 'red paint', 'Stripe 6');
    const stripes = [...dialog.querySelectorAll('.stripes button')].map(b => b.ariaLabel);
    expect(stripes).toEqual(['Stripe 1 rainbow', 'Stripe 2 red', 'Stripe 3', 'Stripe 4', 'Stripe 5', 'Stripe 6 red']);
    tap('left seat 0');
    tap('Ramp');
    expect(said.at(-1)).toBe('toymaker.rolled');
    expect(saves.at(-1)?.shelf[0]).toMatchObject({ body: 'plank', length: 3, axles: 1, pairs: 1, wings: true, riders: [1, 0] });
    expect(dialog.querySelector('.shelf canvas')?.ariaLabel).toBe('train');
    tap('top', 'peg');
    expect(button('wheel').hidden).toBe(true);
    tap('spinning top');
    expect(said.at(-1)).toBe('toymaker.apart');
    expect(button('parts')).toBeTruthy();
    tap('Back');
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.toymaker')).toBeNull();
  });

  it('switches between the lesson and free play in one tap', () => {
    const { button, tap, said } = open({ done: 1, shelf: [] });
    expect(said).toEqual(['toymaker.balance']);
    tap('Free play');
    expect(said.at(-1)).toBe('toymaker.free');
    tap('Guided play');
    expect(said.at(-1)).toBe('toymaker.balance');
    expect(button('Help')).toBeTruthy();
  });
});
