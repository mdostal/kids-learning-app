import { lineGroup } from '../content';
import { broths, dishName, faceAnimal, foods, groupOf, parts, prepOf, traitFoods, BOX, Kitchen, type Broth, type Dish, type Food, type Part, type Prep, type Result } from '../core/lantern/kitchen';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './kitchen.css';

const foodIcons: Record<Food, string> = {
  carrot: '🥕', sweetpotato: '🍠', bokchoy: '🥬', rice: '🍚', strawberry: '🍓', apple: '🍎', basil: '🌿', mint: '🍃',
};
const foodNames: Record<Food, string> = {
  carrot: 'carrot', sweetpotato: 'sweet potato', bokchoy: 'bok choy', rice: 'rice', strawberry: 'strawberry', apple: 'apple', basil: 'basil', mint: 'mint',
};
const prepIcons: Record<Prep, string> = { slice: '🔪', tear: '🤲', roll: '👐', pluck: '🤏' };
const brothColours: Record<Broth, string> = { golden: '#f2c14e', miso: '#c79a62', tomato: '#e0603f' };
const animalIcons = { bear: '🐻', bunny: '🐰', cat: '🐱' } as const;
/** A picture for each spoken cue, on the card that repeats it. */
const cueIcons: Record<string, string> = {
  root: '🥕❓', leafy: '🥬❓', grain: '🍚❓', fruit: '🍓❓', herb: '🌿❓', wash: '💧', slice: '🔪', tear: '🤲', roll: '👐', pluck: '🤏',
  pack: '🍱', serve: '🔔', 'want-crunchy': '🥕🍎', 'want-warm': '🍠🍚', 'want-leafy': '🥬🌿', 'want-sweet': '🍓🍎',
  bear: '🐻', bunny: '🐰', eyes: '👀', nose: '👃', cheeks: '😊', whiskers: '🐱', free: '🍱', soup: '🍲',
};
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 6000;
/** "To the lunch table" is said before the next cue. */
const SERVED_MS = 3000;

/** Draw a dish into an element: the bento box with its rice-ball face, or the soup bowl. */
export function paintDish(el: HTMLElement, dish: Dish, slots?: HTMLButtonElement[]) {
  if (dish.kind === 'soup') {
    el.style.setProperty('--broth', brothColours[dish.broth]);
    el.replaceChildren(...dish.toppings.map((f) => {
      const s = document.createElement('span');
      s.textContent = foodIcons[f];
      return s;
    }));
    return;
  }
  const places = slots ?? Array.from({ length: BOX }, () => {
    const s = document.createElement('span') as unknown as HTMLButtonElement;
    el.append(s);
    return s;
  });
  if (!slots) el.replaceChildren(...places);
  dish.box.forEach((f, i) => {
    const place = places[i];
    place.replaceChildren();
    place.classList.toggle('filled', !!f);
    if (i === 0 && f === 'rice') {
      const ball = document.createElement('span');
      ball.className = 'riceball';
      for (const p of dish.face) {
        const part = document.createElement('i');
        part.className = p;
        ball.append(part);
      }
      place.append(ball);
    } else if (f) place.append(foodIcons[f]);
  });
}

