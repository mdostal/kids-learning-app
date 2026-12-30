import { line, lineGroup } from '../content';
import { Clinic, tools, visits, type Tool } from '../core/lantern/clinic';
import { PLUSH_FRAME } from '../core/lantern/plushSprites';
import type { Services } from '../services';
import './clinic.css';
import { pagePoint, pageRect } from './stayWide';

const names: Partial<Record<Tool, string>> = {
  listen: line('clinic.giggle'), temperature: line('clinic.check'), blanket: line('clinic.wrap'),
  cocoa: line('clinic.cozy'), thread: line('clinic.sew'), clean: line('clinic.wash'),
};

function icon(tool: Tool) {
  return tool === 'star' ? '🩹⭐' : tools[tool];
}

/** A short wobble is a tap. A longer drag can land anywhere on or near the cushion. */
function rackGesture(button: HTMLButtonElement, cushion: HTMLElement, apply: () => void) {
  // In the page's own px, as in studioRack.ts.
  let start: { id: number; x: number; y: number } | undefined;
  button.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    start = { id: e.pointerId, ...pagePoint(e) };
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove = (e) => {
    if (start?.id !== e.pointerId) return;
    const at = pagePoint(e);
    button.style.translate = (at.x - start.x) + 'px ' + (at.y - start.y) + 'px';
    button.style.zIndex = '2';
  };
  button.onlostpointercapture = () => {
    button.style.translate = button.style.zIndex = '';
    start = undefined;
  };
  button.onpointerup = (e) => {
    if (start?.id !== e.pointerId) return;
    const at = pagePoint(e);
    const r = pageRect(cushion);
    if (Math.hypot(at.x - start.x, at.y - start.y) < 36 ||
        (at.x >= r.left - 40 && at.x <= r.right + 40 && at.y >= r.top - 40 && at.y <= r.bottom + 40)) apply();
  };
  button.onclick = (e) => { if (e.detail === 0) apply(); };
}

export function openClinic({ lines, progress, sound }: Services, resume: () => void) {
  const game = new Clinic();
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'clinic';
  dialog.setAttribute('aria-label', 'Meadow Care Cottage');
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, parent: HTMLElement = dialog) {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, label: string, picture: string) {
    const b = add('button', '', parent);
    b.ariaLabel = label;
    b.textContent = picture;
    return b;
  }
  const bar = add('header', '');
  const close = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat', '');
  const mode = control(bar, 'Free play', '🌈');
  const help = control(bar, 'Help', '❓');
  const cushion = add('div', 'cushion');
  const patient = control(cushion, 'Friend', '');
  const cue = add('span', 'cue', cushion);
  const patch = add('span', 'patch', cushion);
  const effect = add('span', 'effect', cushion);
  const rack = add('div', 'rack');
  const buttons = new Map<Tool, HTMLButtonElement>();
  let friend = 0;
  let timer = 0;
  let demo: Animation | undefined;
  const prompts = lineGroup('clinic.');
  function prompt() {
    const id = 'clinic.' + (game.goal ?? 'free');
    if (prompts.includes(id)) lines.say(id);
  }
  function draw() {
    window.clearTimeout(timer);
    demo?.cancel();
    effect.textContent = '';
    if (!game.free) friend = game.visit;
    patient.style.backgroundImage = 'url(assets/lantern/plush/' + visits[friend].friend + '.webp)';
    patient.style.backgroundPosition = '0 0';
    patient.ariaLabel = game.free ? 'Next friend' : 'Hear clue';
    cue.textContent = game.free ? '🔄' : game.patient.cue;
    mode.textContent = game.free ? '📋' : '🌈';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    card.replaceChildren();
    if (game.free) card.textContent = '🌈 🧸';
    else game.patient.steps.forEach((tool, i) => {
      const tile = add('span', i === game.step ? 'current' : '', card);
      tile.textContent = i < game.step ? '✅' : icon(tool);
    });
    for (const [tool, b] of buttons) b.classList.toggle('hint', game.goal === tool);
    prompt();
  }
  function use(tool: Tool) {
    demo?.cancel();
    window.clearTimeout(timer);
    const playing = game.free;
    const accepted = game.use(tool);
    const show = accepted && (tool === 'heart' || tool === 'star');
    if (show) {
      progress.wearPatch(tool);
      patch.textContent = tool === 'star' ? '⭐' : '💗';
    }
    effect.textContent = show ? '✨' : tool === 'listen' ? '💓' : icon(tool);
    const frame = tool === 'listen' ? PLUSH_FRAME.blink : PLUSH_FRAME.cheer;
    patient.style.backgroundPosition = '100% ' + (frame === PLUSH_FRAME.blink ? '100%' : '0');
    if (!calm) {
      effect.animate([{ transform: 'scale(.65)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 480);
      if (tool === 'listen') sound.play([{ freq: 105, ms: 130 }, { freq: 90, ms: 190 }]);
    }
    lines.say(names[tool] ?? `clinic.${tool}`);
    // Leave the action visible before switching patients. Free play never advances a request.
    timer = window.setTimeout(() => {
      if (playing) {
        patient.style.backgroundPosition = '0 0';
        effect.textContent = '';
        return;
      }
      draw();
    }, 1600);
  }
  for (const tool of Object.keys(tools) as Tool[]) {
    const b = control(rack, tool, icon(tool));
    buttons.set(tool, b);
    rackGesture(b, cushion, () => use(tool));
  }
  mode.onclick = () => { game.free = !game.free; draw(); };
  patient.onclick = () => {
    if (game.free) { friend = (friend + 1) % visits.length; draw(); }
    else prompt();
  };
  card.onclick = prompt;
  help.onclick = () => {
    draw();
    lines.say(line('clinic.help'));
    const b = buttons.get(game.goal ?? 'listen')!;
    b.classList.add('hint');
    if (calm) return;
    const a = pageRect(b), z = pageRect(patient);
    demo = b.animate([{ translate: '0 0' }, { translate: (z.x + z.width / 2 - a.x - a.width / 2) + 'px ' + (z.y + z.height / 2 - a.y - a.height / 2) + 'px' }], { duration: 1300, iterations: 2 });
  };
  close.onclick = () => dialog.close();
  dialog.onclose = () => {
    window.clearTimeout(timer);
    demo?.cancel();
    lines.stop();
    dialog.remove();
    resume();
  };
  document.body.append(dialog);
  dialog.showModal();
  draw();
  return () => dialog.close();
}
