import { lineGroup } from '../content';
import {
  figures, folds, hulls, moveOf, papers, stamps, HULL_SPEED, ORDER, ORDER_SHUFFLED, RECIPES, SHEET, OrigamiBench,
  type Craft, type Figure, type Fold, type Hull, type OrderCard, type Paper, type Result, type Stamp,
} from '../core/lantern/origami';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './origami.css';

const SVG = 'http://www.w3.org/2000/svg';
const paperColours: Record<Paper, string> = { coral: '#f28b7d', sky: '#7cc4ef', leaf: '#8fd17a', sun: '#ffd35c', plum: '#b88ee0' };
const stampIcons: Record<Stamp, string> = { dot: '⚪', star: '⭐', flower: '🌸', wave: '🌊', heart: '💗' };
const figureIcons: Record<Figure, string> = { boat: '⛵', frog: '🐸', crane: '🐦', crown: '👑' };
const foldNames: Record<Fold, string> = { half: 'half', corner: 'corner to corner', triangle: 'triangle', diamond: 'diamond' };

/** The crease lines drawn on a 100×100 sheet for each fold. */
const creaseLines: Record<Fold, string> = {
  half: 'M0 50H100',
  corner: 'M0 100L100 0',
  triangle: 'M50 0L0 50M50 0L100 50',
  diamond: 'M50 0L0 50L50 100L100 50Z',
};
/** The shape the sheet takes after that fold. */
const foldedShapes: Record<Fold | 'square', string> = {
  square: 'M0 0H100V100H0Z',
  half: 'M0 50H100V100H0Z',
  corner: 'M0 100L100 0V100Z',
  triangle: 'M0 50L50 0L100 50V100H0Z',
  diamond: 'M50 0L100 50L50 100L0 50Z',
};
/** Hull outlines (seen from the front) for the race. */
const hullShapes: Record<Hull, string> = {
  pointy: 'M5 20H95L50 90Z',
  round: 'M5 20H95Q95 90 50 90Q5 90 5 20Z',
  flat: 'M5 20H95V70H5Z',
};
/** A picture for each spoken cue, on the card that repeats it. */
const cueIcons: Record<string, string> = {
  half: '📄➗', corner: '📄↗️', triangle: '🔺', diamond: '🔷', fold: '👆📄', first: '1️⃣', next: '2️⃣', last: '3️⃣',
  float: '⛵🌊', boat: '⛵', frog: '🐸', 'step-half': '➗', 'step-corner': '↗️', 'step-triangle': '🔺', 'step-diamond': '🔷',
  'race-pointy': '🔻', 'race-round': '🥣', 'race-flat': '▬', fastest: '🏁', free: '🌈⛵',
};
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 8000;
/** "Off it floats" is said before the next cue. */
const FLOATED_MS = 3000;

/** A small square picture: a sheet, its crease lines, or a hull. */
function picture(shape: string, lines?: string, fill = '#fffbee'): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-4 -4 108 108');
  svg.setAttribute('aria-hidden', 'true');
  const sheet = document.createElementNS(SVG, 'path');
  sheet.setAttribute('d', shape);
  sheet.setAttribute('fill', fill);
  sheet.setAttribute('class', 'sheet');
  svg.append(sheet);
  if (lines) {
    const crease = document.createElementNS(SVG, 'path');
    crease.setAttribute('d', lines);
    crease.setAttribute('class', 'crease');
    svg.append(crease);
  }
  return svg;
}

/** Draw a craft badge: the figure on its washi paper with its stamps. */
export function paintCraft(el: HTMLElement, craft: Craft) {
  el.style.setProperty('--paper', paperColours[craft.paper]);
  el.textContent = figureIcons[craft.figure];
  el.dataset.move = moveOf(craft.figure);
  if (craft.stamps.length) {
    const s = document.createElement('small');
    s.textContent = craft.stamps.map((st) => stampIcons[st]).join('');
    el.append(s);
  }
}

