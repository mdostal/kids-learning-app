/**
 * The game's way out of a finger it counts as down that is no longer on the glass.
 *
 * The game hears every touch on the page, also one on a dialog laid over it (Phaser's window
 * listeners), and it counts three fingers at most. A finger it heard land and never heard lift it
 * counts as down for good: after three, it answers no finger at all until the app is opened again.
 * Found 12-27 in the greenhouse, whose rack refused a touch's lift and not its landing (a refused
 * touch is one the game does not hear). A lift can also be lost when the thing under the finger is
 * taken off the page while the finger is down: the browser then tells the page nothing of that lift.
 *
 * So the game is checked against the browser's own list of the fingers on the glass, which every
 * touch event carries (`touches`) and which no dialog can change:
 *
 * - when a lift leaves no finger on the page, every finger the game still counts is let go (a
 *   moment later, once the game has heard that lift itself);
 * - when a finger lands, every finger the game counts that is not one of the fingers already on the
 *   glass is let go, before the game hears the landing.
 *
 * A finger that is really down is in the browser's list under the number it landed with, so it is
 * never let go early. Letting go is the game's own answer to the browser taking a touch away
 * (`touchcancel`): a drag ends, a held thing is dropped.
 *
 * A dialog still never refuses a lift alone (docs/dev.md "Dialogs and the game's fingers"): the
 * browser test tests/e2e/stuck-fingers.spec.ts fails when this way out had to act for one.
 */
export interface GameFinger {
  /** The game counts it as on the glass. */
  active: boolean;
  /** The number the browser gave the touch it follows (`Touch.identifier`). */
  identifier: number;
}

/**
 * Which of the game's fingers (by their place in `fingers`) have no finger on the glass behind
 * them. `held` is the numbers of the touches on the glass; each stands behind one finger at most,
 * since a browser may give a new touch the number of one that has lifted.
 */
export function lostFingers(fingers: readonly GameFinger[], held: readonly number[]): number[] {
  const left = [...held];
  const lost: number[] = [];
  fingers.forEach((finger, i) => {
    if (!finger.active) return;
    const at = left.indexOf(finger.identifier);
    if (at >= 0) left.splice(at, 1);
    else lost.push(i);
  });
  return lost;
}

/** The part of a touch event the watch reads. */
export interface TouchLists {
  touches: ArrayLike<{ identifier: number }>;
  changedTouches: ArrayLike<{ identifier: number }>;
}

/** The page, as the watch needs it: it listens on the way down (capture), where nothing on the page can stop or refuse the event first. */
export interface TouchPage {
  addEventListener(type: string, fn: (e: Event) => void, options: { capture: boolean; passive: boolean }): void;
}

export interface FingerWatch {
  /** The game's touch fingers (not its mouse). */
  fingers(): readonly GameFinger[];
  /** Let these go (their places in `fingers()`), as the game does when the browser takes a touch away. */
  letGo(lost: number[]): void;
  /** Run `fn` once the event being heard now has reached everything on the page. */
  later(fn: () => void): void;
}

/** Watch the page's touches and let go of every finger the game has lost. */
export function watchFingers(page: TouchPage, game: FingerWatch): void {
  /** Counts landings, so a check waiting for its turn is dropped when a finger has landed since. */
  let landings = 0;
  const check = (held: number[]): void => {
    const lost = lostFingers(game.fingers(), held);
    if (lost.length) game.letGo(lost);
  };
  const ids = (list: ArrayLike<{ identifier: number }>): number[] => Array.from(list, (t) => t.identifier);
  const landed = (e: Event): void => {
    landings++;
    const { touches, changedTouches } = e as unknown as TouchLists;
    // The fingers that were on the glass before this landing: the game may count those, and no others.
    const fresh = ids(changedTouches);
    check(ids(touches).filter((id) => !fresh.includes(id)));
  };
  const lifted = (e: Event): void => {
    if ((e as unknown as TouchLists).touches.length > 0) return;
    const at = landings;
    game.later(() => {
      if (at === landings) check([]);
    });
  };
  const options = { capture: true, passive: true };
  page.addEventListener('touchstart', landed, options);
  page.addEventListener('touchend', lifted, options);
  page.addEventListener('touchcancel', lifted, options);
}