export function openKitchen({ progress, lines, sound }: Services, resume: () => void) {
  const kitchen = new Kitchen(progress.kitchen);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'kitchen';
  dialog.ariaLabel = 'Garden Kitchen';
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  /** The dish just served glows on the table once. */
  let justServed = false;
  /** Choosing a food is the lesson, so its answer only glows after a miss (or on Help). */
  let missed = false;
  const cues = lineGroup('kitchen.');
  function say(key: string) {
    const id = 'kitchen.' + key;
    if (cues.includes(id)) lines.say(id);
  }
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, css = '') {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, name: string, picture: string) {
    const el = add('button', parent);
    el.ariaLabel = name;
    el.textContent = picture;
    return el;
  }
  const bar = add('header', dialog);
  const back = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat', '');
  const mode = control(bar, 'Free play', '');
  const help = control(bar, 'Help', '❓');
  const bell = control(bar, 'Serve', '🔔');
  const stage = add('div', dialog, 'stage');
  const board = add('div', stage, 'board');
  board.ariaLabel = 'Cutting board';
  const boardFood = add('span', board, 'food');
  const beatDots = add('span', board, 'beats');
  const counter = add('div', stage, 'counter');
  const box = add('div', counter, 'box');
  box.role = 'group';
  box.ariaLabel = 'Lunchbox';
  const slots = Array.from({ length: BOX }, (_, i) => {
    const slot = control(box, 'Box ' + (i + 1), '');
    slot.onclick = () => {
      if (cheering) return;
      if (kitchen.phase === 'pack') return act(kitchen.pack());
      if (kitchen.free) return act(kitchen.takeOut(i));
      prompt();
    };
    return slot;
  });
  const bowl = control(counter, 'Soup bowl', '');
  bowl.classList.add('bowl');
  const table = add('div', stage, 'table');
  table.role = 'list';
  table.ariaLabel = 'Lunch table';
  const rack = add('div', dialog, 'kitchen-rack');
  const foodButtons = new Map<Food, HTMLButtonElement>();
  for (const f of foods) {
    const b = control(rack, foodNames[f], foodIcons[f]);
    b.onclick = () => act(kitchen.add(f));
    foodButtons.set(f, b);
  }
  const wash = control(rack, 'Wash', '💧');
  wash.onclick = () => {
    if (!calm && !cheering) board.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.4) saturate(1.4)' }, { filter: 'brightness(1)' }], { duration: 500 });
    act(kitchen.wash());
  };
  const prepButton = control(rack, 'slice', prepIcons.slice);
  prepButton.onclick = () => {
    if (!calm && !cheering) boardFood.animate([{ scale: '1 1' }, { scale: '1.1 0.88' }, { scale: '1 1' }], { duration: 260 });
    act(kitchen.prep());
  };
  const partButtons = new Map<Part, HTMLButtonElement>();
  for (const p of parts) {
    const b = control(rack, p.replace('-', ' '), '');
    b.classList.add('part');
    const face = add('span', b, 'riceball');
    add('i', face, p);
    b.onclick = () => act(kitchen.decorate(p));
    partButtons.set(p, b);
  }
  const brothButtons = new Map<Broth, HTMLButtonElement>();
  for (const br of broths) {
    const b = control(rack, br + ' broth', '');
    b.classList.add('broth');
    b.style.background = brothColours[br];
    b.onclick = () => act(kitchen.pour(br));
    brothButtons.set(br, b);
  }
  const stir = control(rack, 'Stir', '🥄');
  const swap = control(rack, 'Switch dish', '');
  const clear = control(rack, 'Empty', '🧽');

  /** The buttons that do the next right thing in a lesson. */
  function hints(): HTMLElement[] {
    if (kitchen.free || cheering) return [];
    switch (kitchen.phase) {
      case 'pick': return kitchen.choices.filter((f) => groupOf[f] === kitchen.groupGoal!.group).map((f) => foodButtons.get(f)!);
      case 'wash': return [wash];
      case 'prep': return [prepButton];
      case 'pack': return slots.filter((_, i) => !kitchen.bento!.box[i]);
      case 'fill': return traitFoods[kitchen.wantTrait!.trait].map((f) => foodButtons.get(f)!);
      case 'face': return [partButtons.get(kitchen.wantPart!)!];
      default: return [bell];
    }
  }

  function draw() {
    const free = kitchen.free;
    const phase = kitchen.phase;
    const dish = kitchen.dish;
    const soup = dish.kind === 'soup';
    mode.ariaLabel = free ? 'Guided play' : 'Free play';
    mode.textContent = free ? '📋' : '🌈';
    card.textContent = cueIcons[kitchen.cue] ?? '';
    const choices = kitchen.choices;
    const rice = !soup && dish.box[0] === 'rice';
    for (const [f, b] of foodButtons) b.hidden = free ? false : phase === 'pick' ? !choices.includes(f) : phase !== 'fill';
    wash.hidden = !(free || phase === 'wash');
    prepButton.hidden = !(free || phase === 'prep');
    const prep: Prep = kitchen.board ? prepOf[kitchen.board] : 'slice';
    prepButton.ariaLabel = prep;
    prepButton.textContent = prepIcons[prep];
    for (const b of partButtons.values()) b.hidden = !(free ? rice : phase === 'face');
    for (const [p, b] of partButtons) b.ariaPressed = String(!soup && dish.face.includes(p));
    for (const b of brothButtons.values()) b.hidden = !(free && soup);
    for (const [br, b] of brothButtons) b.ariaPressed = String(soup && dish.broth === br);
    stir.hidden = !(free && soup);
    swap.hidden = clear.hidden = !free;
    swap.ariaLabel = soup ? 'Lunchbox' : 'Soup';
    swap.textContent = soup ? '🍱' : '🍲';
    // The cutting board shows what is being made ready, a drop once it is washed, and a dot per prep move.
    board.hidden = free || kitchen.level !== 0 || !kitchen.board;
    boardFood.textContent = kitchen.board ? foodIcons[kitchen.board] + (kitchen.washed ? '💧' : '') : '';
    const goal = kitchen.groupGoal;
    beatDots.textContent = goal && kitchen.board ? '●'.repeat(kitchen.beats) + '○'.repeat(goal.beats - kitchen.beats) : '';
    box.hidden = soup;
    bowl.hidden = !soup;
    if (soup) paintDish(bowl, dish);
    else {
      paintDish(box, dish, slots);
      slots.forEach((s, i) => (s.ariaLabel = 'Box ' + (i + 1) + (dish.box[i] ? ' ' + foodNames[dish.box[i]!] : '')));
      const animal = rice ? faceAnimal(dish.face) : undefined;
      box.ariaLabel = animal ? 'Lunchbox, ' + animal : 'Lunchbox';
    }
    const choosing = phase === 'pick' || phase === 'fill';
    const glow = new Set(choosing && !missed ? [] : hints());
    for (const b of [...foodButtons.values(), wash, prepButton, ...partButtons.values(), ...slots, bell]) b.classList.toggle('hint', glow.has(b));
    table.replaceChildren(...[...kitchen.table].reverse().map((d, i) => {
      const plate = document.createElement('div');
      plate.role = 'listitem';
      plate.ariaLabel = dishName(d);
      plate.className = 'plate ' + d.kind;
      const animal = d.kind === 'bento' && d.box[0] === 'rice' ? faceAnimal(d.face) : undefined;
      plate.textContent = d.kind === 'soup' ? '🍲' : animal ? animalIcons[animal] : '🍱';
      if (d.kind === 'soup') plate.style.setProperty('--broth', brothColours[d.broth]);
      if (i === 0 && justServed && !calm) plate.classList.add('glow');
      return plate;
    }));
    justServed = false;
  }

  function prompt() { say(kitchen.cue); }
  function later(ms: number, then: () => void) { timers.push(window.setTimeout(then, ms)); }
  function quiet() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  function save() { progress.setKitchen(kitchen.save()); }

  function act(result: Result) {
    if (cheering) return;
    quiet();
    missed = result === 'wrong';
    draw();
    if (result === 'wrong') {
      if (!kitchen.free) return prompt();
      return say(kitchen.dish.kind === 'soup' || kitchen.dish.box.includes(null) ? 'empty' : 'full');
    }
    sound.play(Tones.tap);
    if (!kitchen.free) prompt();
  }

  bell.onclick = () => {
    if (cheering) return;
    quiet();
    const soup = kitchen.dish.kind === 'soup';
    const result = kitchen.serve();
    if (result === 'wrong') {
      draw();
      return kitchen.free ? say('empty') : prompt();
    }
    sound.play(Tones.sparkle);
    justServed = true;
    save();
    if (kitchen.finished) {
      say(kitchen.level === 0 ? 'light' : 'deeper');
      const wrap = () => {
        cheering = undefined;
        kitchen.next();
        save();
        draw();
        prompt();
      };
      cheering = wrap;
      later(CHEER_MS, wrap);
    } else if (kitchen.free) say(soup ? 'taste' : 'taste-bento');
    else {
      say('served');
      later(SERVED_MS, prompt);
    }
    draw();
  };
  const bubble = () => {
    if (cheering) return;
    const result = kitchen.stir();
    if (result === 'wrong') return say('empty');
    sound.play(Tones.pop);
    say('stir');
    if (!calm) bowl.animate([{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '4deg' }, { rotate: '0deg' }], { duration: 600 });
  };
  stir.onclick = bubble;
  bowl.onclick = bubble;
  swap.onclick = () => {
    if (cheering || !kitchen.switchDish()) return;
    sound.play(Tones.tap);
    draw();
    prompt();
  };
  clear.onclick = () => {
    if (cheering || !kitchen.empty()) return;
    sound.play(Tones.pop);
    say('fresh');
    draw();
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = kitchen.free;
    cheering?.();
    quiet();
    if (kitchen.free === wasFree) kitchen.switchMode();
    draw();
    prompt();
  };
  card.onclick = prompt;
  help.onclick = () => {
    say(kitchen.free ? kitchen.cue : 'help');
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
