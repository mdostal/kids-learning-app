import { lineGroup } from '../content';
import {
  Greenhouse, needs, plants, stages, stageOf, visitorOf,
  type Light, type Outcome, type Plant, type Pot, type Soil, type Stage, type Tool, type Visitor,
} from '../core/lantern/greenhouse';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './greenhouse.css';

const plantNames: Record<Plant, string> = {
  sunflower: 'sunflower', bluebell: 'bluebell', lily: 'lily', rainbow: 'rainbow sunflower', moonflower: 'moonflower',
};
const blooms: Record<Plant, string> = { sunflower: '🌻', bluebell: '🪻', lily: '🌷', rainbow: '🌻', moonflower: '🌼' };
const visitorNames: Record<Visitor, string> = {
  bumblebee: 'bumblebee', 'blue-butterfly': 'blue butterfly', 'orange-butterfly': 'orange butterfly', moth: 'moth',
};
const visitorIcons: Record<Visitor, string> = { bumblebee: '🐝', 'blue-butterfly': '🦋', 'orange-butterfly': '🦋', moth: '🦋' };
const toolIcons: Record<Tool, string> = { seed: '🫘', water: '💧', sun: '☀️' };
const toolNames: Record<Tool, string> = { seed: 'seed packet', water: 'watering can', sun: 'sunbeam' };
const numbers = ['one', 'two', 'three', 'four', 'five'];
// A flat, original closed bud: a green stem holding a pink teardrop.
const BUD = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 46 V22" stroke="#3f9a4a" stroke-width="4"/>' +
  '<path d="M24 30 Q14 26 12 18 Q20 20 24 28" fill="#5cc165"/><path d="M24 24 Q15 16 24 3 Q33 16 24 24 Z" fill="#f27ba6" stroke="#b04577" stroke-width="2"/></svg>';

/** A stage's picture; a bloom is the plant's own flower. */
function stagePicture(stage: Stage, plant: Plant = 'sunflower'): string {
  return stage === 'seed' ? '🫘' : stage === 'sprout' ? '🌱' : stage === 'stem' ? '🌿' : stage === 'bud' ? BUD : blooms[plant];
}

type Pick = Tool | Plant | 'paint' | 'pattern';

function isPlant(pick: Pick): pick is Plant {
  return (plants as readonly string[]).includes(pick);
}

