/**
 * Keep the game from taking presses while a sheet lies over all of it (the grown-ups' gate and panel).
 *
 * Phaser also hears presses that land outside its canvas (its window listeners), and it tells the
 * thing under the press even when a DOM sheet is in the way. Found 12-23: a press on the sum's keypad
 * walked the guide on the map under it, and in the flat look opened the door under the key.
 *
 * The press that opened the sheet may still be down. Its lift has to reach the game first, or the game
 * keeps a pointer that never came up; so the hold starts at the first step with every pointer up.
 * The gate opens on a finger's press, so it is also tried just after each lift, and again as each new
 * press starts, before the game hears it: a step later, a press that came within that frame reached
 * the game (found 12-28: a mouse press 6 ms after the lift walked the guide to the Christmas door; on a
 * busy page the press can even come before a timer set at the lift).
 */
export interface HeldInput {
  enabled: boolean;
  pointers: readonly { isDown: boolean }[];
}

export interface Steps {
  on(event: string, fn: () => void): unknown;
  off(event: string, fn: () => void): unknown;
}

/** Tells its listeners just after the game has heard a lift, and as a new press starts, before the game hears it. */
export interface Lifts {
  on(fn: () => void): unknown;
  off(fn: () => void): unknown;
}

/** Hold the game's input from now (or from the lift of a press still down). Returns the release; calling it twice is safe. */
export function holdInput(input: HeldInput, steps: Steps, stepEvent: string, lifts?: Lifts): () => void {
  let waiting = true;
  let released = false;
  const stopWaiting = (): void => {
    waiting = false;
    steps.off(stepEvent, tryHold);
    lifts?.off(tryHold);
  };
  const tryHold = (): void => {
    if (!waiting || input.pointers.some((p) => p.isDown)) return;
    stopWaiting();
    input.enabled = false;
  };
  steps.on(stepEvent, tryHold);
  lifts?.on(tryHold);
  tryHold();
  return () => {
    if (released) return;
    released = true;
    if (waiting) stopWaiting();
    input.enabled = true;
  };
}

/**
 * The page's lifts, told once the event has reached everything on the page (the game's own
 * listeners included, so its pointer is up by then); and the page's presses, told as they start, so
 * before the game hears them (any lift before has reached it by then). Heard on the way down, where
 * no sheet can stop them.
 */
export function pageLifts(page: Pick<Window, 'addEventListener' | 'setTimeout'>): Lifts {
  const fns = new Set<() => void>();
  const tell = (): void => [...fns].forEach((fn) => fn());
  const lifted = (): void => {
    page.setTimeout(tell, 0);
  };
  for (const type of ['mouseup', 'touchend', 'touchcancel']) page.addEventListener(type, lifted, true);
  for (const type of ['mousedown', 'touchstart']) page.addEventListener(type, tell, true);
  return { on: (fn) => fns.add(fn), off: (fn) => fns.delete(fn) };
}

/**
 * Several sheets can lie over the game at once (the grown-ups' area opens over the wait until the
 * tablet is pinned). Each says by name when it comes and goes; the game's presses are held from the
 * first to come until the last to go. `hold` starts one hold and returns its release (`holdInput`).
 */
export function countedHold(hold: () => () => void): (name: string, on: boolean) => void {
  const holders = new Set<string>();
  let release: (() => void) | null = null;
  return (name, on) => {
    if (on) holders.add(name);
    else holders.delete(name);
    if (holders.size > 0 && !release) {
      release = hold();
    } else if (holders.size === 0 && release) {
      release();
      release = null;
    }
  };
}