export function openOrigami({ progress, lines, sound }: Services, resume: () => void) {
  const bench = new OrigamiBench(progress.child.origami);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'origami';
  dialog.ariaLabel = 'Folding Bench';
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  /** The craft just launched glows on the brook once. */
  let justLaunched = false;
  /** Choosing is the lesson, so its answer only glows after a miss (or on Help). */
  let missed = false;
  const cues = lineGroup('origami.');
  function say(key: string) {
    const id = 'origami.' + key;
    if (cues.includes(id)) lines.say(id);
  }
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, css = '') {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, name: string, label: string | SVGSVGElement) {
    const el = add('button', parent);
    el.ariaLabel = name;
    el.append(label);
    return el;
  }
  const bar = add('header', dialog);
  const back = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat', '');
  const mode = control(bar, 'Free play', '');
  const help = control(bar, 'Help', '❓');
  const float = control(bar, 'Float', '⛵');
  const stage = add('div', dialog, 'stage');
  const sheet = control(stage, 'Paper', '');
  sheet.classList.add('sheet-button');
  const steps = add('div', stage, 'steps');
  const slots = add('div', stage, 'order');
  slots.role = 'group';
  slots.ariaLabel = 'First, next, last';
  const lane = add('div', stage, 'lane');
  lane.ariaLabel = 'Race lane';
  const brook = add('div', stage, 'brook');
  brook.role = 'list';
  brook.ariaLabel = 'Brook';
  const rack = add('div', dialog, 'origami-rack');

  const creaseButtons = new Map<Fold, HTMLButtonElement>();
  for (const f of folds) {
    const b = control(rack, foldNames[f], picture(foldedShapes.square, creaseLines[f]));
    b.classList.add('crease-button');
    b.onclick = () => act(bench.pickCrease(f));
    creaseButtons.set(f, b);
  }
  const orderButtons = new Map<OrderCard, HTMLButtonElement>();
  for (const c of ORDER_SHUFFLED) {
    const b = control(rack, c, c === 'boat' ? '⛵' : picture(c === 'square' ? foldedShapes.square : foldedShapes.half, c === 'folded' ? creaseLines.half : undefined));
    b.classList.add('order-card');
    b.onclick = () => act(bench.place(c));
    orderButtons.set(c, b);
  }
  const hullButtons = new Map<Hull, HTMLButtonElement>();
  for (const h of hulls) {
    const b = control(rack, h + ' hull', picture(hullShapes[h], undefined, '#fffbee'));
    b.classList.add('hull');
    b.onclick = () => {
      if (bench.free) return act(bench.pickHull(h));
      if (bench.phase === 'fastest') return guess(h);
      act(bench.race(h));
    };
    hullButtons.set(h, b);
  }
  const paperButtons = new Map<Paper, HTMLButtonElement>();
  for (const p of papers) {
    const b = control(rack, p + ' paper', '');
    b.classList.add('paper');
    b.style.background = paperColours[p];
    b.onclick = () => act(bench.pickPaper(p));
    paperButtons.set(p, b);
  }
  const stampButtons = new Map<Stamp, HTMLButtonElement>();
  for (const s of stamps) {
    const b = control(rack, s + ' stamp', stampIcons[s]);
    b.onclick = () => act(bench.stamp(s));
    stampButtons.set(s, b);
  }
  const figureButtons = new Map<Figure, HTMLButtonElement>();
  for (const f of figures) {
    const b = control(rack, f, figureIcons[f]);
    b.onclick = () => act(bench.pickFigure(f));
    figureButtons.set(f, b);
  }
  const foldAll = control(rack, 'Fold', '🙌');
  foldAll.onclick = () => {
    if (!calm && !cheering) sheet.animate([{ rotate: '0deg' }, { rotate: '-8deg', scale: '0.9' }, { rotate: '0deg' }], { duration: 500 });
    act(bench.foldAll());
  };
  const fresh = control(rack, 'Fresh sheet', '📄');

  /** The buttons that do the next right thing in a lesson. */
  function hints(): HTMLElement[] {
    if (bench.free || cheering) return [];
    switch (bench.phase) {
      case 'crease': return [creaseButtons.get(bench.wantFold!)!];
      case 'fold': return [sheet];
      case 'order': return [orderButtons.get(ORDER[bench.order.length])!];
      case 'race': return [hullButtons.get(bench.wantHull!)!];
      case 'fastest': return [hullButtons.get('pointy')!];
      default: return [float];
    }
  }

  function draw() {
    const free = bench.free;
    const phase = bench.phase;
    mode.ariaLabel = free ? 'Guided play' : 'Free play';
    mode.textContent = free ? '📋' : '🌈';
    card.textContent = cueIcons[bench.cue] ?? '';
    const offered = bench.creases;
    for (const [f, b] of creaseButtons) b.hidden = !offered.includes(f);
    for (const b of orderButtons.values()) b.hidden = phase !== 'order';
    for (const [c, b] of orderButtons) b.disabled = bench.order.includes(c);
    const racing = phase === 'race' || phase === 'fastest';
    for (const b of hullButtons.values()) b.hidden = !(racing || (free && bench.figure === 'boat'));
    for (const [h, b] of hullButtons) b.ariaPressed = String(free && bench.hull === h);
    for (const b of [...paperButtons.values(), ...stampButtons.values(), ...figureButtons.values(), foldAll, fresh]) b.hidden = !free;
    for (const [p, b] of paperButtons) b.ariaPressed = String(bench.paper === p);
    for (const [f, b] of figureButtons) b.ariaPressed = String(bench.figure === f);

    // The sheet: its folded shape, the picked crease waiting to be folded, then the finished figure.
    const last = bench.folded.at(-1);
    const target = bench.target;
    sheet.replaceChildren();
    sheet.hidden = phase === 'order' || racing;
    if (bench.ready && target) {
      sheet.textContent = figureIcons[target];
      sheet.ariaLabel = 'Paper, ' + target;
    } else {
      sheet.append(picture(foldedShapes[last ?? 'square'], bench.crease ? creaseLines[bench.crease] : undefined, paperColours[bench.paper]));
      sheet.ariaLabel = 'Paper';
    }
    if (bench.stamps.length) {
      const s = add('small', sheet);
      s.textContent = bench.stamps.map((st) => stampIcons[st]).join('');
    }
    sheet.style.setProperty('--paper', paperColours[bench.paper]);
    // A dot per fold of a whole figure.
    const recipe = target ? RECIPES[target] : undefined;
    steps.hidden = !recipe || (free && !bench.folded.length);
    steps.textContent = recipe ? '●'.repeat(Math.min(bench.folded.length, recipe.length)) + '○'.repeat(Math.max(0, recipe.length - bench.folded.length)) : '';
    // First, next, last: the three places, filled as the child puts them down.
    slots.hidden = phase !== 'order' && !(bench.lightGoal?.kind === 'order');
    slots.replaceChildren(...ORDER.map((c, i) => {
      const s = document.createElement('span');
      s.textContent = bench.order[i] ? (c === 'boat' ? '⛵' : c === 'square' ? '⬜' : '▭') : String(i + 1);
      s.classList.toggle('filled', !!bench.order[i]);
      return s;
    }));
    // The race lane: each floated hull sits as far along as it went, so speed shows even without motion.
    lane.hidden = !racing;
    lane.replaceChildren(...bench.raced.map((h) => {
      const boat = document.createElement('span');
      boat.className = 'racer';
      boat.ariaLabel = h + ' hull boat';
      boat.append(picture(hullShapes[h], undefined, paperColours.sky));
      boat.style.setProperty('--far', String(HULL_SPEED[h] / 3));
      if (calm) boat.classList.add('still');
      return boat;
    }));
    const glow = new Set((phase === 'crease' || phase === 'order' || phase === 'fastest') && !missed ? [] : hints());
    for (const b of [...creaseButtons.values(), ...orderButtons.values(), ...hullButtons.values(), sheet, float]) b.classList.toggle('hint', glow.has(b));
    brook.replaceChildren(...[...bench.fleet].reverse().map((c, i) => {
      const craft = document.createElement('span');
      craft.role = 'listitem';
      craft.ariaLabel = c.figure;
      craft.className = 'craft';
      paintCraft(craft, c);
      if (calm) craft.classList.add('still');
      if (i === 0 && justLaunched && !calm) craft.classList.add('glow');
      return craft;
    }));
    justLaunched = false;
  }

  function prompt() { say(bench.cue); }
  function later(ms: number, then: () => void) { timers.push(window.setTimeout(then, ms)); }
  function quiet() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  function save() { progress.setOrigami(bench.save()); }

  function act(result: Result) {
    if (cheering) return;
    quiet();
    missed = result === 'wrong';
    draw();
    if (result === 'wrong') {
      if (!bench.free) return prompt();
      return say(bench.stamps.length >= SHEET ? 'full' : 'free');
    }
    sound.play(Tones.tap);
    if (!bench.free) prompt();
  }

  function finish(cheer: string) {
    say(cheer);
    const wrap = () => {
      cheering = undefined;
      bench.next();
      save();
      draw();
      prompt();
    };
    cheering = wrap;
    later(CHEER_MS, wrap);
  }

  function guess(h: Hull) {
    if (cheering) return;
    quiet();
    const result = bench.guess(h);
    missed = result === 'wrong';
    if (result === 'wrong') {
      draw();
      return prompt();
    }
    sound.play(Tones.sparkle);
    save();
    if (bench.finished) finish('deeper');
    else prompt();
    draw();
  }

  sheet.onclick = () => {
    if (cheering) return;
    if (bench.phase === 'fold') {
      if (!calm) sheet.animate([{ scale: '1 1' }, { scale: '1 0.5' }, { scale: '1 1' }], { duration: 400 });
      return act(bench.foldPaper());
    }
    prompt();
  };
  float.onclick = () => {
    if (cheering) return;
    quiet();
    const figure = bench.target ?? 'boat';
    const result = bench.launch();
    if (result === 'wrong') {
      draw();
      return bench.free ? say('unfolded') : prompt();
    }
    sound.play(Tones.sparkle);
    justLaunched = true;
    save();
    if (bench.finished) finish('light');
    else if (bench.free) say(figure === 'frog' ? 'hop' : 'floated');
    else {
      say(figure === 'frog' ? 'hop' : 'floated');
      later(FLOATED_MS, prompt);
    }
    draw();
  };
  fresh.onclick = () => {
    if (cheering || !bench.fresh()) return;
    sound.play(Tones.pop);
    say('fresh');
    draw();
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = bench.free;
    cheering?.();
    quiet();
    if (bench.free === wasFree) bench.switchMode();
    draw();
    prompt();
  };
  card.onclick = prompt;
  help.onclick = () => {
    say(bench.free ? bench.cue : 'help');
    if (calm) return;
    for (const b of hints()) b.animate([{ translate: '0 0' }, { translate: '0 -14px' }, { translate: '0 0' }], { duration: 700, iterations: 3 });
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    // Leaving mid-celebration still counts the finished lesson.
    cheering?.();
    quiet();
    lines.stop();
    dialog.remove();
    resume();
  };
  dialog.classList.toggle('calm', calm);
  document.body.append(dialog);
  dialog.showModal();
  draw();
  prompt();
  return () => dialog.close();
}
