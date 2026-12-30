/**
 * What a game's view tells the listening cue (src/core/listenCue.ts; docs/dev.md "The listening cue").
 *
 * The cue finds the answers by itself: everything in the game that takes a tap gets a curtain while
 * the guide speaks. A view only speaks up for the two cases the cue cannot tell:
 *
 *   notAnAnswer(thing)       a thing that takes a tap and is not an answer: the question's own
 *                            picture that says its word again, a help button of the view's own.
 *                            No curtain is hung on it (or on anything inside it).
 *   playSurface(scene, box, question)
 *                            a game played on a whole surface that is not one thing (the scene
 *                            hears every touch: a page to draw on, a path to trace): the box of
 *                            that surface, which gets one thin curtain over the whole of it.
 *                            `question`: what on that surface she reads to know what is asked
 *                            (the name's boxes over the writing lines, the word's picture): its
 *                            box, or how far down from the surface's top it reaches. The cloth
 *                            starts below it.
 *
 * Plain functions on the smallest shapes they need, so a unit test can call them without Phaser.
 */
import { CUE_DATA, CUE_SURFACE, NOT_AN_ANSWER, surfaceBox, surfaceQuestion, type CueBox, type CueSurface } from '../../core/listenCue';

interface Marked {
  setData(key: string, value: unknown): unknown;
}

interface MaybeMarked {
  data?: { get(key: string): unknown } | null;
}

interface WithData {
  data: { set(key: string, value: unknown): unknown; get(key: string): unknown };
}

/** This thing takes a tap and is not an answer: the cue hangs no curtain on it. Returns the thing. */
export function notAnAnswer<T extends Marked>(thing: T): T {
  thing.setData(CUE_DATA, NOT_AN_ANSWER);
  return thing;
}

export function isNotAnAnswer(thing: MaybeMarked): boolean {
  return thing.data?.get(CUE_DATA) === NOT_AN_ANSWER;
}

/** The surface this game is played on (design px, by its middle), or null to take it back. `question`: what on it is the question; the cloth starts below it. */
export function playSurface(scene: WithData, box: CueBox | null, question?: CueBox | number): void {
  scene.data.set(CUE_SURFACE, box ? ({ ...box, ...(question === undefined ? {} : { question }) } satisfies CueSurface) : null);
}

/** The box the surface's cloth covers (from below the question down), or null when no surface is named. */
export function surfaceOf(scene: WithData): CueBox | null {
  const named = scene.data.get(CUE_SURFACE) as CueSurface | null | undefined;
  if (!named || named.w <= 0 || named.h <= 0) return null;
  const box = surfaceBox(named);
  return box.h > 0 ? box : null;
}

/** The question the view named on its surface, or null. */
export function questionOf(scene: WithData): CueBox | null {
  const named = scene.data.get(CUE_SURFACE) as CueSurface | null | undefined;
  return named ? surfaceQuestion(named) : null;
}
