import { afterEach, describe, expect, it, vi } from 'vitest';
import { openClayHut } from '../../src/ui/clay';
import type { ClaySave } from '../../src/core/lantern/clay';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; no motion (calm). */
function open(save?: ClaySave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: ClaySave[] = [];
  const svc = {
    progress: { child: { calm: true }, clay: save, setClay: (s: ClaySave) => saves.push(s) },
    lines: { say: (id: string) => said.push(id), setSlot: () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openClayHut(svc, resume);
  const dialog = document.querySelector('dialog.clay') as HTMLDialogElement;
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

describe('the clay hut dialog', () => {
  it('teaches the shape words, then glazes and borders, then opens free play and keeps the shelf', () => {
    vi.useFakeTimers();
    const { button, tap, said, saves, dialog } = open();
    expect(said).toEqual(['clay.tall']);
    // Only the shaping tools show in Guided Light, and the right one glows.
    expect(button('red glaze').hidden).toBe(true);
    expect(button('tall').classList.contains('hint')).toBe(true);
    tap('wide');
    expect(said.at(-1)).toBe('clay.tall');
    tap('tall');
    expect(said.at(-1)).toBe('clay.kiln');
    expect(button('Kiln').classList.contains('hint')).toBe(true);
    tap('Kiln');
    expect(said.at(-1)).toBe('clay.fired');
    vi.advanceTimersByTime(4000);
    expect(said.at(-1)).toBe('clay.wide');
    tap('wide', 'Kiln', 'flat', 'Kiln', 'round', 'Kiln');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('clay.handle');
    tap('tall', 'handle', 'Kiln');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('clay.spout');
    tap('round', 'handle', 'spout');
    expect(said.at(-1)).toBe('clay.kiln');
    tap('Kiln');
    expect(said.at(-1)).toBe('clay.light');
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(1);
    expect(said.at(-1)).toBe('clay.blue');
    expect(button('tall').hidden).toBe(true);
    tap('red glaze');
    expect(said.at(-1)).toBe('clay.blue');
    tap('navy glaze');
    expect(said.at(-1)).toBe('clay.border');
    expect(button('Rim 5').classList.contains('hint')).toBe(true);
    tap('flower stamp');
    expect(said.at(-1)).toBe('clay.border');
    // Tapping the glowing rim place alone stamps what the pattern wants.
    tap('Rim 5', 'flower stamp', 'leaf stamp', 'flower stamp', 'Kiln');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('clay.warm');
    tap('pink glaze', 'star stamp', 'Rim 5', 'Rim 6', 'Rim 7', 'Rim 8', 'Kiln');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('clay.green');
    tap('green glaze');
    expect(said.at(-1)).toBe('clay.border3');
    tap('leaf stamp', 'shell stamp', 'star stamp', 'leaf stamp', 'shell stamp', 'Kiln');
    expect(said.at(-1)).toBe('clay.deeper');
    vi.runAllTimers();
    expect(said.at(-1)).toBe('clay.free');
    expect(saves.at(-1)?.done).toBe(2);
    expect(saves.at(-1)?.shelf.length).toBe(9);
    expect(dialog.querySelectorAll('.shelf canvas').length).toBe(9);
    expect(button('Guided play').hidden).toBe(false);
  });

  it('free play: shape, glaze, stamp, squish and fire; leaving resumes the world', () => {
    const { button, tap, said, saves, resume, dialog } = open({ done: 2, shelf: [] });
    expect(said).toEqual(['clay.free']);
    tap('Kiln');
    expect(said.at(-1)).toBe('clay.lump');
    tap('wide', 'handle', 'rainbow glaze', 'star stamp', 'Rim 4');
    const rim = [...dialog.querySelectorAll('.rim button')].map(b => b.ariaLabel);
    expect(rim).toEqual(['Rim 1 star', 'Rim 2', 'Rim 3', 'Rim 4 star', 'Rim 5', 'Rim 6', 'Rim 7', 'Rim 8']);
    expect(button('mug').ariaLabel).toBe('mug');
    tap('mug');
    expect(said.at(-1)).toBe('clay.squish');
    expect(button('lump').ariaLabel).toBe('lump');
    tap('snail', 'yellow glaze', 'Kiln');
    expect(saves.at(-1)?.shelf).toEqual([{ form: 'snail', handle: false, spout: false, glaze: 'yellow', rim: Array(8).fill(null) }]);
    expect(dialog.querySelector('.shelf canvas')?.ariaLabel).toBe('snail');
    tap('Back');
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.clay')).toBeNull();
  });

  it('switches between the lesson and free play in one tap', () => {
    const { button, tap, said } = open({ done: 1, shelf: [] });
    expect(said).toEqual(['clay.blue']);
    tap('Free play');
    expect(said.at(-1)).toBe('clay.free');
    tap('Guided play');
    expect(said.at(-1)).toBe('clay.blue');
    expect(button('Help')).toBeTruthy();
  });
});
