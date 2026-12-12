/**
 * The "new version" bar (see core/update.ts): a small bar at the bottom of the
 * screen with one big button. Plain DOM over the game, like the view tools;
 * taps on it never reach the world underneath.
 */
import type { UpdateState } from '../core/update';

const NS = 'http://www.w3.org/2000/svg';

const WORDS: Record<Exclude<UpdateState, 'none'>, { say: string; button: string }> = {
  getting: { say: 'New version on its way', button: 'Update' },
  ready: { say: 'New version ready', button: 'Update' },
  updating: { say: 'Updating when it arrives', button: 'Update' },
};

/** Put the bar on the page (hidden until there is news). Returns the function that shows a state. */
export function mountUpdateBar(host: HTMLElement, onTap: () => void): (state: UpdateState) => void {
  const root = document.createElement('div');
  root.id = 'update-bar';
  root.hidden = true;
  root.setAttribute('role', 'status');
  // A press on the bar never reaches the world underneath. Releases are let through: Phaser hears them on the
  // window to end a drag, and a drag that ends over the bar must still end.
  for (const type of ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'mousedown', 'click']) root.addEventListener(type, (e) => e.stopPropagation());

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M5 12a7 7 0 1 0 2-5', 'M5 4v4h4']) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  const say = document.createElement('span');
  say.className = 'ub-say';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ub-btn';
  button.addEventListener('click', onTap);

  root.append(svg, say, button);
  host.append(root);

  return (state) => {
    root.dataset.state = state;
    root.hidden = state === 'none';
    if (state === 'none') return;
    say.textContent = WORDS[state].say;
    button.textContent = WORDS[state].button;
    button.disabled = state === 'updating';
  };
}
