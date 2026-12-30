/*
 * Small helpers for a screen made of real buttons (a dialog over a game). They know a page, not a game.
 */

/** The buttons under `root` that are on screen: not hidden themselves, and inside nothing hidden. */
export function shownButtons(root: Element, selector = 'button'): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(selector)].filter((el) => !el.closest('[hidden]'));
}

/** What a screen reader says for a button: its label, or else its own words. */
export function nameOf(el: Element): string {
  return (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
}

const ARROWS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'] as const;

/**
 * Starting on the first square, how many squares can focus be moved to with the arrow keys alone?
 * Each key is pressed on every square reached, and the square that has focus afterwards counts.
 */
export function arrowReach(squares: readonly HTMLElement[]): { reached: number; of: number } {
  const first = squares[0];
  if (!first) return { reached: 0, of: 0 };
  const doc = first.ownerDocument;
  const View = doc.defaultView;
  first.focus();
  if (!View || doc.activeElement !== first) return { reached: 0, of: squares.length };
  const seen = new Set<HTMLElement>([first]);
  const queue = [first];
  while (queue.length) {
    const from = queue.pop()!;
    for (const key of ARROWS) {
      from.focus();
      from.dispatchEvent(new View.KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));
      const now = doc.activeElement as HTMLElement | null;
      if (now && now !== from && squares.includes(now) && !seen.has(now)) {
        seen.add(now);
        queue.push(now);
      }
    }
  }
  return { reached: seen.size, of: squares.length };
}
