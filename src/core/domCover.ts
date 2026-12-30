/**
 * The DOM sheets over the game (today's path, the grown-ups' area) don't pause
 * the Phaser scene under them, so the scene can't tell they are open. They say
 * so here; the home map hides its floating word labels while anything covers
 * it, as it does when the book or the map pauses it (ui-redo slice 4).
 */

/** Game event: whether anything covers the game now (boolean). */
export const DOM_COVER = 'dom-cover';

const covers = new Set<string>();

/** Mark `name` as covering the game or not; returns whether anything covers it now. */
export function setCover(name: string, on: boolean): boolean {
  if (on) covers.add(name);
  else covers.delete(name);
  return covers.size > 0;
}

/** Whether a DOM sheet covers the game right now. */
export function isCovered(): boolean {
  return covers.size > 0;
}
