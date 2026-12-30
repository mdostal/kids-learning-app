// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openWeatherConductor } from '../../src/ui/weather';
import { NOTES, type WeatherSave } from '../../src/core/lantern/weather';
import type { Tone } from '../../src/core/sound';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; lines end at once; no motion (calm). */
function open(save?: WeatherSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: WeatherSave[] = [];
  const played: (readonly Tone[])[] = [];
  const svc = {
    progress: { child: { calm: true, weather: save }, setWeather: (s: WeatherSave) => saves.push(s) },
    lines: { say: (id: string) => (said.push(id), false), setSlot: () => {}, stop: () => {}, onSpeak: () => () => {} },
    sound: { play: (t: readonly Tone[]) => (played.push(t), true) },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openWeatherConductor(svc, resume);
  const dialog = document.querySelector('dialog.weather') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const sky = button('Sky');
  return { dialog, button, sky, said, saves, played, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the weather conductor dialog (PANT-2844)', () => {
  it('speaks each sky word; a wrong pick only repeats the cue', () => {
    const { button, said, saves, dialog, sky } = open();
    expect(dialog.ariaLabel).toBe('Sky Deck Weather Conductor');
    expect(dialog.dataset.lesson).toBe('words');
    expect(said).toEqual(['weather.word-cumulus']);
    button('sun').click();
    expect(said.at(-1)).toBe('weather.word-cumulus');
    expect(saves).toEqual([]);
    button('cumulus').click();
    expect(said.slice(-2)).toEqual(['weather.yes', 'weather.word-drizzle']);
    expect(sky.dataset.cumulus).toBe('true');
    for (const w of ['drizzle', 'flurry', 'breeze', 'aurora', 'sun']) button(w).click();
    expect(said.slice(-2)).toEqual(['weather.lesson', 'weather.cause-sun']);
    expect(dialog.dataset.lesson).toBe('causes');
    expect(saves.at(-1)?.step).toBe(1);
  });

  it('sun and rain paint a rainbow; finishing Guided Light opens free play', () => {
    const { button, said, sky, dialog, saves } = open({ step: 1 });
    expect(said).toEqual(['weather.cause-sun']);
    expect(sky.dataset.rainbow).toBe('false');
    button('sun').click();
    expect(sky.dataset.rainbow).toBe('true');
    expect(said.slice(-2)).toEqual(['weather.made-sun', 'weather.cause-breeze']);
    button('breeze').click();
    button('flurry').click();
    expect(said.slice(-2)).toEqual(['weather.made-flurry', 'weather.light']);
    expect(dialog.dataset.lesson).toBe('free');
    expect(saves.at(-1)?.step).toBe(2);
  });

  it('seasons and moods: help wiggles the right button, a wrong palette repeats the cue', () => {
    const { button, said, dialog } = open({ step: 2 });
    expect(said).toEqual(['weather.season-spring']);
    button('Help').click();
    expect(button('drizzle').classList.contains('hint')).toBe(true);
    for (const w of ['drizzle', 'sun', 'breeze', 'flurry']) button(w).click();
    expect(dialog.dataset.lesson).toBe('moods');
    expect(said.at(-1)).toBe('weather.mood-warm');
    button('sea').click();
    expect(said.at(-1)).toBe('weather.mood-warm');
    button('Help').click();
    expect(button('sunset').classList.contains('hint')).toBe(true);
    for (const p of ['sunset', 'frost', 'sea', 'peach']) button(p).click();
    expect(said.at(-1)).toBe('weather.all');
    expect(dialog.dataset.lesson).toBe('free');
  });

  it('free play: weather toggles, cloud shapes, sparks chime and the sky show plays them back', () => {
    vi.useFakeTimers();
    const { button, sky, said, saves, played } = open({ step: 2 });
    button('Free play').click();
    expect(said.at(-1)).toBe('weather.free');
    expect(button('Sky show').hidden).toBe(false);
    button('Sky show').click();
    expect(said.at(-1)).toBe('weather.first');
    button('flurry').click();
    expect(sky.dataset.flurry).toBe('true');
    expect(button('flurry').ariaPressed).toBe('true');
    button('heart cloud').click();
    expect(sky.dataset.cumulus).toBe('true');
    expect(sky.querySelector('.cloud path')).not.toBeNull();
    button('sunset').click();
    expect(sky.querySelectorAll('.aurora i').length).toBe(1);
    // jsdom has no layout, so a sky tap lands in the middle.
    sky.click();
    sky.click();
    expect(sky.querySelectorAll('.sparks i').length).toBe(2);
    expect(saves.at(-1)?.sky?.sparks).toEqual([{ x: 50, y: 50 }, { x: 50, y: 50 }]);
    const before = played.length;
    button('Sky show').click();
    expect(said.at(-1)).toBe('weather.show');
    vi.advanceTimersByTime(450);
    expect(sky.querySelector('.sparks i.lit')).not.toBeNull();
    vi.advanceTimersByTime(2000);
    expect(played.length).toBe(before + 2);
    expect(played.at(-1)?.[0].freq).toBe(NOTES[3]);
    expect(sky.querySelector('.sparks i.lit')).toBeNull();
    button('Clear').click();
    expect(sky.querySelectorAll('.sparks i').length).toBe(0);
    expect(said.at(-1)).toBe('weather.clear');
  });

  it('a sky tap in a lesson only repeats the cue, and closing saves and resumes the world', () => {
    const { sky, said, saves, resume, dismiss, dialog } = open();
    sky.click();
    expect(said).toEqual(['weather.word-cumulus', 'weather.word-cumulus']);
    expect(sky.querySelectorAll('.sparks i').length).toBe(0);
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(saves.length).toBe(1);
    expect(dialog.isConnected).toBe(false);
  });

  it('every control has a name a screen reader can speak', () => {
    const { dialog } = open();
    for (const b of dialog.querySelectorAll('button')) expect(b.ariaLabel).toBeTruthy();
  });
});
