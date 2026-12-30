// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openJeweler } from '../../src/ui/jeweler';
import { bare, type JewelerSave } from '../../src/core/lantern/jeweler';
import { Tones } from '../../src/core/sound';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sounds and saving are recorded; lines end at once; no motion (calm). */
function open(save?: JewelerSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const slots: Record<string, string>[] = [];
  const played: unknown[] = [];
  const saves: JewelerSave[] = [];
  let slot: Record<string, string> = {};
  const svc = {
    progress: { child: { calm: true, jeweler: save }, setJeweler: (s: JewelerSave) => saves.push(s) },
    lines: {
      say: (id: string) => (said.push(id), slots.push(slot), slot = {}, false),
      setSlot: (k: string, v: string) => { if (v) slot[k] = v; },
      stop: () => {},
      onSpeak: () => () => {},
    },
    sound: { play: (t: unknown) => (played.push(t), true) },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openJeweler(svc, resume);
  const dialog = document.querySelector('dialog.jeweler') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const cord = () => [...dialog.querySelectorAll('.cord .bead')].map(el => el.ariaLabel);
  return { dialog, button, cord, said, slots, played, saves, resume, dismiss };
}

afterEach(() => document.body.replaceChildren());

describe('the charm jeweler dialog (PANT-2840)', () => {
  it('names the beads and the clasp, with a clink or a click for each', () => {
    const { button, said, played, saves, dialog } = open();
    expect(said).toEqual(['jeweler.name-pearl']);
    button('bell').click();
    expect(said.at(-1)).toBe('jeweler.name-pearl');
    expect(played).toEqual([]);
    button('pearl').click();
    expect(played.at(-1)).toBe(Tones.clink);
    button('cube').click();
    expect(played.at(-1)).toBe(Tones.bead);
    button('star').click();
    button('bell').click();
    expect(said.at(-1)).toBe('jeweler.name-clasp');
    button('clasp').click();
    expect(said.slice(-2)).toEqual(['jeweler.done', 'jeweler.ab']);
    expect(saves.at(-1)?.step).toBe(1);
    expect(dialog.dataset.lesson).toBe('ab');
    expect(dialog.querySelector('.pattern')?.ariaLabel).toBe('pattern card: pearl, cube, pearl, cube');
  });

  it('copies the AB card: the next place glows, a wrong bead repeats the cue', () => {
    const { button, said, cord, dialog } = open({ step: 1 });
    expect(said).toEqual(['jeweler.ab']);
    expect(cord()).toEqual(['empty', 'empty', 'empty', 'empty']);
    expect(dialog.querySelector('.cord .bead')?.classList.contains('hint')).toBe(true);
    button('cube').click();
    expect(said.at(-1)).toBe('jeweler.ab');
    button('pearl').click();
    expect(said.at(-1)).toBe('jeweler.next');
    button('cube').click();
    button('pearl').click();
    button('cube').click();
    expect(said.at(-1)).toBe('jeweler.clasp');
    expect(cord()).toEqual(['pearl', 'cube', 'pearl', 'cube']);
    button('clasp').click();
    expect(said.slice(-2)).toEqual(['jeweler.done', 'jeweler.abb']);
  });

  it('the mirror necklace shines the partner across the shell', () => {
    const { button, said, cord, dialog } = open({ step: 3 });
    expect(said).toEqual(['jeweler.mirror']);
    expect(cord()).toEqual(['pearl', 'star', 'cube', 'shell', 'empty', 'empty', 'empty']);
    const beads = [...dialog.querySelectorAll('.cord .bead')];
    expect(beads[2].classList.contains('mirror')).toBe(true);
    expect(beads[4].classList.contains('hint')).toBe(true);
    button('cube').click();
    expect(said.at(-1)).toBe('jeweler.mirror-next');
    expect(dialog.querySelectorAll('.cord .bead')[1].classList.contains('mirror')).toBe(true);
  });

  it('counts beads onto the wrist out loud, then the clasp', () => {
    const { button, said, slots, dialog } = open({ step: 4 });
    expect(said).toEqual(['jeweler.wrist']);
    button('clasp').click();
    expect(said.at(-1)).toBe('jeweler.wrist');
    for (let i = 1; i < 5; i++) {
      button('star').click();
      expect(said.at(-1)).toBe('jeweler.count');
      expect(slots.at(-1)).toEqual({ n: String(i) });
    }
    button('bell').click();
    expect(said.at(-1)).toBe('jeweler.full');
    expect(dialog.querySelector('.wrist')?.ariaLabel).toBe('wrist: 5 of 5 beads');
    button('clasp').click();
    expect(said.at(-1)).toBe('jeweler.all');
    expect(button('Guided play').hidden).toBe(false);
  });

  it('free play strings, changes the cord, clasps and wraps a gift for a friend', () => {
    const { button, said, slots, saves, cord, resume, dismiss } = open({ step: 3 });
    button('Free play').click();
    expect(said.at(-1)).toBe('jeweler.free');
    button('Wrap').click();
    expect(said.at(-1)).toBe('jeweler.not-closed');
    button('heart').click();
    expect(said.at(-1)).toBe('jeweler.pick');
    expect(slots.at(-1)).toEqual({ piece: 'heart' });
    button('shell').click();
    button('Undo').click();
    expect(said.at(-1)).toBe('jeweler.undo');
    button('green cord').click();
    expect(button('green cord').ariaPressed).toBe('true');
    button('clasp').click();
    expect(said.at(-1)).toBe('jeweler.closed');
    expect(slots.at(-1)).toEqual({ friend: 'Wick' });
    expect(cord()).toEqual(['heart', 'clasp']);
    button('Wrap').click();
    expect(said.at(-1)).toBe('jeweler.wrap');
    expect(saves.at(-1)?.gifts).toEqual([{ strand: { cord: 'green', beads: ['heart'], closed: true }, to: 'wick' }]);
    expect(saves.at(-1)?.strand).toEqual(bare('green'));
    expect(document.querySelector('[aria-label="gift for Wick"]')).not.toBeNull();
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('help wiggles the right part; guided hides the free-play tools', () => {
    const { button, said } = open({ step: 2 });
    button('Help').click();
    expect(said.at(-1)).toBe('jeweler.help');
    expect(button('star').classList.contains('hint')).toBe(true);
    for (const name of ['Undo', 'Wrap', 'Clear', 'red cord']) expect(button(name).hidden).toBe(true);
  });
});
