import { lineGroup } from '../content';
import {
  NAILS, Salon, arts, colors, extras, tools,
  type Art, type Color, type Extra, type Goal, type Look, type Outcome, type Tool,
} from '../core/lantern/salon';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './salon.css';

export const shades: Record<Color, string> = {
  pink: '#ff8fbd', blue: '#5fb2ff', yellow: '#ffd23f', purple: '#b07cff', green: '#5ccf86',
};
const icons: Record<Tool | Extra, string> = {
  comb: '', braid: '🧶', curl: '🌀', polish: '💅', clip: '🎀', fluff: '☁️', glitter: '✨', sticker: '💖',
};
const artNames: Record<Art, string> = { solid: 'Solid color', dots: 'Polka dots', stars: 'Stars', stripes: 'Stripes' };
const stickers = ['', '💖', '⭐', '🌸'];
const paws = ['left', 'right'] as const;
// Flat, original pictures: a wooden comb and a ribbon bow in the chosen color.
const COMB = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="12" width="38" height="11" rx="5" fill="#c98a5a"/>' +
  Array.from({ length: 8 }, (_, i) => `<rect x="${7 + i * 4.6}" y="20" width="2.6" height="17" rx="1.3" fill="#c98a5a"/>`).join('') + '</svg>';
const bow = (color: Color) => `<svg viewBox="0 0 64 40" aria-hidden="true"><g fill="${shades[color]}" stroke="#7a3d55" stroke-width="2.5">` +
  '<path d="M32 20 L6 6 Q2 20 6 34 Z"/><path d="M32 20 L58 6 Q62 20 58 34 Z"/><circle cx="32" cy="20" r="7"/></g></svg>';

