import { lineGroup } from '../content';
import { Cobbler, rack, type Shoe, type Side, type Tray } from '../core/cobbler';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { shoeArt } from './shoeArt';
import { rackItem } from './studioRack';
import './cobbler.css';

const cues = new Set(lineGroup('cobbler.'));
const trays = { shape: '👢', sole: '👣', trim: '🎀', dye: '🎨' };

function picture(shoe: Shoe, left = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 380;
  const brush = canvas.getContext('2d')!;
  brush.scale(2, 2);
  shoeArt(brush, shoe, left);
  return canvas;
}

function button(parent: HTMLElement, name: string, icon: string | HTMLElement, action?: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', name);
  b.append(icon);
  if (action) b.onclick = action;
  parent.append(b);
  return b;
}

export function openCobbler(svc: Services, done: () => void): () => void {
  const child = svc.progress.child;
  const game = new Cobbler(child.cobbler);
  const modal = document.createElement('dialog');
  modal.className = 'cobbler';
  modal.setAttribute('aria-label', 'Fashion Quarter Cobbler Nook');
  const calm = child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let side: Side = 'left';
  let tray: Tray = 'shape';
  let splashTimer = 0;
  const say = (key: string) => {
    const id = 'cobbler.' + key;
    if (cues.has(id)) svc.lines.sayAs('pip', id);
  };

  function render(cue?: string) {
    const goal = game.goal;
    if (goal) { side = goal.side; tray = goal.tray; }
    modal.replaceChildren();
    function row(name: string) {
      const el = document.createElement('div');
      el.className = name;
      modal.append(el);
      return el;
    }
    const top = row('tools');
    button(top, 'close', '×', () => modal.close());
    button(top, game.free ? 'learn' : 'free play', game.free ? '🎯' : '🎨', () => {
      game.toggle();
      render();
    });
    const example = { ...game.pair[side], [tray]: goal?.answer ?? game.pair[side][tray] };
    const card = button(top, 'listen', goal?.place ?? '🔊', () => say(goal?.cue ?? 'free'));
    if (goal) card.append(picture(example, side === 'left'));
    const bench = row('bench');
    const targets = new Map<Side, HTMLElement>();
    for (const foot of ['left', 'right'] as const) {
      const target = button(bench, foot, picture(game.pair[foot], foot === 'left'), () => {
        if (goal) return say(goal.cue);
        side = foot;
        render(tray);
      });
      target.setAttribute('aria-pressed', String(side === foot));
      targets.set(foot, target);
    }
    button(top, 'splash', '💦', () => {
      say('splash');
      clearTimeout(splashTimer);
      bench.dataset.wet = calm ? 'still' : 'jump';
      splashTimer = window.setTimeout(() => delete bench.dataset.wet, 1700);
    });
    const tabs = row('trays');
    if (!goal) {
      for (const key of Object.keys(trays) as Tray[]) {
        button(tabs, key, trays[key], () => { tray = key; render(key); })
          .setAttribute('aria-pressed', String(tray === key));
      }
    }
    const choices = row('choices');
    let hint: HTMLElement | undefined;
    for (const part of rack[tray]) {
      const sample = { ...game.pair[side], [tray]: part };
      const option = button(choices, part, picture(sample, side === 'left'));
      if (part === (goal?.answer ?? game.pair[side][tray])) hint = option;
      const apply = (foot: Side = side) => {
        if (!game.choose(foot, tray, part)) return demonstrate();
        svc.sound.play(goal ? Tones.sparkle : Tones.tap);
        svc.progress.setCobbler(game.design);
        side = foot;
        render(goal ? undefined : tray);
      };
      const feet = [...targets.keys()];
      rackItem(option, [...targets.values()], () => apply(), i => apply(feet[i]));
    }
    function demonstrate() {
      say(goal?.cue ?? 'help');
      const target = targets.get(side)!;
      if (!hint) return;
      hint.classList.add('hint');
      target.classList.add('hint');
      modal.querySelector('.finger')?.remove();
      const finger = document.createElement('span');
      finger.className = 'finger';
      finger.textContent = '👆';
      modal.append(finger);
      const from = hint.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      finger.style.left = from.x + from.width / 2 + 'px';
      finger.style.top = from.y + from.height / 2 + 'px';
      if (!calm) {
        const dx = to.x + to.width / 2 - from.x - from.width / 2;
        const dy = to.y + to.height / 2 - from.y - from.height / 2;
        finger.animate([{ transform: 'none' }, { transform: 'translate(' + dx + 'px,' + dy + 'px)' }],
          { duration: 1350, iterations: 2, easing: 'ease-in-out' }).onfinish = () => finger.remove();
      }
    }
    button(top, 'help', '?', demonstrate);
    say(cue ?? goal?.cue ?? 'free');
  }

  function dispose() {
    clearTimeout(splashTimer);
    modal.onclose = null;
    modal.remove();
    svc.lines.stop();
  }
  modal.onclose = () => { dispose(); done(); };
  document.body.append(modal);
  render();
  modal.showModal();
  return dispose;
}
