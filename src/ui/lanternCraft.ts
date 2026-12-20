import { lineGroup } from '../content';
import {
  BORDER, LanternCraft, PANELS, POSTS, colors, shapes,
  type Color, type Goal, type Lantern, type Outcome, type Shape,
} from '../core/lantern/lanternCraft';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './lanternCraft.css';

export const shades: Record<Color, string> = {
  red: '#ff6b5e', orange: '#ff9f43', yellow: '#ffd23f', blue: '#5fb2ff', green: '#5ccf86', purple: '#b07cff',
};
// Flat, original paper-cut shapes, each symmetric about the middle line so a half folds into the whole.
const starPoints = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 9 : 21;
  const a = -Math.PI / 2 + i * Math.PI / 5;
  return `${(24 + r * Math.cos(a)).toFixed(1)},${(26 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const outlines: Record<Shape, string> = {
  circle: '<circle cx="24" cy="24" r="19"/>',
  triangle: '<path d="M24 5 L44 41 L4 41 Z"/>',
  star: `<polygon points="${starPoints}"/>`,
  crescent: '<path d="M4 14 A20 20 0 0 0 44 14 A26 26 0 0 1 4 14 Z"/>',
};
/** A shape in the paper's light color; `half` shows only the left half with the dashed fold. */
export function shapeSvg(shape: Shape, half = false): string {
  const fold = half ? '<line x1="24" y1="2" x2="24" y2="46" stroke="#8a5a35" stroke-width="2.5" stroke-dasharray="4 3"/>' : '';
  return `<svg viewBox="${half ? '0 0 26 48' : '0 0 48 48'}" aria-hidden="true"><g fill="currentColor">${outlines[shape]}</g>${fold}</svg>`;
}

type Held = { kind: 'color'; color: Color } | { kind: 'shape'; shape: Shape };

export function openLanternCraft({ progress, lines }: Services, resume: () => void) {
  const game = new LanternCraft(progress.child.lanternCraft);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'craft';
  dialog.ariaLabel = 'Lantern Workshop';
  let held: Held | undefined;
  let dusk = true;
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('craft.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'craft.' + key;
    if (!cues.includes(id)) return;
    for (const [k, v] of Object.entries(slots)) lines.setSlot(k, v);
    const spoken = lines.say(id);
    for (const k of Object.keys(slots)) lines.setSlot(k, '');
    if (next) {
      if (spoken) then = { id, next };
      else next();
    }
  }
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, css = '') {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, name: string, picture = '', css = '') {
    const el = add('button', parent, css);
    el.ariaLabel = name;
    el.innerHTML = picture;
    return el;
  }

  const bar = add('header', dialog);
  const back = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat');
  const mode = control(bar, 'Free play');
  const help = control(bar, 'Help', '❓');
  const hang = control(bar, 'Hang', '🪝');
  const sky = control(bar, 'Day', '☀️');
  const clear = control(bar, 'Clear', '🧹');

  const stage = add('div', dialog, 'stage');
  const table = add('div', stage, 'table');
  const fold = add('span', table, 'fold');
  const lantern = add('div', table, 'lantern');
  add('span', lantern, 'cap');
  const ribbon = add('div', lantern, 'ribbon');
  const slots = Array.from({ length: BORDER }, (_, i) => control(ribbon, `border ${i + 1}`, '', 'slot'));
  const body = add('div', lantern, 'body');
  const panels = Array.from({ length: PANELS }, (_, i) => control(body, `panel ${i + 1}`, '', 'panel'));
  const tassel = control(lantern, 'tassel', '', 'tassel');
  const reaction = add('span', table, 'reaction');
  const street = add('div', stage, 'street');
  const posts = Array.from({ length: POSTS }, () => {
    const post = add('span', street, 'post');
    post.role = 'img';
    return add('span', post, 'mini');
  });

  const rack = add('div', dialog, 'craft-rack');
  const shapeButtons = new Map<Shape, HTMLButtonElement>();
  for (const s of shapes) {
    const button = control(rack, s, shapeSvg(s), 'punch');
    shapeButtons.set(s, button);
    rackItem(button, [...panels, ...slots], () => chooseShape(s), i => (i < PANELS ? onPanel(i, { kind: 'shape', shape: s }) : onSlot(i - PANELS, s)));
  }
  const colorButtons = new Map<Color, HTMLButtonElement>();
  for (const c of colors) {
    const button = control(rack, c, '', 'swatch');
    button.style.setProperty('--c', shades[c]);
    colorButtons.set(c, button);
    rackItem(button, [...panels, tassel], () => chooseColor(c), i => (i < PANELS ? onPanel(i, { kind: 'color', color: c }) : onTassel(c)));
  }

  function paper(el: HTMLElement, l: Lantern, i: number) {
    const tint = l.tints[i];
    const cut = l.cuts[i];
    el.dataset.paper = tint ?? '';
    el.style.setProperty('--c', tint ? shades[tint] : '');
    el.innerHTML = cut ? shapeSvg(cut) : '';
  }
  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🏮';
    if (goal.kind === 'shape') return shapeSvg(goal.shape);
    if (goal.kind === 'fold') return shapeSvg(goal.shape, true) + '❓';
    if (goal.kind === 'tint') return goal.harmony === 'warm' ? '🔥🏮' : '❄️🏮';
    return '⭐⚪⭐⚪❓';
  }
  function draw() {
    demo?.cancel();
    const l = game.lantern;
    const goal = game.goal;
    dialog.dataset.lesson = game.lesson?.id ?? 'free';
    dialog.classList.toggle('dusk', dusk);
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    hang.hidden = clear.hidden = sky.hidden = !game.free;
    sky.ariaLabel = dusk ? 'Day' : 'Dusk';
    sky.textContent = dusk ? '☀️' : '🌙';
    card.innerHTML = cardPicture(goal);
    fold.hidden = goal?.kind !== 'fold';
    fold.innerHTML = goal?.kind === 'fold' ? shapeSvg(goal.shape, true) : '';
    panels.forEach((el, i) => {
      paper(el, l, i);
      el.classList.toggle('hint', goal?.kind === 'tint' && goal.panel === i);
    });
    slots.forEach((el, i) => {
      const s = l.border[i];
      el.innerHTML = s ? shapeSvg(s) : '';
      el.dataset.shape = s ?? '';
      el.classList.toggle('hint', goal?.kind === 'border' && goal.slot === i);
    });
    tassel.style.setProperty('--c', l.tassel ? shades[l.tassel] : '');
    tassel.dataset.color = l.tassel ?? '';
    posts.forEach((mini, i) => {
      const hungAt = game.hung[i];
      mini.hidden = !hungAt;
      mini.parentElement!.ariaLabel = hungAt ? `lantern ${i + 1}` : `empty post ${i + 1}`;
      mini.replaceChildren();
      if (hungAt) for (let p = 0; p < PANELS; p++) paper(add('span', mini, 'pane'), hungAt, p);
    });
    for (const button of [...shapeButtons.values(), ...colorButtons.values()]) button.classList.remove('hint');
    for (const [s, button] of shapeButtons) button.ariaPressed = String(held?.kind === 'shape' && held.shape === s);
    for (const [c, button] of colorButtons) button.ariaPressed = String(held?.kind === 'color' && held.color === c);
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say('free');
    if (goal.kind === 'shape') return say('name-' + goal.shape);
    if (goal.kind === 'fold') return say('unfold');
    if (goal.kind === 'tint') return say(goal.harmony);
    say('border');
  }
  function persist() {
    progress.setLanternCraft(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    lantern.animate([{ rotate: '-4deg' }, { rotate: '4deg' }, { rotate: '0deg' }], 520);
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step; `was` is the goal it answered. */
  function after(outcome: Outcome, was: Goal | undefined) {
    if (!outcome) {
      draw();
      return prompt();
    }
    persist();
    draw();
    cheer('✨');
    const next = () => {
      if (outcome === 'ok') prompt();
      else if (outcome === 'light' || outcome === 'all') say(outcome);
      else say('lit', {}, prompt);
    };
    if (was?.kind === 'fold') return say('unfolded', { shape: was.shape }, next);
    if (outcome === 'ok') return prompt();
    cheer('🏮');
    next();
  }
  function chooseShape(s: Shape) {
    held = { kind: 'shape', shape: s };
    if (game.free) {
      draw();
      return say('pick-shape', { shape: s });
    }
    const was = game.goal;
    after(game.shape(s), was);
  }
  function chooseColor(c: Color) {
    held = { kind: 'color', color: c };
    if (game.free) {
      draw();
      return say('pick-color', { color: c });
    }
    const was = game.goal;
    after(game.tint(c), was);
  }
  function onPanel(i: number, use = held) {
    if (!use) return game.free ? say('first') : prompt();
    held = use;
    if (!game.free) {
      if (use.kind !== 'color') return prompt();
      const was = game.goal;
      return after(game.paint(i, use.color), was);
    }
    if (use.kind === 'color') game.paint(i, use.color);
    else game.cut(i, use.shape);
    persist();
    draw();
  }
  function onSlot(i: number, s = held?.kind === 'shape' ? held.shape : undefined) {
    if (!s) return game.free ? say('first') : prompt();
    held = { kind: 'shape', shape: s };
    if (!game.free) {
      const was = game.goal;
      return after(game.stamp(i, s), was);
    }
    game.stamp(i, s);
    persist();
    draw();
  }
  function onTassel(c = held?.kind === 'color' ? held.color : undefined) {
    if (!game.free) return prompt();
    if (!c) return say('first');
    held = { kind: 'color', color: c };
    game.tassel(c);
    persist();
    draw();
    cheer('🎐');
    say('tassel', { color: c });
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  panels.forEach((el, i) => { el.onclick = () => onPanel(i); });
  slots.forEach((el, i) => { el.onclick = () => onSlot(i); });
  tassel.onclick = () => onTassel();
  mode.onclick = () => {
    game.toggle();
    persist();
    draw();
    prompt();
  };
  hang.onclick = () => {
    game.hang();
    persist();
    draw();
    cheer('🏮');
    say('hang');
  };
  clear.onclick = () => {
    game.clear();
    held = undefined;
    persist();
    draw();
    say('clear');
  };
  sky.onclick = () => {
    dusk = !dusk;
    draw();
    say(dusk ? 'dusk' : 'day');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const goal = game.goal;
    draw();
    say('help');
    if (!goal) return;
    if (goal.kind === 'tint') wiggle(colorButtons.get(goal.harmony === 'warm' ? 'orange' : 'blue')!);
    else wiggle(shapeButtons.get(goal.shape)!);
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    demo?.cancel();
    then = undefined;
    offSpeak();
    lines.stop();
    persist();
    dialog.remove();
    resume();
  };
  document.body.append(dialog);
  dialog.showModal();
  draw();
  prompt();
  return () => dialog.close();
}
