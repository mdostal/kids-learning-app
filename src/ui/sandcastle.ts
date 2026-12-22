import { lineGroup } from '../content';
import {
  COLS, LEVELS, SandcastleStudio, goalCol, sizes, treasures,
  type Deco, type Goal, type Outcome, type Size, type Thing, type Tower, type Treasure,
} from '../core/lantern/sandcastle';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './sandcastle.css';

/** A scallop: a fan of ridges on a little hinge. */
const SCALLOP = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 40 L4 20 Q24 -4 44 20 Z" fill="#f6b8a0" stroke="#c46f55" stroke-width="2"/>'
  + '<path d="M24 40 L12 12 M24 40 L24 6 M24 40 L36 12" stroke="#c46f55" stroke-width="2"/><rect x="19" y="38" width="10" height="6" rx="2" fill="#c46f55"/></svg>';
/** A driftwood flag: a silvery stick with a little cloth pennant. */
const FLAG = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="12" y="4" width="5" height="42" rx="2" fill="#a89580"/>'
  + '<path d="M17 6 L42 13 L17 21 Z" fill="#e8574c"/></svg>';
export const icons: Record<Treasure | Deco, string> = { scallop: SCALLOP, conch: '🐚', kelp: '🌿', driftwood: '🪵', crab: '🦀' };
/** A bucket's width on a compare card or in the rack, as a share of its button. */
const bucketWidth: Record<Size, number> = { wide: 92, middle: 66, narrow: 40 };

function blockHtml(size: Size, deco?: Deco) {
  return `<span class="block" data-size="${size}">${deco ? `<span class="deco">${icons[deco]}</span>` : ''}</span>`;
}
function bucketHtml(size: Size, full = false) {
  return `<span class="bucket${full ? ' full' : ''}" style="width:${bucketWidth[size]}%"></span>`;
}

/** One side of a compare card, as flat HTML. */
export function thingHtml(thing: Thing): string {
  if (thing.kind === 'tower') return `<span class="mini">${Array.from({ length: thing.height }, () => blockHtml('middle')).join('')}</span>`;
  if (thing.kind === 'bucket') return bucketHtml(thing.size);
  return thing.what === 'sand' ? bucketHtml('middle', true) : '<span class="kelp">🌿</span>';
}

