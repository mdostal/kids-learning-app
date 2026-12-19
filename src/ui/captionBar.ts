import { CAPTION, captionChunks, captionEndsAt, captionPlace, captionsOn, chunkTimes } from '../core/captions';
import type { CaptionListener, SpeakListener } from '../core/lines';

/**
 * The caption bubble (ui-redo slice 5, AC2): the words of every spoken line in
 * the top bar's free middle, with a sound-wave mark, for a child who can't
 * hear and for a muted tablet. It is drawn on the page (crisp text that wraps)
 * in a stage the game's design size laid over the canvas by the mirror layer,
 * so it sits in the same place at every screen size. The rules are in
 * src/core/captions.ts.
 *
 * It is `aria-hidden`: a screen reader user hears the guide already, and the
 * words twice would be a lot for a four-year-old. It takes no taps.
 */

export interface CaptionDeps {
  onCaption(fn: CaptionListener): () => void;
  onSpeak(fn: SpeakListener): () => void;
  /** The grown-ups' "Show words when the guide talks" switch for the child playing now. */
  captions(): boolean;
  muted(): boolean;
  /** A game's name plate is up in the top bar's middle. */
  plate(): boolean;
  /** Tell the page (data-caption, data-caption-place) for the tests. */
  mark(key: string, value: string): void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

const SVG = 'http://www.w3.org/2000/svg';

/** A sound-wave mark: five rounded bars on a sky-blue disc (the map's hear button draws the same). */
function waveMark(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 44 44');
  svg.setAttribute('aria-hidden', 'true');
  const disc = document.createElementNS(SVG, 'circle');
  for (const [k, v] of [['cx', '22'], ['cy', '22'], ['r', '21'], ['fill', '#4aa3df']]) disc.setAttribute(k, v);
  svg.append(disc);
  for (const [x, h] of [[9, 6], [15, 16], [21, 26], [27, 16], [33, 6]] as const) {
    const bar = document.createElementNS(SVG, 'rect');
    for (const [k, v] of [['x', x], ['y', 22 - h / 2], ['width', 4], ['height', h], ['rx', 2]] as const) bar.setAttribute(k, String(v));
    bar.setAttribute('fill', '#ffffff');
    svg.append(bar);
  }
  return svg;
}

export class CaptionBar {
  readonly stage: HTMLDivElement;
  private readonly bubble: HTMLDivElement;
  private readonly text: HTMLParagraphElement;
  private current: { id: string; text: string; start: number; spokenEnd?: number | null } | null = null;
  private timers: unknown[] = [];
  private readonly offs: Array<() => void> = [];
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (id: unknown) => void;

  constructor(
    host: HTMLElement,
    private readonly deps: CaptionDeps,
  ) {
    this.now = deps.now ?? (() => Date.now());
    this.setTimer = deps.setTimer ?? ((fn, ms) => window.setTimeout(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((id) => window.clearTimeout(id as number));
    this.stage = document.createElement('div');
    this.stage.id = 'a11y-captions';
    this.stage.setAttribute('aria-hidden', 'true');
    const b = CAPTION.box;
    this.bubble = document.createElement('div');
    this.bubble.className = 'cap-bubble';
    this.bubble.hidden = true;
    // Centred in the free middle, as wide as its words need.
    Object.assign(this.bubble.style, { left: `${(b.left + b.right) / 2}px`, top: `${b.top}px`, maxWidth: `${b.right - b.left}px`, maxHeight: `${b.bottom - b.top}px`, fontSize: `${CAPTION.font}px` });
    const wave = document.createElement('span');
    wave.className = 'cap-wave';
    wave.append(waveMark());
    this.text = document.createElement('p');
    this.text.className = 'cap-text';
    this.bubble.append(wave, this.text);
    this.stage.append(this.bubble);
    host.append(this.stage);
    this.offs.push(deps.onCaption((line, spoken) => this.show(line.id, line.text, spoken)));
    this.offs.push(
      deps.onSpeak((line, speaking) => {
        const c = this.current;
        if (!speaking && c && c.id === line.id && c.spokenEnd === null) {
          c.spokenEnd = this.now();
          this.schedule();
        }
      }),
    );
    deps.mark('caption', 'none');
    deps.mark('captionPlace', 'none');
  }

  /** A line was asked for: show its words when captions are on (the switch, or the sound off). */
  show(id: string, words: string, spoken: boolean): void {
    if (!captionsOn({ captions: this.deps.captions(), muted: this.deps.muted() })) return;
    const chunks = captionChunks(words);
    if (chunks.length === 0) return;
    this.clear();
    const c = (this.current = { id, text: words, start: this.now(), spokenEnd: spoken ? null : undefined });
    // A long line shows a piece at a time, each for its share of the time it takes to say.
    chunkTimes(chunks).forEach((at, i) => {
      if (at === 0) this.put(chunks[i]!);
      else this.timers.push(this.setTimer(() => this.current === c && this.put(chunks[i]!), at));
    });
    this.place();
    this.schedule();
  }

  /** The game's plate came or went: the bubble moves down under it, and back up when it goes. */
  place(): void {
    if (!this.current) {
      this.bubble.hidden = true;
      this.deps.mark('captionPlace', 'none');
      return;
    }
    const where = captionPlace({ plate: this.deps.plate() });
    this.bubble.style.top = `${where === 'bar' ? CAPTION.box.top : CAPTION.underPlateTop}px`;
    this.bubble.hidden = false;
    this.deps.mark('captionPlace', where);
  }

  /** Take the caption down now. */
  hide(): void {
    this.clear();
    this.bubble.hidden = true;
    this.deps.mark('caption', 'none');
    this.deps.mark('captionPlace', 'none');
  }

  destroy(): void {
    this.hide();
    this.offs.forEach((off) => off());
    this.stage.remove();
  }

  private put(words: string): void {
    this.text.textContent = words;
    this.deps.mark('caption', words);
  }

  private schedule(): void {
    const c = this.current;
    if (!c) return;
    const end = captionEndsAt(c.text, c.start, c.spokenEnd);
    // Waiting for the voice: a voice that never says it ended still lets the words go.
    const ms = end === null ? 12_000 : Math.max(0, end - this.now());
    this.timers.push(this.setTimer(() => this.current === c && this.hide(), ms));
  }

  private clear(): void {
    this.timers.forEach((t) => this.clearTimer(t));
    this.timers = [];
    this.current = null;
  }
}
