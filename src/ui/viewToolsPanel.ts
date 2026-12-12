/**
 * The view tools panel (see core/viewTools.ts): a round button in the bottom-left
 * corner that opens a small panel of big buttons. Plain DOM over the game, like the
 * grown-ups' area; taps on it never reach the world underneath.
 */
import { DEFAULT_VIEW, stepView, type View, type ViewSetting } from '../core/viewTools';

const NS = 'http://www.w3.org/2000/svg';

function icon(paths: string[]): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

const ICONS = {
  open: ['M4 7h10M18 7h2M4 17h4M12 17h8', 'M16 5v4M10 15v4'],
  zoomOut: ['M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12z', 'M15 15l5 5', 'M7 10h6'],
  zoomIn: ['M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12z', 'M15 15l5 5', 'M7 10h6M10 7v6'],
  flatter: ['M3 12l9-3l9 3l-9 3z'],
  steeper: ['M5 12l7-7l7 7l-7 7z'],
  reset: ['M5 12a7 7 0 1 0 2-5', 'M5 4v4h4'],
};

function button(name: string, label: string, paths: string[], onTap: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'vt-btn';
  b.dataset.vt = name;
  b.setAttribute('aria-label', label);
  b.title = label;
  b.append(icon(paths));
  b.addEventListener('click', onTap);
  return b;
}

/** Put the button and panel on the page. Returns a function that takes them away. */
export function mountViewTools(host: HTMLElement, setting: ViewSetting, mark: (view: View) => void = () => undefined): () => void {
  const root = document.createElement('div');
  root.id = 'view-tools';
  // Taps on the panel never walk the guide.
  // Phaser also listens for mouse events on the window (and iPad Safari sends them after a tap), so those stop here too.
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click']) root.addEventListener(type, (e) => e.stopPropagation());

  const panel = document.createElement('div');
  panel.className = 'vt-panel';
  panel.hidden = true;
  const readout = document.createElement('div');
  readout.className = 'vt-readout';

  const change = (next: View) => setting.set(next);
  const row = (...kids: HTMLElement[]) => {
    const r = document.createElement('div');
    r.className = 'vt-row';
    r.append(...kids);
    return r;
  };
  panel.append(
    row(button('zoom-out', 'See more (zoom out)', ICONS.zoomOut, () => change(stepView(setting.get(), 'zoom', -1))), button('zoom-in', 'Come closer (zoom in)', ICONS.zoomIn, () => change(stepView(setting.get(), 'zoom', 1)))),
    row(button('flatter', 'Flatter (squash up and down)', ICONS.flatter, () => change(stepView(setting.get(), 'tilt', -1))), button('steeper', 'Steeper (stretch up and down)', ICONS.steeper, () => change(stepView(setting.get(), 'tilt', 1)))),
    row(button('reset', 'Back to normal', ICONS.reset, () => change(DEFAULT_VIEW)), readout),
  );

  const toggle = button('open', 'View tools', ICONS.open, () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
  });
  toggle.classList.add('vt-open');
  toggle.setAttribute('aria-expanded', 'false');

  const show = (v: View) => {
    readout.textContent = `${v.zoom.toFixed(2)}× · ${v.tilt.toFixed(2)}`;
    mark(v);
  };
  show(setting.get());
  const off = setting.onChange(show);

  root.append(panel, toggle);
  host.append(root);
  return () => {
    off();
    root.remove();
  };
}
