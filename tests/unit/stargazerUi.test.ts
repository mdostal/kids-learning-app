// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openStargazer } from '../../src/ui/stargazer';
import { LIGHT, SKY, lessons, type StargazerSave } from '../../src/core/lantern/stargazer';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech and saving are recorded; lines end at once; no motion (calm). */
function open(save?: StargazerSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const slots: Record<string, string>[] = [];
  const saves: StargazerSave[] = [];
  let slot: Record<string, string> = {};
  const svc = {
    progress: { child: { calm: true, stargazer: save }, setStargazer: (s: StargazerSave) => saves.push(s) },
    lines: {
      say: (id: string) => (said.push(id), slots.push(slot), slot = {}, false),
      setSlot: (k: string, v: string) => { if (v) slot[k] = v; },
      stop: () => {},
      onSpeak: () => () => {},
    },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openStargazer(svc, resume);
  const dialog = document.querySelector('dialog.stargazer') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const star = (i: number) => button(`star ${i + 1}`);
  return { dialog, button, star, said, slots, saves, resume, dismiss };
}

afterEach(() => document.body.replaceChildren());

describe('the stargazer dialog (PANT-2849)', () => {
  it('joins the kite star by star, counting aloud; a wrong star repeats the cue', () => {
    const { star, said, slots, saves, dialog } = open();
    expect(dialog.dataset.lesson).toBe('kite');
    expect(said).toEqual(['stargazer.kite']);
    expect(star(0).classList.contains('hint')).toBe(true);
    star(2).click();
    expect(said.at(-1)).toBe('stargazer.kite');
    star(0).click();
    expect(said.at(-1)).toBe('stargazer.count');
    expect(slots.at(-1)).toEqual({ n: '1' });
    expect(star(1).classList.contains('hint')).toBe(true);
    star(1).click();
    star(2).click();
    star(3).click();
    expect(slots.at(-1)).toEqual({ n: '4' });
    expect(dialog.querySelectorAll('.joins line')).toHaveLength(3);
    star(0).click();
    expect(said.slice(-2)).toEqual(['stargazer.joined', 'stargazer.crown']);
    expect(slots.at(-2)).toEqual({ n: '4', shape: 'kite' });
    expect(dialog.dataset.lesson).toBe('crown');
    expect(saves.at(-1)?.step).toBe(1);
  });

  it('the moon lesson shows the moon buttons and grows the moon; finishing every lesson opens free play', () => {
    const { button, said, dialog } = open({ step: lessons.length - 1 });
    expect(said).toEqual(['stargazer.moon-crescent']);
    expect(button('crescent moon').hidden).toBe(false);
    expect(button('Make stars').hidden).toBe(true);
    button('full moon').click();
    expect(said.at(-1)).toBe('stargazer.moon-crescent');
    button('crescent moon').click();
    expect(said.at(-1)).toBe('stargazer.moon-half');
    button('half moon').click();
    button('full moon').click();
    expect(said.at(-1)).toBe('stargazer.all');
    expect(dialog.dataset.lesson).toBe('free');
  });

  it('help wiggles the glowing star', () => {
    const { button, star, said } = open({ step: 1 });
    button('Help').click();
    expect(said.at(-1)).toBe('stargazer.help');
    expect(star(0).classList.contains('hint')).toBe(true);
  });

  it('free play joins stars, places a star, paints a cloud, names a creature and clears', () => {
    const { button, star, said, saves, dialog, dismiss, resume } = open({ step: LIGHT });
    button('Free play').click();
    expect(said.at(-1)).toBe('stargazer.free');
    expect(dialog.querySelectorAll('.star')).toHaveLength(SKY.length);
    star(0).click();
    expect(said.at(-1)).toBe('stargazer.hold');
    expect(star(0).ariaPressed).toBe('true');
    star(1).click();
    expect(saves.at(-1)?.sky?.lines).toEqual([[0, 1]]);
    const sky = dialog.querySelector('.sky') as HTMLElement;
    sky.getBoundingClientRect = () => ({ left: 0, top: 0, width: 160, height: 100 }) as DOMRect;
    sky.dispatchEvent(new MouseEvent('click', { clientX: 40, clientY: 50, bubbles: true }));
    expect(dialog.querySelectorAll('.star')).toHaveLength(SKY.length + 1);
    button('violet cloud').click();
    expect(said.at(-1)).toBe('stargazer.pick-nebula');
    sky.dispatchEvent(new MouseEvent('click', { clientX: 80, clientY: 20, bubbles: true }));
    expect(saves.at(-1)?.sky?.nebulae).toEqual([{ x: 80, y: 20, color: 'violet' }]);
    expect(dialog.querySelectorAll('ellipse')).toHaveLength(1);
    button('dragon').click();
    expect(said.at(-1)).toBe('stargazer.named');
    expect(dialog.querySelector('.creature')?.textContent).toBe('🐉');
    button('Clear').click();
    expect(said.at(-1)).toBe('stargazer.clear');
    expect(dialog.querySelectorAll('.star')).toHaveLength(SKY.length);
    expect(dialog.querySelector('.creature')?.textContent).toBe('');
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog.stargazer')).toBeNull();
  });

  it('every touch target is a labelled button, and guided play hides the free-play tools', () => {
    const { dialog, button } = open();
    for (const b of dialog.querySelectorAll('button')) expect(b.ariaLabel).toBeTruthy();
    expect(button('Clear').hidden).toBe(true);
    expect(button('owl').hidden).toBe(true);
    expect(button('pink cloud').hidden).toBe(true);
  });
});
