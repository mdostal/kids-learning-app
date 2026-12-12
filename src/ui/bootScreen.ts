import { BootProgress } from '../core/boot';

/** How long the boot screen takes to fade (matches the #boot transition in index.html). */
const FADE_MS = 300;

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
  setTimeout(() => screen.remove(), FADE_MS);
});
