import { lineGroup } from '../content';
import {
  CELLS, PINWHEEL, QuiltStudio, fabrics, goalCell, motifs, shapes,
  type Fabric, type Goal, type Motif, type Outcome, type Patch, type Shape, type Turn,
} from '../core/lantern/quilt';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './quilt.css';

export const shades: Record<Fabric, string> = {
  red: '#e8574c', orange: '#f39a3d', yellow: '#f6cf45', blue: '#4f9be6', green: '#56b878', purple: '#9b6bd6',
};
const motifIcons: Record<Motif, string> = { heart: '💗', star: '⭐', flower: '🌼', moon: '🌙' };
const CREAM = '#fff4dc';
// The two halves of a half-square triangle, by which corner the fabric fills (see Turn).
const halves: Record<Turn, [string, string]> = {
  0: ['0,0 48,0 0,48', '48,0 48,48 0,48'],
  1: ['0,0 48,0 48,48', '0,0 48,48 0,48'],
  2: ['48,0 48,48 0,48', '0,0 48,0 0,48'],
  3: ['0,0 48,48 0,48', '0,0 48,0 48,48'],
};
const gap = 'fill="#fffaf0" stroke="#b07a4c" stroke-width="2" stroke-dasharray="4 3"';

/** A patch as flat SVG; an empty triangle half is a dashed gap. */
export function patchSvg(patch: Pick<Patch, 'shape' | 'fabric' | 'turn' | 'other'>, gapped = true): string {
  if (patch.shape === 'square') return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="${shades[patch.fabric]}"/></svg>`;
  const [half, rest] = halves[patch.turn];
  const other = patch.other ? `fill="${shades[patch.other]}"` : gapped ? gap : `fill="${CREAM}"`;
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="${rest}" ${other}/><polygon points="${half}" fill="${shades[patch.fabric]}"/></svg>`;
}

/** The finished pinwheel, for the guided card. */
function pinwheelSvg(): string {
  const cells = PINWHEEL.map(([cell, turn]) => {
    const [half, rest] = halves[turn];
    const x = (cell % 4) - 1;
    const y = Math.floor(cell / 4) - 1;
    return `<g transform="translate(${x * 48} ${y * 48})"><polygon points="${rest}" fill="${shades.yellow}"/><polygon points="${half}" fill="${shades.red}"/></g>`;
  });
  return `<svg viewBox="0 0 96 96" aria-hidden="true">${cells.join('')}</svg>`;
}

