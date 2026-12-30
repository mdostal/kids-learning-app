import { afterEach, describe, expect, it, vi } from 'vitest';
import { openPuppetTheater } from '../../src/ui/theater';
import { LIGHT, type TheaterSave } from '../../src/core/lantern/theater';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; speech ends at once; no motion (calm). */
function open(theater?: TheaterSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const slots: Record<string, string>[] = [];
  const saves: TheaterSave[] = [];
  const played: unknown[] = [];
  let slot: Record<string, string> = {};
  const svc = {
    progress: { child: { calm: true, theater }, setTheater: (s: TheaterSave) => saves.push(s) },
    lines: {
      say: (id: string) => { said.push(id); slots.push(slot); slot = {}; return false; },
      setSlot: (k: string, v: string) => { if (v) slot[k] = v; },
      stop: () => {},
      onSpeak: () => () => {},
    },
    sound: { play: (t: unknown) => played.push(t) },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openPuppetTheater(svc, resume);
  const dialog = document.querySelector('dialog.theater') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const tap = (...names: string[]) => { for (const n of names) button(n).click(); };
  return { dialog, button, tap, said, slots, saves, played, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the puppet theater dialog (PANT-2841)', () => {
  it('names the story words, then lays the story cards in order', () => {
    const { dialog, button, tap, said } = open();
    expect(dialog.dataset.lesson).toBe('words');
    expect(said).toEqual(['theater.words-setting']);
    expect(button('Backdrop').classList.contains('hint')).toBe(true);
    expect(button('Record').hidden).toBe(true);
    tap('place 2');
    expect(said.at(-1)).toBe('theater.words-setting');
    tap('Backdrop');
    expect(said.at(-1)).toBe('theater.words-character');
    expect(button('place 2').classList.contains('hint')).toBe(true);
    tap('place 2');
    expect(said.at(-1)).toBe('theater.words-prop');
    tap('prop 2');
    expect(dialog.dataset.lesson).toBe('order');
    expect(said.at(-1)).toBe('theater.order-0');
    // The cards show the end, the beginning, the middle; tap beginning, middle, end.
    expect(['card 1', 'card 2', 'card 3'].map(c => button(c).textContent)).toEqual(['🌻', '🌱', '🌿']);
    tap('card 1');
    expect(said.at(-1)).toBe('theater.order-0');
    tap('card 2');
    expect(button('card 2').dataset.laid).toBe('1');
    expect(said.at(-1)).toBe('theater.order-1');
    tap('card 3', 'card 1');
    expect(said.slice(-2)).toEqual(['theater.told', 'theater.order-0']);
    expect(button('card 1').textContent).toBe('🐥');
  });

  it('closer to the lamp makes the shadow bigger, and the shadows open free play', () => {
    const { dialog, button, tap, said, saves } = open({ step: 2 });
    expect(dialog.dataset.lesson).toBe('shadow');
    expect(said).toEqual(['theater.shadow-big']);
    const shadow = dialog.querySelector('.shadow') as HTMLElement;
    const before = Number(shadow.style.scale);
    tap('Closer to the light');
    expect(said.at(-1)).toBe('theater.bigger');
    expect(Number(shadow.style.scale)).toBeGreaterThan(before);
    tap('Closer to the light', 'Closer to the light');
    expect(said.at(-1)).toBe('theater.shadow-small');
    tap('Back to the sheet', 'Back to the sheet', 'Back to the sheet');
    expect(said.at(-1)).toBe('theater.light');
    expect(saves.at(-1)?.step).toBe(LIGHT);
    expect(dialog.dataset.lesson).toBe('free');
    expect(button('Record').hidden).toBe(false);
  });

  it('a fable asks for the weather backdrop and the feeling prop, and the actor bows', () => {
    const { dialog, button, tap, said, slots } = open({ step: LIGHT });
    expect(dialog.dataset.lesson).toBe('pip');
    expect(said).toEqual(['theater.pip-0']);
    tap('rainy');
    expect(said.at(-1)).toBe('theater.pip-0');
    tap('sunny');
    expect(said.at(-1)).toBe('theater.feel-happy');
    expect(slots.at(-1)).toEqual({ actor: 'Pip' });
    tap('Help');
    expect(button('balloon').classList.contains('hint')).toBe(true);
    tap('balloon');
    expect(button('prop 2').textContent).toBe('🎈');
    tap('rainy', 'teddy', 'night', 'bed');
    expect(said.slice(-2)).toEqual(['theater.bow', 'theater.bramble-0']);
    expect(dialog.dataset.lesson).toBe('bramble');
  });

  it('free play: casts actors and props, says silly lines, records a show and plays it back', () => {
    vi.useFakeTimers();
    const { dialog, button, tap, said, slots, saves, played } = open({ step: 0 });
    tap('Free play');
    expect(dialog.dataset.lesson).toBe('free');
    expect(said.at(-1)).toBe('theater.free');
    tap('Play');
    expect(said.at(-1)).toBe('theater.none');
    tap('teddy', 'place 1');
    expect(said.at(-1)).toBe('theater.first');
    tap('fox');
    expect(button('fox').ariaPressed).toBe('true');
    tap('place 1');
    expect(button('place 1').textContent).toBe('🦊');
    expect(button('fox').ariaPressed).toBe('false');
    tap('Record');
    expect(said.at(-1)).toBe('theater.record');
    tap('teddy', 'place 1', 'place 1', 'drum', 'Applause', 'Curtain');
    expect(said.at(-1)).toBe('theater.close');
    expect(dialog.querySelector('.stage')!.getAttribute('data-open')).toBe('false');
    tap('Record');
    expect(said.at(-1)).toBe('theater.stop');
    expect(saves.at(-1)?.show?.cues.map(c => c.kind)).toEqual(['prop', 'say', 'effect', 'clap', 'curtain']);
    tap('Curtain');
    const heard = said.length;
    const sounds = played.length;
    tap('Play');
    expect(dialog.dataset.replay).toBe('true');
    // Replaying starts from the stage as it was when recording began, with the curtain open.
    expect(dialog.querySelector('.stage')!.getAttribute('data-open')).toBe('true');
    expect(button('prop 1').hidden).toBe(true);
    tap('owl', 'place 2');
    expect(button('place 2').textContent).toBe('');
    vi.advanceTimersByTime(800 * 6);
    expect(said.slice(heard)).toEqual(['theater.play', 'theater.silly-0', 'theater.close']);
    expect(slots.at(-2)).toEqual({ actor: 'fox' });
    expect(played.length - sounds).toBeGreaterThanOrEqual(5);
    expect(dialog.dataset.replay).toBe('false');
    tap('Clear');
    expect(button('place 1').textContent).toBe('');
    expect(said.at(-1)).toBe('theater.clear');
  });

  it('closing keeps the theater and resumes the cabin', () => {
    const { dialog, tap, saves, resume } = open({ step: LIGHT + 1 });
    tap('Back');
    expect(resume).toHaveBeenCalledOnce();
    expect(saves.at(-1)?.step).toBe(LIGHT + 1);
    expect(dialog.isConnected).toBe(false);
  });
});
