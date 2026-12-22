import { lineGroup } from '../content';
import {
  KiteStudio, MAX_BOWS, SKY_COLS, SKY_ROWS, colors, flight, shapes, sides,
  type Color, type Goal, type Kite, type Outcome, type Shape, type Side, type Wind,
} from '../core/lantern/kites';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './kites.css';

/** The rack's shape pictures: a diamond and a box on bamboo struts, and a dragon. */
const DIAMOND = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3 L43 20 L24 45 L5 20 Z" fill="#e8574c" stroke="#8a5a35" stroke-width="2"/>'
  + '<path d="M24 3 V45 M5 20 H43" stroke="#c9a26b" stroke-width="2.5"/></svg>';
const BOX = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="5" width="34" height="38" rx="2" fill="#4a90d9" stroke="#8a5a35" stroke-width="2"/>'
  + '<path d="M7 5 L41 43 M41 5 L7 43" stroke="#c9a26b" stroke-width="2.5"/></svg>';
export const shapeIcons: Record<Shape, string> = { diamond: DIAMOND, box: BOX, dragon: '🐉' };
export const tissue: Record<Color, string> = { red: '#e8574c', blue: '#4a90d9', yellow: '#f5c542', green: '#5cb85c' };
/** Each wind word as a picture on a compare card. */
export const windPictures: Record<Wind, string> = {
  breeze: '<span class="breeze">🍃</span>',
  gust: '<span class="gust">🌬️</span>',
  lift: '<span class="lift">🪁</span><span class="arrow">⬆️</span>',
  tail: '<span class="tail-card">🎀<br>🎀<br>🎀</span>',
};

