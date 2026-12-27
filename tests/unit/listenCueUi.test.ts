import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUE_TIMING, WRONG_DELAY_MS, YOUR_TURN } from '../../src/core/listenCue';
import type { Tone } from '../../src/core/sound';
import { hangCurtains } from '../../src/ui/listenCue';

/*
 * The listening cue on a studio's page (src/ui/listenCue.ts): the games' curtain over a DOM
 * element, with the same rules (src/core/listenCue.ts). Wired into no studio yet.
 */
function page(n = 3) {
  document.body.innerHTML = `<div id="studio"><img id="guide">${Array.from({ length: n }, (_, i) => `<button class="answer" id="a${i}">${i}</button>`).join('')}</div>`;
  const answers = [...document.querySelectorAll<HTMLElement>('.answer')];
  const played: (readonly Tone[])[] = [];
  return { answers, guide: document.getElementById('guide')!, played, play: (t: readonly Tone[]) => void played.push(t) };
}
const curtains = () => [...document.querySelectorAll<HTMLElement>('.listen-cue-curtain')];

describe('the listening cue on a studio page', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('hangs a curtain in front of each answer, one after another, and the guide steps forward', () => {
    const p = page();
    const cue = hangCurtains(p.answers, { kind: 'opening', expectedMs: 6000, guide: p.guide, still: () => false, play: p.play });
    expect(cue.form).toBe('full');
    expect(curtains()).toHaveLength(3);
    for (const [i, a] of p.answers.entries()) {
      const c = a.querySelector<HTMLElement>('.listen-cue-curtain')!;
      expect(c.dataset.state).toBe('in');
      expect(c.dataset.way).toBe('drop');
      expect(c.getAttribute('aria-hidden')).toBe('true');
      expect(c.style.getPropertyValue('--cue-ms')).toBe(`${CUE_TIMING.full.inMs}ms`);
      expect(c.style.getPropertyValue('--cue-lag')).toBe(`${i * CUE_TIMING.full.stagger}ms`);
      expect(a.dataset.cue).toBe('hold');
    }
    expect(p.guide.classList.contains('listen-cue-guide')).toBe(true);
    expect(p.guide.dataset.cue).toBe('speaking');
    expect(p.played).toEqual([]);
  });

  it('a tap on a curtain does not reach the answer: the studio answers it', () => {
    const p = page();
    let held = 0;
    let answered = 0;
    p.answers[0]!.addEventListener('pointerdown', () => answered++);
    p.answers[0]!.addEventListener('click', () => answered++);
    hangCurtains(p.answers, { kind: 'ask', expectedMs: 2000, still: () => false, onHeldTap: () => held++ });
    const c = p.answers[0]!.querySelector<HTMLElement>('.listen-cue-curtain')!;
    c.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    c.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }));
    expect(held).toBe(1);
    expect(answered).toBe(0);
  });

  it('lift: "your turn" sounds once, each answer pops, and then nothing of the cue is left', async () => {
    const p = page();
    const cue = hangCurtains(p.answers, { kind: 'opening', expectedMs: 6000, guide: p.guide, still: () => false, play: p.play });
    const gone = cue.lift();
    expect(p.played).toEqual([YOUR_TURN.full]);
    expect(curtains().every((c) => c.dataset.state === 'out' && c.style.pointerEvents === 'none')).toBe(true);
    expect(p.answers.every((a) => a.dataset.cue === 'pop')).toBe(true);
    expect(p.guide.classList.contains('listen-cue-guide')).toBe(false);
    // A second lift is the same one: no second sound.
    void cue.lift();
    expect(p.played).toHaveLength(1);
    const t = CUE_TIMING.full;
    vi.advanceTimersByTime(2 * t.stagger + Math.max(t.outMs, t.popMs) - 1);
    expect(curtains()).toHaveLength(3);
    vi.advanceTimersByTime(1);
    await gone;
    expect(curtains()).toHaveLength(0);
    expect(document.querySelectorAll('.listen-cue-answer, .listen-cue-guide, [data-cue]')).toHaveLength(0);
    for (const a of p.answers) expect(a.getAttribute('style') ?? '').toBe('');
  });

  it('a round\'s question gets the short form and the short sound', () => {
    const p = page(2);
    const cue = hangCurtains(p.answers, { kind: 'ask', expectedMs: 1800, still: () => false, play: p.play });
    expect(cue.form).toBe('short');
    expect(curtains()[1]!.style.getPropertyValue('--cue-lag')).toBe(`${CUE_TIMING.short.stagger}ms`);
    void cue.lift();
    expect(p.played).toEqual([YOUR_TURN.short]);
  });

  it('after a wrong try the cloth fades in where it hangs, a moment later; nothing drops', () => {
    const p = page(1);
    hangCurtains(p.answers, { kind: 'wrong', expectedMs: 3000, still: () => false });
    expect(curtains()[0]!.dataset.way).toBe('fade');
    expect(curtains()[0]!.style.getPropertyValue('--cue-lag')).toBe(`${WRONG_DELAY_MS}ms`);
  });

  it('Calm: fades only, no stagger, and a glow that does not move when taps open', () => {
    const p = page();
    const cue = hangCurtains(p.answers, { kind: 'opening', expectedMs: 6000, guide: p.guide, still: () => true, play: p.play });
    expect(curtains().every((c) => c.dataset.way === 'fade' && c.style.getPropertyValue('--cue-lag') === '0ms')).toBe(true);
    expect(p.guide.dataset.cue).toBe('still');
    void cue.lift();
    expect(curtains().every((c) => c.dataset.way === 'fade')).toBe(true);
    expect(p.answers.every((a) => a.dataset.cue === 'glow')).toBe(true);
    expect(p.answers[0]!.style.getPropertyValue('--cue-pop')).toBe(`${CUE_TIMING.calm.popMs}ms`);
  });

  it('a wait too short to be seen hangs nothing and makes no sound', async () => {
    const p = page();
    const cue = hangCurtains(p.answers, { kind: 'other', expectedMs: 2000, play: p.play, still: () => false });
    expect(cue.form).toBe('guide');
    expect(curtains()).toHaveLength(0);
    const gone = cue.lift();
    vi.runAllTimers();
    await gone;
    expect(p.played).toEqual([]);
  });

  it('nothing opens (the studio is closing): the curtains go without a sound or a pop', async () => {
    const p = page();
    const cue = hangCurtains(p.answers, { kind: 'ask', expectedMs: 2000, play: p.play, still: () => false });
    const gone = cue.lift(false);
    expect(p.played).toEqual([]);
    expect(p.answers.every((a) => a.dataset.cue === 'hold')).toBe(true);
    vi.runAllTimers();
    await gone;
    expect(curtains()).toHaveLength(0);
  });
});
