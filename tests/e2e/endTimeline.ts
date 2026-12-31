import type { Page } from '@playwright/test';

/**
 * A stopwatch for the end of a game, kept in the page so the test runner's own delays do not count:
 * every tap, every mark the game sets on #game, every clip, device line and tone, each with the
 * page's clock. `endTimes` reads from it how long the child waited, after the last right answer,
 * to see and to hear that the whole game is done.
 */
export interface TimelineEvent {
  /** Milliseconds on the page's clock (performance.now). */
  t: number;
  type: 'tap' | 'mark' | 'clip' | 'clip-playing' | 'clip-end' | 'tts' | 'tone';
  key?: string;
  value?: string;
  /** A clip's file, a device line's words, or a tone's pitches. */
  what?: string;
}

/** How long the stand-in for device speech takes over a line: `base` ms, and `word` ms more for each word. */
export interface SpeechPace {
  base: number;
  word: number;
}
/** About as long as the words would take said aloud. */
export const SPOKEN_PACE: SpeechPace = { base: 300, word: 350 };

/**
 * Start the stopwatch before the page loads. With `speech`, device speech is replaced by a silent
 * stand-in that takes that long over each line (the test browser has no voices of its own).
 */
export async function recordTimeline(page: Page, opts: { speech?: SpeechPace } = {}): Promise<void> {
  await page.addInitScript((pace) => {
    const w = window as unknown as { __timeline: TimelineEvent[]; Audio: typeof Audio; AudioContext: typeof AudioContext };
    const log = (e: Omit<TimelineEvent, 't'>): void => void w.__timeline.push({ t: performance.now(), ...e });
    w.__timeline = [];
    window.addEventListener('pointerdown', () => log({ type: 'tap', value: document.getElementById('game')?.dataset.target ?? '' }), true);

    const watch = (): void => {
      const el = document.getElementById('game');
      if (!el) return void setTimeout(watch, 20);
      new MutationObserver((changes) => {
        for (const c of changes) {
          const key = c.attributeName ?? '';
          if (key.startsWith('data-')) log({ type: 'mark', key: key.slice(5), value: el.getAttribute(key) ?? '' });
        }
      }).observe(el, { attributes: true });
    };
    watch();

    const RealAudio = w.Audio;
    w.Audio = function (src?: string) {
      const a = new RealAudio(src);
      const what = (src ?? '').split('/').slice(-2).join('/');
      const play = a.play.bind(a);
      a.play = () => {
        log({ type: 'clip', what });
        return play();
      };
      a.addEventListener('playing', () => log({ type: 'clip-playing', what }));
      a.addEventListener('ended', () => log({ type: 'clip-end', what }));
      return a;
    } as unknown as typeof Audio;

    if (pace) {
      const synth = {
        speak(u: SpeechSynthesisUtterance) {
          log({ type: 'tts', what: u.text });
          setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), pace.base + pace.word * u.text.split(/\s+/).length);
        },
        cancel() {},
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    }

    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      private batch: number[] = [];
      createOscillator(): OscillatorNode {
        const osc = super.createOscillator();
        // A note's pitch is set for a time to come, so the oscillator's own value still reads its default: keep what was asked for.
        let freq = 0;
        const set = osc.frequency.setValueAtTime.bind(osc.frequency);
        osc.frequency.setValueAtTime = (value: number, at: number) => {
          freq ||= Math.round(value);
          return set(value, at);
        };
        const start = osc.start.bind(osc);
        osc.start = (when?: number) => {
          // The notes of one sound are scheduled together: log them as one event.
          if (!this.batch.length) queueMicrotask(() => log({ type: 'tone', what: this.batch.splice(0).join(' ') }));
          this.batch.push(freq);
          start(when);
        };
        return osc;
      }
    };
  }, opts.speech ?? null);
}

export async function timeline(page: Page): Promise<TimelineEvent[]> {
  return page.evaluate(() => (window as unknown as { __timeline: TimelineEvent[] }).__timeline);
}

/** Times from the last right answer, in page milliseconds (null: it never happened). */
export interface EndTimes {
  /** The "all done" cue came up (`data-all-done`). */
  cue: number | null;
  /** The finish sound. */
  sound: number | null;
  /** The star began to grow (`data-activity` = `<kind>:done`). */
  star: number | null;
  /** The first line spoken after the cue or the star, whichever is first. */
  line: number | null;
  /** The panel closed. */
  closed: number | null;
}

/** The tones of the finish sound (src/core/sound.ts Tones.allDone). */
const FINISH_TONES = '784 1047 1319 1568';
/** The finish sound begins here; a button's own click in the same moment is logged with it, in front. */
export const isFinishSound = (e: TimelineEvent): boolean => e.type === 'tone' && Boolean(e.what?.endsWith(FINISH_TONES));

/**
 * Read the end of one game from the stopwatch. The last right answer is the last tap on the marked
 * answer before the game showed it was over (the cue, or the star in a build without the cue).
 */
export function endTimes(events: readonly TimelineEvent[], kind: string): EndTimes & { tap: number; cueAt: number; starAt: number } {
  const at = (pred: (e: TimelineEvent) => boolean, from = 0): TimelineEvent | undefined => events.find((e) => e.t >= from && pred(e));
  const star = at((e) => e.type === 'mark' && e.key === 'activity' && e.value === `${kind}:done`);
  const cue = at((e) => e.type === 'mark' && e.key === 'all-done' && e.value === kind);
  const over = Math.min(cue?.t ?? Infinity, star?.t ?? Infinity);
  const taps = events.filter((e) => e.type === 'tap' && e.value && e.t <= over);
  const tap = taps.at(-1)?.t ?? NaN;
  const since = (e: TimelineEvent | undefined): number | null => (e ? Math.round(e.t - tap) : null);
  return {
    tap,
    // The page's own times of the cue and the star, unrounded: what is said in the same frame as the star comes after it.
    cueAt: cue?.t ?? NaN,
    starAt: star?.t ?? NaN,
    cue: since(cue),
    sound: since(at(isFinishSound, tap)),
    star: since(star),
    line: since(at((e) => e.type === 'clip-playing' || e.type === 'tts', over)),
    closed: since(at((e) => e.type === 'mark' && e.key === 'activity' && e.value === 'none', over)),
  };
}

/** What device speech was asked to say from `from` on (page milliseconds), in order. */
export function spokenFrom(events: readonly TimelineEvent[], from: number): string[] {
  return events.filter((e) => e.type === 'tts' && e.t >= from).map((e) => e.what ?? '');
}