export function openGreenhouse({ progress, lines }: Services, resume: () => void) {
  const game = new Greenhouse(progress.child.greenhouse);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'greenhouse';
  dialog.ariaLabel = 'Garden Greenhouse';
  let selected: Exclude<Pick, Plant> | undefined;
  let seed: Plant = 'sunflower';
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('greenhouse.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'greenhouse.' + key;
    if (!cues.includes(id)) return next?.();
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
  const clear = control(bar, 'Clear', '🧹');

  const shelf = add('div', dialog, 'shelf');
  const pots = Array.from({ length: 3 }, (_, i) => {
    const button = control(shelf, `pot ${i + 1}`, '', 'pot');
    const visitor = add('span', button, 'visitor');
    visitor.setAttribute('role', 'img');
    const plant = add('span', button, 'plant');
    add('span', button, 'clay');
    button.onclick = () => tendPot(i);
    return { button, visitor, plant };
  });
  const potButtons = pots.map(p => p.button);

  const rack = add('div', dialog, 'greenhouse-rack');
  const buttons = new Map<string, HTMLButtonElement>();
  function rackButton(key: string, name: string, picture: string, pick: () => void, drop?: (i: number) => void) {
    const button = control(rack, name, picture);
    button.dataset.key = key;
    buttons.set(key, button);
    if (drop) {
      rackItem(button, potButtons, pick, drop);
      // Pointer-up can replace the tools with stage cards under the finger.
      // Suppress the follow-up touch click so it cannot answer the new question.
      button.addEventListener('touchend', event => event.preventDefault(), { passive: false });
    } else button.onclick = pick;
    return button;
  }
  for (const tool of ['seed', 'water', 'sun'] as const) {
    rackButton(tool, toolNames[tool], toolIcons[tool], () => choose(tool), i => apply(tool, i));
  }
  for (const stage of stages) rackButton('stage-' + stage, stage, stagePicture(stage), () => name(stage));
  rackButton('sun-spot', 'sunny shelf', '☀️🪟', () => place('sun'));
  rackButton('shade-spot', 'shady corner', '🌥️🪴', () => place('shade'));
  rackButton('wet', 'wet soil', '💦', () => soil('wet'));
  rackButton('dry', 'dry soil', '🏜️', () => soil('dry'));
  for (const p of plants) {
    rackButton(p, plantNames[p] + ' seeds', blooms[p], () => choose(p), i => apply(p, i)).classList.add('seeds', p);
  }
  rackButton('paint', 'paint', '🎨', () => choose('paint'), i => apply('paint', i));
  rackButton('pattern', 'pattern', '🖌️', () => choose('pattern'), i => apply('pattern', i));

  function drawPot(i: number, pot: Pot) {
    const { button, visitor, plant } = pots[i];
    const stage = stageOf(pot);
    plant.innerHTML = stage ? stagePicture(stage, pot.plant) : '';
    button.dataset.plant = pot.plant ?? '';
    button.dataset.stage = stage ?? '';
    button.dataset.paint = pot.paint;
    button.dataset.pattern = pot.pattern;
    const who = visitorOf(pot);
    visitor.textContent = who ? visitorIcons[who] : '';
    visitor.dataset.who = who ?? '';
    visitor.ariaLabel = who ? visitorNames[who] : null;
    button.ariaLabel = `pot ${i + 1}` + (stage && pot.plant ? `, ${plantNames[pot.plant]} ${stage}` : '');
  }
  function draw() {
    demo?.cancel();
    const lesson = game.lesson;
    dialog.dataset.lesson = lesson ? String(game.step) : 'free';
    dialog.dataset.stage = game.stage;
    dialog.dataset.light = game.light ?? '';
    dialog.dataset.soil = game.soil ?? '';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    clear.hidden = !game.free;
    const shown = game.shown;
    pots.forEach((p, i) => {
      p.button.hidden = i >= shown.length;
      if (i < shown.length) drawPot(i, shown[i]);
      p.button.classList.toggle('hint', !game.free && lesson?.kind === 'grow');
    });
    for (const [key, button] of buttons) {
      const show = game.free ? plants.includes(key as Plant) || key === 'water' || key === 'sun' || key === 'paint' || key === 'pattern'
        : lesson?.kind === 'grow' ? key === 'seed' || key === 'water' || key === 'sun'
        : lesson?.kind === 'name' ? key.startsWith('stage-')
        : !game.light ? key === 'sun-spot' || key === 'shade-spot' : key === 'wet' || key === 'dry';
      button.hidden = !show;
      button.classList.remove('hint');
      button.ariaPressed = String(game.free && (key === selected || (selected === 'seed' && key === seed)));
    }
    if (lesson?.kind === 'grow') card.innerHTML = toolIcons[lesson.tool].repeat(game.left);
    else if (lesson?.kind === 'name') card.innerHTML = '🔎 ' + lesson.answer;
    else if (lesson?.kind === 'needs') card.innerHTML = visitorIcons[needs[lesson.plant].visitor] + ' ❤️ ' + blooms[lesson.plant];
    else card.textContent = '🌈';
    card.dataset.who = lesson?.kind === 'needs' ? needs[lesson.plant].visitor : '';
  }
  function prompt() {
    const lesson = game.lesson;
    if (!lesson) return say('free');
    if (lesson.kind === 'grow') return say('grow-' + lesson.grows);
    if (lesson.kind === 'name') return say('name-' + lesson.answer);
    say(`needs-${lesson.plant}-${game.light ? 'soil' : 'light'}`);
  }
  function persist() {
    progress.setGreenhouse(game.save());
  }
  function cheer(i: number) {
    if (calm) return;
    pots[i].plant.animate([{ scale: '1' }, { scale: '1.18' }, { scale: '1' }], 520);
    pots[i].visitor.animate([{ translate: '-40px -30px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 900);
  }
  /** React to a guided step. */
  function after(outcome: Outcome, done?: (next?: () => void) => void) {
    draw();
    if (!outcome) return prompt();
    persist();
    cheer(0);
    const finish = () => {
      if (outcome === 'light') say('light');
      else if (outcome === 'all') say('all');
      else prompt();
    };
    if (outcome === 'ok') return done ? done() : prompt();
    if (done) return done(finish);
    finish();
  }
  /** A guided tool use: counts out loud while the lesson counts. */
  function grow(tool: Tool) {
    const lesson = game.lesson;
    const before = game.left;
    const outcome = game.use(tool, 0);
    if (!outcome || lesson?.kind !== 'grow') return after(outcome);
    const count = numbers[lesson.count - before] ?? '';
    const bloomed = outcome !== 'ok' && lesson.grows === 'bloom';
    after(outcome, next => {
      const rest = () => bloomed ? say('bloom', {}, () => say('visit-bumblebee', {}, next)) : next?.();
      if (lesson.count > 1) say('count', { count }, rest);
      else rest();
    });
  }
  function choose(pick: Pick) {
    if (!game.free) {
      if (pick === 'seed' || pick === 'water' || pick === 'sun') grow(pick);
      else prompt();
      return;
    }
    if (isPlant(pick) || pick === 'seed') {
      if (isPlant(pick)) seed = pick;
      selected = 'seed';
      draw();
      return say('pick', { thing: plantNames[seed] + ' seeds' });
    }
    selected = pick;
    draw();
    say('pick', { thing: pick === 'water' ? 'The watering can' : pick === 'sun' ? 'Sunshine' : pick === 'paint' ? 'Paint' : 'A pattern brush' });
  }
  function apply(pick: Pick, i: number) {
    if (!game.free) return choose(pick);
    if (isPlant(pick)) seed = pick;
    selected = isPlant(pick) ? 'seed' : pick;
    tendPot(i);
  }
  function tendPot(i: number) {
    // In a lesson the pot only listens for the right tool: tapping it repeats the cue.
    if (!game.free) return prompt();
    if (!selected) return say('first');
    if (selected === 'paint' || selected === 'pattern') {
      game.paint(i, selected === 'pattern');
      persist();
      draw();
      return say(selected);
    }
    const had = visitorOf(game.shelf[i]);
    if (!game.use(selected, i, seed)) {
      draw();
      return say(game.shelf[i].plant ? 'full' : 'empty');
    }
    persist();
    draw();
    cheer(i);
    const who = visitorOf(game.shelf[i]);
    if (who && who !== had) say('visit-' + who);
    else say(selected === 'seed' ? 'planted' : 'grew');
  }
  function name(stage: Stage) {
    const lesson = game.lesson;
    const outcome = game.name(stage);
    after(outcome, outcome && lesson?.kind === 'name' ? next => say('yes', { stage }, next) : undefined);
  }
  function place(light: Light) {
    after(game.place(light));
  }
  function soil(s: Soil) {
    const lesson = game.lesson;
    const outcome = game.soil ? false : game.water(s);
    after(outcome, outcome && lesson?.kind === 'needs' ? next => say('bloom-' + lesson.plant, {}, () => say('visit-' + needs[lesson.plant].visitor, {}, next)) : undefined);
  }
  function wiggle(target: HTMLElement | undefined) {
    if (!target) return;
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  mode.onclick = () => {
    game.toggle();
    selected = undefined;
    persist();
    draw();
    prompt();
  };
  clear.onclick = () => {
    game.clear();
    selected = undefined;
    persist();
    draw();
    say('clear');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const lesson = game.lesson;
    draw();
    say('help');
    if (!lesson) return wiggle(buttons.get(seed));
    if (lesson.kind === 'grow') wiggle(buttons.get(lesson.tool));
    else if (lesson.kind === 'name') wiggle(buttons.get('stage-' + lesson.answer));
    else if (!game.light) wiggle(buttons.get(needs[lesson.plant].light + '-spot'));
    else wiggle(buttons.get(needs[lesson.plant].soil));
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
