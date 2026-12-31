import { afterEach, describe, expect, it, vi } from 'vitest';
import { openFloatCart } from '../../src/ui/floatCart';
import type { CartSave } from '../../src/core/lantern/floatCart';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; no motion (calm). */
function open(save?: CartSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: CartSave[] = [];
  const svc = {
    progress: { child: { calm: true }, cart: save, setCart: (s: CartSave) => saves.push(s) },
    lines: { say: (id: string) => said.push(id), setSlot: () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openFloatCart(svc, resume);
  const dialog = document.querySelector('dialog.float-cart') as HTMLDialogElement;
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

describe('the float cart dialog', () => {
  it('teaches colours, counting and warm or cold, then orders from memory, then opens free play', () => {
    vi.useFakeTimers();
    const { button, tap, said, saves, dialog } = open();
    expect(said).toEqual(['cart.pink']);
    // Only the scoops show in Guided Light, and the right colour glows.
    expect(button('cocoa').hidden).toBe(true);
    expect(button('Cold').hidden).toBe(true);
    expect(button('strawberry scoop').classList.contains('hint')).toBe(true);
    tap('lemon scoop');
    expect(said.at(-1)).toBe('cart.pink');
    tap('strawberry scoop');
    expect(said.at(-1)).toBe('cart.serve');
    expect(button('Bell').classList.contains('hint')).toBe(true);
    tap('Bell');
    expect(said.at(-1)).toBe('cart.served');
    vi.advanceTimersByTime(3500);
    expect(said.at(-1)).toBe('cart.green');
    tap('mint scoop', 'Bell');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('cart.three');
    // Each scoop is counted out loud.
    tap('lemon scoop', 'grape scoop', 'orange scoop');
    expect(said.slice(-3)).toEqual(['cart.n1', 'cart.n2', 'cart.n3']);
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('cart.serve');
    tap('Bell');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('cart.five');
    tap('mint scoop', 'mint scoop', 'mint scoop', 'mint scoop', 'mint scoop');
    expect(said.at(-1)).toBe('cart.n5');
    tap('Bell');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('cart.sort-sorbet');
    expect(button('mint scoop').hidden).toBe(true);
    expect(button('Cold').classList.contains('hint')).toBe(true);
    tap('Warm');
    expect(said.at(-1)).toBe('cart.sort-sorbet');
    tap('Cold');
    expect(said.at(-1)).toBe('cart.cold');
    vi.runOnlyPendingTimers();
    tap('Warm');
    expect(said.at(-1)).toBe('cart.warm');
    vi.runOnlyPendingTimers();
    tap('Cold');
    vi.runOnlyPendingTimers();
    tap('Warm');
    expect(said.at(-1)).toBe('cart.light');
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(1);
    expect(said.at(-1)).toBe('cart.order1');
    // The order's next layer does not glow: remembering it is the lesson.
    expect(button('lemon scoop').classList.contains('hint')).toBe(false);
    expect(button('cocoa').hidden).toBe(false);
    tap('lemon scoop');
    expect(said.at(-1)).toBe('cart.middle');
    tap('Repeat');
    expect(said.at(-1)).toBe('cart.order1');
    tap('blueberry scoop');
    expect(said.at(-1)).toBe('cart.middle');
    tap('strawberry scoop', 'blueberry scoop');
    expect(said.at(-1)).toBe('cart.serve');
    tap('Bell');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('cart.order2');
    tap('cocoa', 'whipped cream', 'marshmallow', 'Bell');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('cart.order3');
    tap('mint scoop', 'grape scoop', 'whipped cream', 'Bell');
    expect(said.at(-1)).toBe('cart.deeper');
    vi.runAllTimers();
    expect(said.at(-1)).toBe('cart.free');
    expect(saves.at(-1)?.done).toBe(2);
    expect(saves.at(-1)?.counter.length).toBe(7);
    expect(dialog.querySelectorAll('.counter canvas').length).toBe(7);
    expect(button('Guided play').hidden).toBe(false);
  });

  it('free play: cocoa swaps in a mug, towers top out, slurp and serve; leaving resumes the world', () => {
    const { button, tap, said, saves, resume, dialog } = open({ done: 2, counter: [] });
    expect(said).toEqual(['cart.free']);
    tap('Bell');
    expect(said.at(-1)).toBe('cart.empty');
    tap('cocoa', 'marshmallow', 'cinnamon stick');
    expect(button('hot cocoa').ariaLabel).toBe('hot cocoa');
    tap('hot cocoa');
    expect(said.at(-1)).toBe('cart.slurp');
    for (let i = 0; i < 10; i++) tap('grape scoop');
    expect(said.at(-1)).toBe('cart.slurp');
    tap('grape scoop');
    expect(said.at(-1)).toBe('cart.tall');
    tap('Bell');
    expect(saves.at(-1)?.counter[0].layers.length).toBe(10);
    expect(dialog.querySelector('.counter canvas')?.ariaLabel).toBe('scoop tower');
    tap('Back');
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.float-cart')).toBeNull();
  });

  it('switches between the lesson and free play in one tap', () => {
    const { button, tap, said } = open({ done: 1, counter: [] });
    expect(said).toEqual(['cart.order1']);
    tap('Free play');
    expect(said.at(-1)).toBe('cart.free');
    tap('Guided play');
    expect(said.at(-1)).toBe('cart.order1');
    expect(button('Help')).toBeTruthy();
  });
});
