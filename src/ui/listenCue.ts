/**
 * The listening cue for a studio's page (backlog t-117; the rules are in src/core/listenCue.ts, the
 * games' own drawing in src/scenes/activities/listenCue.ts).
 *
 * A studio is a web page laid over the game, with its own voice. While that voice has to be heard
 * out, `hangCurtains` hangs the games' curtain in front of each answer the studio names: the same
 * thin lilac cloth on a rod between a striped band and a striped hem, the same timings, and the
 * same "your turn" when `lift()` takes it away. The curtain takes the taps meant for the answer
 * under it (`onHeldTap`: the studio's guide answers, as in a game), and when it is lifted nothing
 * of it is left on the page.
 *
 * It is wired into no studio yet (docs/dev.md "The listening cue": how a studio uses it).
 */
import type { HoldKind } from '../core/listen';
import { cueForm, cueTiming, WRONG_DELAY_MS, YOUR_TURN, type CueForm } from '../core/listenCue';
import { reducedMotion } from '../core/motion';
import type { Tone } from '../core/sound';
import './listenCue.css';

export interface DomCueOptions {
  /** What is being waited for, as in a game: an `opening`, a round's `ask`, the hint after a `wrong` try. */
  kind: HoldKind;
  /** How long the wait is expected to last (ms): a wait too short to be seen changes nothing. */
  expectedMs: number;
  /** The studio's guide picture: bigger, with a glow, while she speaks. */
  guide?: HTMLElement | null;
  /** Calm, or the device asks for reduced motion: fades only. Asked when the curtains are hung and when they are lifted. */
  still?: () => boolean;
  /** Plays "your turn" (the studio's `sound.play`). */
  play?: (tones: readonly Tone[]) => void;
  /** A tap landed on a curtain: it counts for nothing, and the studio answers it (a soft sound, the guide bobs). */
  onHeldTap?: () => void;
}

export interface DomCue {
  /** The form this wait got (src/core/listenCue.ts). `guide`: no curtain was hung, only the guide shows the wait. */
  readonly form: CueForm;
  /**
   * The wait is over: the curtains go up, "your turn" sounds and each answer pops, unless `fanfare`
   * is false (nothing opens: the studio is closing). Resolves when nothing of the cue is left.
   */
  lift(fanfare?: boolean): Promise<void>;
}

const CURTAIN = 'listen-cue-curtain';
const ANSWER = 'listen-cue-answer';
const GUIDE = 'listen-cue-guide';

/** Hang a curtain in front of each answer until `lift()`. */
export function hangCurtains(answers: Iterable<HTMLElement>, o: DomCueOptions): DomCue {
  const still = o.still ?? (() => reducedMotion());
  const form = cueForm(o.kind, o.expectedMs);
  const list = form === 'guide' ? [] : [...answers];
  const hung: { answer: HTMLElement; curtain: HTMLElement; madeRelative: boolean }[] = [];
  const calm = still();
  const t = cueTiming(form, calm);
  list.forEach((answer, i) => {
    const curtain = document.createElement('span');
    curtain.className = CURTAIN;
    curtain.setAttribute('aria-hidden', 'true');
    curtain.dataset.state = 'in';
    // After a wrong try, and in Calm, the cloth fades in where it hangs: nothing comes down on the answer just tapped.
    curtain.dataset.way = calm || o.kind === 'wrong' ? 'fade' : 'drop';
    curtain.style.setProperty('--cue-ms', `${t.inMs}ms`);
    curtain.style.setProperty('--cue-lag', `${i * t.stagger + (o.kind === 'wrong' && !calm ? WRONG_DELAY_MS : 0)}ms`);
    curtain.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      o.onHeldTap?.();
    });
    curtain.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    // The curtain is laid over its answer, so the answer has to be a positioned box.
    const madeRelative = typeof getComputedStyle === 'function' && getComputedStyle(answer).position === 'static';
    if (madeRelative) answer.style.position = 'relative';
    answer.classList.add(ANSWER);
    answer.dataset.cue = 'hold';
    answer.append(curtain);
    hung.push({ answer, curtain, madeRelative });
  });
  if (o.guide) {
    o.guide.classList.add(GUIDE);
    o.guide.dataset.cue = calm ? 'still' : 'speaking';
  }

  let lifted: Promise<void> | null = null;
  const clear = (): void => {
    for (const h of hung) {
      h.curtain.remove();
      h.answer.classList.remove(ANSWER);
      delete h.answer.dataset.cue;
      if (h.madeRelative) h.answer.style.position = '';
    }
    hung.length = 0;
  };
  return {
    form,
    lift(fanfare = true) {
      if (lifted) return lifted;
      if (o.guide) {
        o.guide.classList.remove(GUIDE);
        delete o.guide.dataset.cue;
      }
      const calmNow = still();
      const out = cueTiming(form, calmNow);
      const shown = fanfare && form !== 'guide';
      if (shown) o.play?.(YOUR_TURN[form === 'full' ? 'full' : 'short']);
      hung.forEach((h, i) => {
        h.curtain.dataset.state = 'out';
        h.curtain.dataset.way = calmNow ? 'fade' : 'drop';
        h.curtain.style.setProperty('--cue-ms', `${out.outMs}ms`);
        h.curtain.style.setProperty('--cue-lag', `${i * out.stagger}ms`);
        // Taps count from the first moment of the way out.
        h.curtain.style.pointerEvents = 'none';
        if (shown) {
          h.answer.dataset.cue = calmNow ? 'glow' : 'pop';
          h.answer.style.setProperty('--cue-pop', `${out.popMs}ms`);
          h.answer.style.setProperty('--cue-lag', `${i * out.stagger}ms`);
        }
      });
      const gone = Math.max(0, hung.length - 1) * out.stagger + Math.max(out.outMs, shown ? out.popMs : 0);
      lifted = new Promise<void>((done) => {
        setTimeout(() => {
          for (const h of hung) {
            h.answer.style.removeProperty('--cue-pop');
            h.answer.style.removeProperty('--cue-lag');
          }
          clear();
          done();
        }, gone);
      });
      return lifted;
    },
  };
}