export function openKiteWorkshop({ progress, lines, sound }: Services, resume: () => void) {
  const game = new KiteStudio(progress.child.kites);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'kites';
  dialog.ariaLabel = 'Kite Workshop';
  if (calm) dialog.dataset.calm = '';
  // Free play holds one tissue colour at a time, and the kite is either on the bench or in the sky.
  let held: Color | undefined;
  let flying = false;
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('kites.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'kites.' + key;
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
  const fresh = control(bar, 'New kite', '🫧');

  const stage = add('div', dialog, 'stage');
  const choices = add('div', stage, 'choices');
  const cards = ([0, 1] as const).map(side => control(choices, side ? 'right' : 'left', '', 'choice'));
  const bench = add('div', stage, 'bench');
  const kiteEl = add('div', bench, 'kite');
  const wings = sides.map(side => control(kiteEl, `${side} wing`, '', 'wing'));
  const face = add('span', kiteEl, 'face');
  face.textContent = '🐲';
  const tailsEl = add('div', bench, 'tails');
  const sky = add('div', stage, 'sky');
  const cells = Array.from({ length: SKY_COLS * SKY_ROWS }, (_, i) => control(sky, `sky ${i + 1}`, '', 'cell'));
  const reaction = add('span', stage, 'reaction');

  const rack = add('div', dialog, 'kite-rack');
  const shapeButtons = new Map<Shape, HTMLButtonElement>();
  for (const s of shapes) {
    const button = control(rack, s, shapeIcons[s], 'shape');
    shapeButtons.set(s, button);
    button.onclick = () => chooseShape(s);
  }
  const colorButtons = new Map<Color, HTMLButtonElement>();
  for (const c of colors) {
    const button = control(rack, c, `<span class="swatch" style="background:${tissue[c]}"></span>`, 'color');
    colorButtons.set(c, button);
    rackItem(button, wings, () => chooseColor(c), i => onWing(sides[i], c));
  }
  const bowButton = control(rack, 'bow', '🎀', 'bow');
  const snip = control(rack, 'snip', '✂️', 'snip');
  const ribbon = control(rack, 'ribbon', '〰️', 'ribbon');
  const fly = control(rack, 'Fly', '🪁', 'fly');

  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🪁';
    if (goal.kind === 'shape') return shapeIcons[goal.shape] + '❓';
    if (goal.kind === 'count') return '🎀'.repeat(goal.n);
    if (goal.kind === 'word') return windPictures[goal.word] + '❓';
    if (goal.kind === 'panel') return '⚖️❓';
    if (goal.kind === 'weigh') return '🌀➡️🎀';
    return '🪁⬆️';
  }
  function drawKite(kite: Kite) {
    kiteEl.dataset.shape = kite.shape;
    kiteEl.dataset.flight = flight(kite);
    wings.forEach((el, i) => {
      const color = kite[sides[i]];
      el.style.setProperty('--tissue', color ? tissue[color] : '#fffaf0');
      el.dataset.color = color ?? 'plain';
    });
    face.hidden = kite.shape !== 'dragon';
    tailsEl.innerHTML = Array.from({ length: kite.tails }, () => `<span class="tail">${'<span class="tied">🎀</span>'.repeat(kite.bows)}</span>`).join('');
    tailsEl.dataset.bows = String(kite.bows);
  }
  function draw() {
    demo?.cancel();
    const goal = game.goal;
    if (!game.free) flying = false;
    dialog.dataset.lesson = game.lesson?.id ?? (flying ? 'sky' : 'free');
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    fresh.hidden = !game.free || flying;
    card.innerHTML = cardPicture(goal);
    choices.hidden = goal?.kind !== 'word';
    if (goal?.kind === 'word') cards.forEach((el, i) => { el.innerHTML = windPictures[goal.pair[i]]; });
    bench.hidden = goal?.kind === 'word' || flying;
    sky.hidden = !flying;
    drawKite(game.kite);
    wings[1].classList.toggle('hint', goal?.kind === 'panel');
    kiteEl.classList.toggle('hint', goal?.kind === 'launch');
    const bells = game.bells;
    const how = flight(game.kite);
    cells.forEach((el, i) => {
      el.innerHTML = i === game.at ? `<span class="flyer" data-flight="${how}">🪁</span>` : bells.includes(i) ? '<span class="bell">🔔</span>' : '';
    });
    for (const button of [...shapeButtons.values(), ...colorButtons.values(), ...cards, bowButton, fly]) button.classList.remove('hint');
    // Each lesson shows only the tools it needs; free play shows them all.
    const tools = game.free ? 'all' : goal?.kind;
    for (const button of shapeButtons.values()) button.hidden = flying || !(tools === 'all' || tools === 'shape');
    for (const button of colorButtons.values()) button.hidden = flying || !(tools === 'all' || tools === 'panel');
    bowButton.hidden = flying || !(tools === 'all' || tools === 'count' || tools === 'weigh');
    snip.hidden = ribbon.hidden = flying || !game.free;
    fly.hidden = !(tools === 'all' || tools === 'launch');
    fly.ariaLabel = flying ? 'Land' : 'Fly';
    fly.textContent = flying ? '🏠' : '🪁';
    for (const [c, button] of colorButtons) button.ariaPressed = String(game.free && held === c);
    for (const [s, button] of shapeButtons) button.ariaPressed = String(game.free && game.kite.shape === s);
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say(flying ? 'fly' : 'free');
    if (goal.kind === 'shape') return say('shape', { shape: goal.shape });
    if (goal.kind === 'count') return say('count', { n: String(goal.n) });
    if (goal.kind === 'word') return say(goal.word);
    say(goal.kind);
  }
  function persist() {
    progress.setKites(game.save());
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
    if (outcome === 'more') {
      sound.play(Tones.rustle);
      draw();
      return say('bow', { count: String(game.kite.bows) });
    }
    sound.play(was?.kind === 'launch' ? Tones.whoosh : Tones.rustle);
    persist();
    draw();
    cheer('✨');
    const next = () => {
      if (outcome === 'ok') prompt();
      else if (outcome === 'light') say('light-done');
      else if (outcome === 'all') say('all');
      else say('built', {}, prompt);
    };
    if (outcome !== 'ok') cheer('🪁');
    // Naming a shape says what it is, and a count says the last number, before the next cue.
    if (was?.kind === 'shape') return say('about-' + was.shape, {}, next);
    if (was?.kind === 'count') return say('bow', { count: String(was.n) }, next);
    if (was?.kind === 'launch') {
      if (!calm) bench.animate([{ translate: '0 0' }, { translate: '0 -40px' }, { translate: '0 0' }], 900);
      return say('steady', {}, next);
    }
    next();
  }
  function chooseShape(s: Shape) {
    if (game.free) {
      game.shape(s);
      sound.play(Tones.rustle);
      persist();
      draw();
      return say('about-' + s);
    }
    const was = game.goal;
    after(game.shape(s), was);
  }
  function chooseColor(c: Color) {
    if (game.free) {
      held = c;
      draw();
      return say('pick-color', { color: c });
    }
    const was = game.goal;
    after(game.paint(c), was);
  }
  /** A tap on a wing, or a colour slid onto it. */
  function onWing(side: Side, use?: Color) {
    if (!game.free) {
      const was = game.goal;
      if (was?.kind === 'launch') return after(game.launch(), was);
      if (was?.kind !== 'panel' || side !== 'right' || !use) return prompt();
      return after(game.paint(use, side), was);
    }
    if (use) held = use;
    if (!held) {
      draw();
      return say('first');
    }
    game.paint(held, side);
    sound.play(Tones.rustle);
    persist();
    draw();
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  cards.forEach((el, side) => { el.onclick = () => { const was = game.goal; after(game.choose(side as 0 | 1), was); }; });
  wings.forEach((el, i) => { el.onclick = () => onWing(sides[i]); });
  cells.forEach((el, i) => {
    el.onclick = () => {
      const done = game.swoop(i);
      if (!done) return;
      if (done === 'ok') sound.play(Tones.whoosh);
      else sound.play(Tones.chime);
      persist();
      draw();
      if (done === 'more') {
        cheer('🔔');
        say('ring');
      } else if (done === 'lesson') {
        cheer('🎉');
        say('bells');
      }
    };
  });
  bowButton.onclick = () => {
    if (game.free) {
      if (game.kite.bows >= MAX_BOWS) {
        draw();
        return say('full');
      }
      game.bow();
      sound.play(Tones.rustle);
      persist();
      draw();
      return say('bow', { count: String(game.kite.bows) });
    }
    const was = game.goal;
    after(game.bow(), was);
  };
  snip.onclick = () => {
    if (!game.snip()) return;
    sound.play(Tones.rustle);
    persist();
    draw();
  };
  ribbon.onclick = () => {
    game.ribbon();
    sound.play(Tones.rustle);
    persist();
    draw();
    if (game.kite.tails > 1) say('ribbon');
  };
  fly.onclick = () => {
    if (!game.free) {
      const was = game.goal;
      return after(game.launch(), was);
    }
    flying = !flying;
    if (flying) game.launch();
    sound.play(Tones.whoosh);
    draw();
    if (!flying) return say('land');
    // Any kite flies; a spinning or tipping one gets a gentle hint why.
    const how = flight(game.kite);
    say(how === 'spin' ? 'spinning' : how === 'tilt' ? 'tilting' : 'fly');
  };
  mode.onclick = () => {
    game.toggle();
    flying = false;
    persist();
    draw();
    prompt();
  };
  fresh.onclick = () => {
    game.fresh();
    held = undefined;
    persist();
    draw();
    say('fresh');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const goal = game.goal;
    draw();
    say('help');
    if (!goal) return;
    if (goal.kind === 'shape') wiggle(shapeButtons.get(goal.shape)!);
    else if (goal.kind === 'word') wiggle(cards[goal.answer]);
    else if (goal.kind === 'panel') wiggle(colorButtons.get(goal.color)!);
    else if (goal.kind === 'launch') wiggle(fly);
    else wiggle(bowButton);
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
