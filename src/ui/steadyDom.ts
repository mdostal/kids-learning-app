/**
 * Moves that go out and come back, for things on the page (train table redo, story tt-06): the dip of
 * a pressed button, a head shake, a hop, and the small waves a canvas draws. It is the rule of
 * src/scenes/steady.ts, which does the same for the game's own scenes: a move starts at rest and ends
 * at rest, and a new move on a thing still moving puts it back at rest first. So however fast a child
 * taps, nothing grows, drifts or sticks.
 *
 * The caller names only the peaks. The rest place is written here, before the first and after the last,
 * so a move that does not come back cannot be written.
 */

/** Where a thing on the page rests: no move of its own at all. */
export const REST: Keyframe = { transform: 'none' };

const moving = new WeakMap<Element, Animation>();

/** The frames of a move through `peaks` (CSS transforms), from rest and back to rest. */
export const steadyFrames = (peaks: readonly string[]): Keyframe[] => [{ ...REST }, ...peaks.map((transform) => ({ transform })), { ...REST }];

/** Move `el` through `peaks` and back to rest in `ms`. A move still in the air on it is ended first. Does nothing where a page cannot animate. */
export function wobble(el: HTMLElement, peaks: readonly string[], ms: number): void {
  if (typeof el.animate !== 'function') return;
  settle(el);
  moving.set(el, el.animate(steadyFrames(peaks), { duration: ms, easing: 'ease-out' }));
}

/** End the move on `el`, if there is one: it is at rest at once. */
export function settle(el: HTMLElement): void {
  moving.get(el)?.cancel();
  moving.delete(el);
}

const inside = (p: number): number => (p > 0 && p < 1 ? p : 0);

/** How far out a drawn thing is, `p` of the way (0 to 1) through going up and coming down once: 0 at both ends and outside them. */
export const hill = (p: number): number => Math.sin(inside(p) * Math.PI);

/** How far to the side a drawn thing is, -1 to 1, `p` of the way through `swings` swings that rise from rest and die away to rest. */
export const sway = (p: number, swings: number): number => Math.sin(inside(p) * Math.PI * 2 * swings) * hill(p);
