import { BootProgress } from '../core/boot';
import { ARRIVAL } from '../core/lantern/arrival';

/**
 * How the boot screen leaves (matches tools/boot/boot.css): its window grows into the game's own rectangle,
 * then fades. The grown window shows the opening clip's first frame, so the arrival starts at the end of the
 * growing (HomeScene). Nothing waits for it: the map runs underneath and hears taps from the first moment.
 */
export const BOOT_GROW_MS = 300;
const BOOT_LEAVE_MS = BOOT_GROW_MS + ARRIVAL.showByMs;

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
  setTimeout(() => screen.remove(), BOOT_LEAVE_MS);
});