export function openSalon({ progress, lines }: Services, resume: () => void) {
  const game = new Salon(progress.child.salon);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'salon';
  dialog.ariaLabel = 'Plushie Salon';
  let color: Color | undefined;
  let art: Art = 'solid';
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('salon.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'salon.' + key;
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
  const photo = control(bar, 'Photo', '📸');
  const clear = control(bar, 'Clear', '🧹');

  const chair = add('div', dialog, 'chair');
  const friend = control(chair, 'Friend', '', 'friend');
  const plush = add('span', friend, 'plush');
  const hair = add('span', friend, 'hair');
  const scarf = add('span', friend, 'scarf');
  const bowPin = add('span', friend, 'bow');
  const cheeks = [add('span', friend, 'cheek left'), add('span', friend, 'cheek right')];
  const glitter = add('span', friend, 'glitter');
  glitter.textContent = '✨ ✨ ✨';
  const reaction = add('span', friend, 'reaction');
  const flash = add('span', chair, 'flash');

  const pawRow = add('div', dialog, 'paws');
  const nails = paws.map((side, p) => {
    const pad = add('div', pawRow, 'paw ' + side);
    return Array.from({ length: NAILS }, (_, n) => {
      const nail = control(pad, `${side} paw nail ${n + 1}`, '', 'nail');
      nail.onclick = () => paint(p as 0 | 1, n, color);
      return nail;
    });
  });
  const allNails = nails.flat();

  const rack = add('div', dialog, 'salon-rack');
  const toolButtons = new Map<Tool | Extra, HTMLButtonElement>();
  for (const tool of [...tools, ...extras]) {
    const button = control(rack, tool, tool === 'comb' ? COMB : icons[tool], 'tool');
    toolButtons.set(tool, button);
    rackItem(button, [friend], () => use(tool), () => use(tool));
  }
  const colorButtons = new Map<Color, HTMLButtonElement>();
  for (const c of colors) {
    const button = control(rack, c, '', 'swatch');
    button.style.setProperty('--c', shades[c]);
    colorButtons.set(c, button);
    rackItem(button, allNails, () => choose(c), i => paint(i < NAILS ? 0 : 1, i % NAILS, c));
  }
  const artButtons = new Map<Art, HTMLButtonElement>();
  for (const a of arts) {
    const button = control(rack, artNames[a], '', 'swatch art');
    button.dataset.art = a;
    button.onclick = () => {
      art = a;
      draw();
      say('art', { art: artNames[a] });
    };
    artButtons.set(a, button);
  }

  function paintNail(el: HTMLElement, look: Look, p: 0 | 1, n: number) {
    const nail = look.paws[p][n];
    el.dataset.color = nail?.color ?? '';
    el.dataset.art = nail?.art ?? '';
    el.style.setProperty('--c', nail ? shades[nail.color] : '');
    el.textContent = nail?.art === 'stars' ? '★' : '';
  }
  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🌈';
    if (goal.kind === 'tool') return goal.tool === 'comb' ? COMB : icons[goal.tool];
    if (goal.kind === 'bow') return '🧣' + bow(goal.color);
    if (goal.kind === 'count') return '🖐️ ' + painted(goal.paw);
    return '💅❓';
  }
  function painted(p: 0 | 1) {
    return game.look.paws[p].filter(Boolean).length;
  }
  function draw() {
    demo?.cancel();
    const look = game.look;
    const goal = game.goal;
    dialog.dataset.request = game.request?.id ?? 'free';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    photo.hidden = clear.hidden = !game.free;
    for (const button of artButtons.values()) button.hidden = !game.free;
    card.innerHTML = cardPicture(goal);
    plush.style.backgroundImage = 'url(assets/lantern/plush/' + look.friend + '.webp)';
    friend.ariaLabel = look.friend;
    hair.dataset.style = look.style;
    hair.replaceChildren();
    for (let t = 0; t < look.tufts; t++) add('span', hair, 'tuft');
    scarf.hidden = !look.scarf;
    scarf.style.setProperty('--c', look.scarf ? shades[look.scarf] : '');
    bowPin.innerHTML = look.bow ? bow(look.bow) : '';
    for (const cheek of cheeks) cheek.textContent = stickers[look.cheeks];
    glitter.hidden = !look.glitter;
    dialog.classList.toggle('shine', look.shine);
    nails.forEach((row, p) => row.forEach((el, n) => {
      paintNail(el, look, p as 0 | 1, n);
      el.classList.toggle('hint', (goal?.kind === 'nail' || goal?.kind === 'count') && goal.paw === p && goal.nail === n);
    }));
    for (const button of [...toolButtons.values(), ...colorButtons.values()]) button.classList.remove('hint');
    for (const [c, button] of colorButtons) button.ariaPressed = String(c === color);
    for (const [a, button] of artButtons) button.ariaPressed = String(a === art);
  }
  function prompt() {
    const goal = game.goal;
    const name = game.look.friend;
    if (!goal) return say('free');
    if (goal.kind === 'tool') return say(goal.tool, { friend: name });
    if (goal.kind === 'bow') return say('bow', { friend: name, color: goal.color });
    if (goal.kind === 'count') return say('count');
    if (game.request?.id === 'mirror') return say('mirror', { friend: name, color: goal.color });
    const row = game.look.paws[goal.paw];
    const other = row.find(n => n && n.color !== goal.color)?.color ?? goal.color;
    say('pattern', { a: goal.color, b: other });
  }
  function persist() {
    progress.setSalon(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    plush.animate([{ rotate: '-5deg' }, { rotate: '5deg' }, { rotate: '0deg' }], 480);
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step; `was` is the goal it answered, `who` the friend it was for. */
  function after(outcome: Outcome, was: Goal | undefined, who: string) {
    if (!outcome) {
      draw();
      return prompt();
    }
    persist();
    draw();
    if (outcome === 'ok' && was?.kind === 'count') {
      const count = was.nail + 1;
      cheer(String(count));
      return say('number', { count: String(count) }, count === NAILS ? () => say('paw') : undefined);
    }
    cheer('💕');
    if (outcome === 'ok') return prompt();
    say('thanks', { friend: who }, () => {
      if (outcome === 'light') say('light');
      else if (outcome === 'all') say('all');
      else prompt();
    });
  }
  function use(tool: Tool | Extra) {
    if (game.free) {
      game.use(tool, color ?? 'pink');
      persist();
      draw();
      cheer(tool === 'clip' ? '🎀' : icons[tool] || '💕');
      return say('did-' + tool, { color: color ?? 'pink' });
    }
    const was = game.goal;
    const who = game.look.friend;
    const asBow = was?.kind === 'bow' && tool === 'clip' && color;
    after(asBow ? game.pick(color) : game.use(tool, color), was, who);
  }
  function choose(c: Color) {
    color = c;
    if (game.free) {
      draw();
      return say('pick', { color: c });
    }
    const was = game.goal;
    const who = game.look.friend;
    after(game.pick(c), was, who);
  }
  function paint(p: 0 | 1, n: number, c: Color | undefined) {
    if (!c) {
      if (game.free) return say('first');
      return prompt();
    }
    color = c;
    if (game.free) {
      game.paint(p, n, c, art);
      persist();
      return draw();
    }
    const was = game.goal;
    const who = game.look.friend;
    after(game.paint(p, n, c), was, who);
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  friend.onclick = () => {
    cheer('😊');
    prompt();
  };
  mode.onclick = () => {
    game.toggle();
    persist();
    draw();
    prompt();
  };
  clear.onclick = () => {
    game.clear();
    color = undefined;
    art = 'solid';
    persist();
    draw();
    say('clear');
  };
  photo.onclick = () => {
    persist();
    dialog.dataset.photo = game.look.friend;
    if (!calm) flash.animate([{ opacity: 0.95 }, { opacity: 0 }], 600);
    cheer('📸');
    say('photo');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const goal = game.goal;
    draw();
    say('help');
    if (!goal) return;
    if (goal.kind === 'tool') wiggle(toolButtons.get(goal.tool)!);
    else if (goal.kind === 'count') wiggle(nails[goal.paw][goal.nail]);
    else wiggle(colorButtons.get(goal.color)!);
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
