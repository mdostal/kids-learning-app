/**
 * One answer to "should this move?" for the interface (ui-redo, docs in
 * .pHive/epics/ui-redo/design-discussion.md Q8): the device asks for reduced
 * motion (`prefers-reduced-motion`), or a grown-up switched on Calm. Every
 * interface animation (the top bar, the sheets, the guide tray) asks here and
 * uses its still or short-fade version when the answer is yes.
 *
 * Plain TypeScript, no Phaser.
 */

/** True when the device asks for reduced motion. Safe without a window (unit tests, SSR). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True when interface motion should be still: the device asks for it, or the child's Calm setting is on. */
export function reducedMotion(calm = false): boolean {
  return calm || prefersReducedMotion();
}