export function openQuiltStudio({ progress, lines, sound }: Services, resume: () => void) {
  const game = new QuiltStudio(progress.child.quilt);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'quilt';
  dialog.ariaLabel = 'Quilt Corner';
  // Free play holds a shape and a fabric together; a held motif is sewn on instead until a fabric is picked.
  let shape: Shape = 'square';
  let fabric: Fabric | undefined;
  let motif: Motif | undefined;
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('quilt.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'quilt.' + key;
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
  const drape = control(bar, 'Picnic', '🧺');
  const clear = control(bar, 'Clear', '🧹');

  const stage = add('div', dialog, 'stage');
  const blanket = add('div', stage, 'blanket');
  const cells = Array.from({ length: CELLS }, (_, i) => control(blanket, `patch ${i + 1}`, '', 'patch'));
  const reaction = add('span', stage, 'reaction');

  const rack = add('div', dialog, 'quilt-rack');
  const shapeButtons = new Map<Shape, HTMLButtonElement>();
  for (const s of shapes) {
    const button = control(rack, s, patchSvg({ shape: s, fabric: 'orange', turn: 0 }, false), 'cutter');
    shapeButtons.set(s, button);
    rackItem(button, cells, () => chooseShape(s), i => onCell(i, { shape: s }));
  }
  const fabricButtons = new Map<Fabric, HTMLButtonElement>();
  for (const f of fabrics) {
    const button = control(rack, f, '', 'bolt');
    button.style.setProperty('--c', shades[f]);
    fabricButtons.set(f, button);
    rackItem(button, cells, () => chooseFabric(f), i => onCell(i, { fabric: f }));
  }
  const motifButtons = new Map<Motif, HTMLButtonElement>();
  for (const m of motifs) {
    const button = control(rack, m, motifIcons[m], 'motif');
    motifButtons.set(m, button);
    rackItem(button, cells, () => chooseMotif(m), i => onCell(i, { motif: m }));
  }

  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🧵';
    if (goal.kind === 'name') return patchSvg({ shape: goal.shape, fabric: 'orange', turn: 0 }, false);
    if (goal.kind === 'tile') return patchSvg({ shape: 'triangle', fabric: 'purple', turn: 0 }) + '❓';
    if (goal.kind === 'family') return goal.family === 'warm' ? '🔥🧵' : '❄️🧵';
    if (goal.kind === 'spin') return pinwheelSvg();
    return game.lesson?.id === 'mirror' ? '🪞❓' : '🟨🟦🟨❓';
  }
  function draw() {
    demo?.cancel();
    const goal = game.goal;
    const glow = goalCell(goal);
    dialog.dataset.lesson = game.lesson?.id ?? 'free';
    stage.dataset.drape = game.free ? game.drape : 'frame';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    drape.hidden = clear.hidden = !game.free;
    drape.ariaLabel = game.drape === 'bed' ? 'Picnic' : 'Bed';
    drape.textContent = game.drape === 'bed' ? '🧺' : '🛏️';
    card.innerHTML = cardPicture(goal);
    cells.forEach((el, i) => {
      const patch = game.quilt[i];
      el.dataset.fabric = patch?.fabric ?? '';
      el.innerHTML = patch ? patchSvg(patch) + (patch.motif ? `<span class="sewn">${motifIcons[patch.motif]}</span>` : '') : '';
      el.classList.toggle('hint', glow === i);
    });
    for (const button of [...shapeButtons.values(), ...fabricButtons.values(), ...motifButtons.values()]) button.classList.remove('hint');
    for (const button of motifButtons.values()) button.hidden = !game.free;
    for (const [s, button] of shapeButtons) button.ariaPressed = String(game.free && !motif && shape === s);
    for (const [f, button] of fabricButtons) button.ariaPressed = String(game.free && !motif && fabric === f);
    for (const [m, button] of motifButtons) button.ariaPressed = String(motif === m);
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say('free');
    if (goal.kind === 'name') return say('name-' + goal.shape);
    if (goal.kind === 'tile') return say('tile');
    if (goal.kind === 'family') return say(goal.family);
    if (goal.kind === 'spin') return say('pinwheel');
    say(game.lesson?.id === 'mirror' ? 'mirror' : 'checker');
  }
  function persist() {
    progress.setQuilt(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    blanket.animate([{ scale: '1' }, { scale: '1.03' }, { scale: '1' }], 420);
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step; `was` is the goal it answered. */
  function after(outcome: Outcome, was: Goal | undefined) {
    if (!outcome) {
      draw();
      return prompt();
    }
    sound.play(Tones.stitch);
    persist();
    draw();
    cheer('✨');
    const next = () => {
      if (outcome === 'ok') prompt();
      else if (outcome === 'light' || outcome === 'all') say(outcome);
      else say('sewn', {}, prompt);
    };
    if (was?.kind === 'tile') return say('tiled', {}, next);
    // A blade still turning keeps its cue short.
    if (was?.kind === 'spin' && game.goal === was) return say('turn');
    if (outcome === 'ok') return prompt();
    cheer('🧵');
    next();
  }
  function chooseShape(s: Shape) {
    if (game.free) {
      shape = s;
      motif = undefined;
      draw();
      return say('pick-shape', { shape: s });
    }
    const was = game.goal;
    after(game.shape(s), was);
  }
  function chooseFabric(f: Fabric) {
    if (game.free) {
      fabric = f;
      motif = undefined;
      draw();
      return say('pick-fabric', { fabric: f });
    }
    const was = game.goal;
    after(game.fabric(f), was);
  }
  function chooseMotif(m: Motif) {
    if (!game.free) return prompt();
    motif = m;
    draw();
    say('pick-motif', { motif: m });
  }
  /** A tap on a patch, or a fabric, shape or motif slid onto it. */
  function onCell(i: number, use: { shape?: Shape; fabric?: Fabric; motif?: Motif } = {}) {
    if (!game.free) {
      const was = game.goal;
      if (was?.kind === 'spin') return after(goalCell(was) === i ? game.spin(i) : false, was);
      if (goalCell(was) !== i) return prompt();
      if (use.fabric) return after(game.fabric(use.fabric), was);
      if (use.shape) return after(game.shape(use.shape), was);
      return prompt();
    }
    if (use.motif) motif = use.motif;
    if (use.shape) [shape, motif] = [use.shape, undefined];
    if (use.fabric) [fabric, motif] = [use.fabric, undefined];
    let done: Outcome;
    if (motif) done = game.sew(i, motif);
    else if (fabric) done = game.lay(i, shape, fabric);
    else done = game.spin(i);
    if (!done) {
      draw();
      return say('first');
    }
    sound.play(Tones.stitch);
    persist();
    draw();
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  cells.forEach((el, i) => { el.onclick = () => onCell(i); });
  mode.onclick = () => {
    game.toggle();
    persist();
    draw();
    prompt();
  };
  drape.onclick = () => {
    const where = game.drape === 'bed' ? 'picnic' : 'bed';
    game.drapeOn(where);
    persist();
    draw();
    cheer(where === 'bed' ? '🛏️' : '🧺');
    say(where);
  };
  clear.onclick = () => {
    game.clear();
    motif = undefined;
    persist();
    draw();
    say('clear');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const goal = game.goal;
    draw();
    say('help');
    if (!goal) return;
    if (goal.kind === 'name') wiggle(shapeButtons.get(goal.shape)!);
    else if (goal.kind === 'tile') wiggle(shapeButtons.get('triangle')!);
    else if (goal.kind === 'family') wiggle(fabricButtons.get(goal.family === 'warm' ? 'orange' : 'blue')!);
    else if (goal.kind === 'fabric') wiggle(fabricButtons.get(goal.fabric)!);
    else wiggle(cells[goal.cell]);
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
