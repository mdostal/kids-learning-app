/**
 * Captions inside the train table (train table redo, story tt-05; design discussion 3.6): the words
 * of the line being said, on a strip under the table. The game's own caption bubble is a page layer
 * behind the dialog and cannot be seen over the table, so the table shows its own.
 *
 * The strip follows the child's captions switch (and shows whenever the sound is off), as the
 * game's bubble does (src/core/captions.ts). It is text only: presses pass through it, and a screen
 * reader is not told it, because the line itself is being spoken.
 */
import { captionEndsAt, captionsOn, holdMs } from '../../core/captions';
import type { Line, LinePlayer } from '../../core/lines';

/** Show the lines on `strip` while `on()` says captions show. Returns how to stop. */
export function tableCaptions(strip: HTMLElement, lines: Pick<LinePlayer, 'onCaption' | 'onSpeak'>, on: () => boolean): () => void {
  let shown: { id: string; text: string; start: number } | undefined;
  let timer = 0;
  strip.hidden = true;
  strip.ariaHidden = 'true';
  const hide = () => {
    window.clearTimeout(timer);
    shown = undefined;
    strip.hidden = true;
    strip.textContent = '';
  };
  const hideAt = (when: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, Math.max(0, when - Date.now()));
  };
  const offCaption = lines.onCaption?.((line: Line, spoken: boolean) => {
    if (!on()) return hide();
    shown = { id: line.id, text: line.text, start: Date.now() };
    strip.textContent = line.text;
    strip.hidden = false;
    window.clearTimeout(timer);
    // A line nobody speaks (the sound is off) stays as long as it takes to read.
    if (!spoken) hideAt(shown.start + holdMs(line.text));
  });
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || shown?.id !== line.id) return;
    // The voice has finished: the words stay a little longer, then go.
    hideAt(captionEndsAt(shown.text, shown.start, Date.now()) ?? Date.now());
  });
  return () => {
    hide();
    offCaption?.();
    offSpeak();
  };
}

/** Whether captions show for this child now. */
export const showCaptions = (child: { captions?: boolean }, sound: { muted?: boolean }): boolean => captionsOn({ captions: child.captions, muted: sound.muted === true });
