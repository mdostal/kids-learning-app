import { BootProgress } from '../core/boot';

/**
 * How the boot screen leaves (matches tools/boot/boot.css): its window grows into the game's own rectangle
 * (`boot-done`), where its view is the opening clip's first frame, then fades (`boot-gone`). The map runs
 * underneath and hears taps from the first moment, so no child waits for it.
 */
export const BOOT_GROW_MS = 300;
const BOOT_FADE_MS = 140;
/** The grown view gives way to the map after this long even if the arrival never reports back. */
const BOOT_HOLD_MAX_MS = 1500;

let grown = false;
let held = false;
let onLeave: (() => void)[] = [];

function leave(): void {
  const screen = document.getElementById('boot');
  if (!screen || !grown || held || screen.classList.contains('boot-gone')) return;
  screen.classList.add('boot-gone');
  setTimeout(() => screen.remove(), BOOT_FADE_MS);
  for (const fn of onLeave.splice(0)) fn();
}

/** The boot screen is still over the game (its last fade counts as gone). */
export function bootCovers(): boolean {
  const screen = document.getElementById('boot');
  return !!screen && !screen.classList.contains('boot-gone');
}

/** Runs `fn` when the boot screen starts its last fade, or at once when it is gone. Returns how to call it off. */
export function whenBootLeaves(fn: () => void): () => void {
  if (!bootCovers()) {
    fn();
    return () => {};
  }
  onLeave.push(fn);
  return () => {
    onLeave = onLeave.filter((f) => f !== fn);
  };
}

/** The arrival is about to play: the grown view stays up until its first picture is there, so the map does not blink between the two. */
export function holdBoot(): void {
  held = true;
  setTimeout(releaseBoot, BOOT_HOLD_MAX_MS);
}

export function releaseBoot(): void {
  held = false;
  leave();
}

/**
 * A picture the game opens with did not come (t-130): the boot screen stays and offers its try-again button
 * (tools/boot/boot.js), and the caller does not go on.
 */
export function bootFailed(): void {
  (window as unknown as { __bootFail?: () => void }).__bootFail?.();
}

/** Part of a file came in: the load is slow, not at a standstill (tools/boot/boot.js). */
export function bootAlive(): void {
  (window as unknown as { __bootAlive?: () => void }).__bootAlive?.();
}

/**
 * The boot screen in index.html, driven by the game's loading. The value is also on the game
 * element as data-boot-progress (0 to 1), which the browser tests and scripts/deploy-check.mjs read.
 */
export const boot = new BootProgress((value, done) => {
  if (typeof document === 'undefined') return;
  const game = document.getElementById('game');
  if (game) game.dataset.bootProgress = String(value);
  const screen = document.getElementById('boot');
  if (!screen) return;
  screen.style.setProperty('--boot-progress', String(value));
  if (!done) return;
  screen.classList.add('boot-done');
  setTimeout(() => {
    grown = true;
    leave();
  }, BOOT_GROW_MS);
});