export function openSandcastle({ progress, lines, sound }: Services, resume: () => void) {
  const game = new SandcastleStudio(progress.child.sandcastle);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'sandcastle';
  dialog.ariaLabel = 'Sand Beach';
  // Free play holds one thing at a time: a bucket size, a treasure, a crab door or the scoop.
  let held: Size | Deco | 'driftwood' | 'scoop' | undefined;
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('sandcastle.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'sandcastle.' + key;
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
  const moat = control(bar, 'Moat', '🌊');
  const tide = control(bar, 'Tide', '🫧');

  const stage = add('div', dialog, 'stage');
  const choices = add('div', stage, 'choices');
  const sides = ([0, 1] as const).map(side => control(choices, side ? 'right' : 'left', '', 'choice'));
  const beach = add('div', stage, 'beach');
  const span = add('div', beach, 'arch-span');
  const towers = Array.from({ length: COLS }, (_, i) => control(beach, `tower ${i + 1}`, '', 'tower'));
  const water = add('div', stage, 'moat');
  water.innerHTML = '<span class="bridge">🪵</span>';
  const reaction = add('span', stage, 'reaction');

  const rack = add('div', dialog, 'sand-rack');
  const sizeButtons = new Map<Size, HTMLButtonElement>();
  for (const s of sizes) {
    const button = control(rack, s, bucketHtml(s), 'pail');
    sizeButtons.set(s, button);
    rackItem(button, towers, () => chooseSize(s), i => onTower(i, s));
  }
  const treasureButtons = new Map<Treasure | 'crab', HTMLButtonElement>();
  for (const t of [...treasures, 'crab'] as const) {
    const button = control(rack, t, icons[t], 'treasure');
    treasureButtons.set(t, button);
    rackItem(button, towers, () => chooseTreasure(t), i => onTower(i, t));
  }
  const scoop = control(rack, 'scoop', '🥄', 'scoop');
  scoop.onclick = () => {
    held = 'scoop';
    draw();
    say('scoop');
  };

  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🏰';
    if (goal.kind === 'compare') return { tall: '⬆️', short: '⬇️', wide: '↔️', narrow: '➡️⬅️', heavy: '🪨', light: '🪶' }[goal.word];
    if (goal.kind === 'treasure') return icons[goal.treasure] + '❓';
    if (goal.kind === 'stack') return blockHtml(goal.size) + '❓';
    return '🐚🪞❓';
  }
  function towerHtml(tower: Tower) {
    return tower.blocks.map(b => blockHtml(b.size, b.deco)).join('') + (tower.flag ? `<span class="flag">${FLAG}</span>` : '');
  }
  function draw() {
    demo?.cancel();
    const goal = game.goal;
    const glow = goalCol(goal);
    dialog.dataset.lesson = game.lesson?.id ?? 'free';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    moat.hidden = tide.hidden = !game.free;
    card.innerHTML = cardPicture(goal);
    choices.hidden = goal?.kind !== 'compare';
    beach.hidden = goal?.kind === 'compare' || goal?.kind === 'treasure';
    if (goal?.kind === 'compare') sides.forEach((el, i) => { el.innerHTML = thingHtml(goal.pair[i]); });
    span.hidden = game.lesson?.id !== 'arch';
    water.hidden = !(game.free && game.moat);
    towers.forEach((el, i) => {
      const tower = game.beach[i];
      el.innerHTML = towerHtml(tower);
      el.dataset.height = String(tower.blocks.length);
      el.classList.toggle('hint', glow === i);
      // The glowing block in the arch lesson: the one still waiting for its shell.
      const level = goal?.kind === 'deco' && goal.col === i ? goal.level : -1;
      el.querySelectorAll('.block').forEach((b, j) => b.classList.toggle('hint', j === level));
    });
    for (const button of [...sizeButtons.values(), ...treasureButtons.values(), ...sides, scoop]) button.classList.remove('hint');
    treasureButtons.get('crab')!.hidden = scoop.hidden = !game.free;
    for (const [s, button] of sizeButtons) button.ariaPressed = String(game.free && held === s);
    for (const [t, button] of treasureButtons) button.ariaPressed = String(game.free && held === t);
    scoop.ariaPressed = String(game.free && held === 'scoop');
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say('free');
    if (goal.kind === 'compare') return say(goal.word);
    if (goal.kind === 'treasure') return say('treasure', { treasure: goal.treasure });
    if (goal.kind === 'stack') return say('stepped-' + goal.size);
    say('arch');
  }
  function persist() {
    progress.setSandcastle(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    stage.animate([{ scale: '1' }, { scale: '1.02' }, { scale: '1' }], 420);
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step; `was` is the goal it answered. */
  function after(outcome: Outcome, was: Goal | undefined) {
    if (!outcome) {
      draw();
      return prompt();
    }
    sound.play(Tones.pat);
    persist();
    draw();
    cheer('✨');
    const next = () => {
      if (outcome === 'ok') prompt();
      else if (outcome === 'light') say('light-done');
      else if (outcome === 'all') say('all');
      else say('built', {}, prompt);
    };
    // Naming a treasure says what it is before the next cue.
    if (was?.kind === 'treasure') return say('about-' + was.treasure, {}, next);
    if (outcome === 'ok') return prompt();
    cheer('🏰');
    next();
  }
  function chooseSize(s: Size) {
    if (game.free) {
      held = s;
      draw();
      return say('pick-size', { size: s });
    }
    const was = game.goal;
    after(game.pack(s), was);
  }
  function chooseTreasure(t: Treasure | 'crab') {
    if (game.free) {
      held = t;
      draw();
      return t === 'driftwood' ? say('flag') : say('pick-deco', { deco: t });
    }
    const was = game.goal;
    if (was?.kind === 'treasure' && t !== 'crab') return after(game.treasure(t), was);
    after(game.decorate(t), was);
  }
  /** A tap on a tower, or a bucket or treasure slid onto it. */
  function onTower(i: number, use?: Size | Deco | 'driftwood') {
    if (!game.free) {
      const was = game.goal;
      if (goalCol(was) !== i || !use) return prompt();
      if ((sizes as readonly string[]).includes(use)) return after(game.pack(use as Size, i), was);
      return after(game.decorate(use as Deco | 'driftwood', i), was);
    }
    if (use) held = use;
    let done: Outcome = false;
    if (!held) {
      draw();
      return say('first');
    }
    if (held === 'scoop') done = game.scoop(i);
    else if ((sizes as readonly string[]).includes(held)) {
      if (game.beach[i].blocks.length >= LEVELS) {
        draw();
        return say('full');
      }
      done = game.pack(held as Size, i);
    } else done = game.decorate(held as Deco | 'driftwood', i);
    if (!done) {
      draw();
      return say('first');
    }
    sound.play(Tones.pat);
    persist();
    draw();
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  sides.forEach((el, side) => { el.onclick = () => { const was = game.goal; after(game.choose(side as 0 | 1), was); }; });
  towers.forEach((el, i) => { el.onclick = () => onTower(i); });
  mode.onclick = () => {
    game.toggle();
    persist();
    draw();
    prompt();
  };
  moat.onclick = () => {
    game.carve();
    persist();
    draw();
    cheer(game.moat ? '🌊' : '🏖️');
    say(game.moat ? 'moat' : 'no-moat');
  };
  tide.onclick = () => {
    game.tide();
    held = undefined;
    persist();
    if (!calm) beach.animate([{ opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }], 900);
    draw();
    say('tide');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const goal = game.goal;
    draw();
    say('help');
    if (!goal) return;
    if (goal.kind === 'compare') wiggle(sides[goal.answer]);
    else if (goal.kind === 'treasure') wiggle(treasureButtons.get(goal.treasure)!);
    else if (goal.kind === 'stack') wiggle(sizeButtons.get(goal.size)!);
    else wiggle(treasureButtons.get(goal.deco as Treasure)!);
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
