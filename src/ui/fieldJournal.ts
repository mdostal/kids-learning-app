import { lineGroup } from '../content';
import {
  FieldJournal, SLOTS, answers, crayons, finds, goalFind, stamps, treeOf, trees, washes,
  type Crayon, type Find, type Goal, type Outcome, type Rubbing, type Stamp, type Tree, type Wash,
} from '../core/lantern/fieldJournal';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './fieldJournal.css';

export const shades: Record<Crayon, string> = {
  red: '#d9483b', orange: '#ee8a32', yellow: '#e9c43a', green: '#4c9a4f', blue: '#4a86d0', brown: '#8a5a35',
};
const washShades: Record<Wash, string> = { cream: '#fbf3df', sky: '#dcecf8', moss: '#e1efd2', peach: '#fbe0cf' };
const stampIcons: Record<Stamp, string> = { acorn: '🌰', ladybug: '🐞', mushroom: '🍄', snail: '🐌' };
/** What a find is called when it is spoken. */
const findNames: Record<Find, string> = {
  oak: 'oak leaf', birch: 'birch leaf', pine: 'pine needle', dogwood: 'dogwood leaf', pinecone: 'pinecone', feather: 'feather', bark: 'piece of bark',
};

/** The birch leaf's toothed edge: an oval whose rim steps in and out. */
const toothed = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * Math.PI * 2;
  const r = i % 2 ? 0.9 : 1;
  return [24 + Math.sin(a) * 13 * r, 23 - Math.cos(a) * 18 * r].map(Math.round).join();
}).join(' ');

/** Each find's outline in a 48 × 48 box, with its veins (class v): the shape a crayon rubbing picks up. */
const outlines: Record<Find, string> = {
  oak: '<path d="M24 4c6 2 2 7 8 8 6 0 2 6 6 9 5 3-2 7-2 10 2 5-5 5-8 7l-2 6h-4l-2-6c-3-2-10-2-8-7 0-3-7-7-2-10 4-3 0-9 6-9 6-1 2-6 8-8z"/><path class="v" d="M24 8v34m0-24 7-3m-7 3-7-3m7 12 9-3m-9 3-9-3"/>',
  birch: `<polygon points="${toothed}"/><path class="v" d="M24 5v40m0-29 7-4m-7 4-7-4m7 13 9-5m-9 5-9-5m9 13 7-4m-7 4-7-4"/>`,
  pine: '<path d="M24 44V20m0 2L10 6m14 16-8-18m8 18V3m0 19 8-18m-8 18L38 6M24 30 8 18m16 12 16-12"/>',
  dogwood: '<path d="M24 4c13 8 15 26 0 38-15-12-13-30 0-38z"/><path class="v" d="M24 8v38m0-28c4-2 7-1 9 1m-9-1c-4-2-7-1-9 1m9 9c4-2 8-1 10 2m-10-2c-4-2-8-1-10 2"/>',
  pinecone: '<ellipse cx="24" cy="25" rx="12" ry="18"/><path class="v" d="m13 17 11 6 11-6m-23 8 12 6 12-6m-23 8 11 6 11-6M17 10l7 5 7-5m-7-3V3"/>',
  feather: '<path d="M30 4c10 10 6 26-8 36-6-4-8-18 8-36z"/><path class="v" d="M30 4c-2 14-6 28-18 42m16-32 7 2m-9 6 9 2m-12 6 8 3m-3-19-8 4m5 4-8 5"/>',
  bark: '<rect x="8" y="5" width="32" height="38" rx="5"/><path class="v" d="M14 7c-2 9 3 17-1 34m9-34c2 8-2 19 1 34m7-34c-2 10 3 18 0 34m6-32c1 9-1 21 1 30"/>',
};

/** A rubbing as flat SVG: the find's outline filled and hatched in crayon, sized 1 (smallest) to 4. */
export function rubbingSvg(r: Pick<Rubbing, 'find' | 'crayon' | 'size'>): string {
  return `<svg class="rub" viewBox="0 0 48 48" style="--ink:${shades[r.crayon]}"><g transform="translate(24 24) scale(${(4 + 1.5 * r.size) / 10}) translate(-24 -24)">${outlines[r.find]}</g></svg>`;
}

/** A tree for the sorting lesson's tree buttons: its trunk, its crown's colour, and the crown. */
const treeSvgs: Record<Tree, [string, string, string]> = {
  oak: ['7a4a2a', '4c9a4f', '<circle cx="16" cy="22" r="10"/><circle cx="32" cy="22" r="10"/><circle cx="24" cy="13" r="11"/>'],
  birch: ['f4f1e8" stroke="#333', '9fcf5c', '<ellipse cx="24" cy="15" rx="12" ry="13"/>'],
  pine: ['7a4a2a', '2f7a46', '<path d="M24 2 6 38h36z"/>'],
  dogwood: ['7a4a2a', '5aab5c', '<ellipse cx="24" cy="18" rx="17" ry="13"/><g fill="#fff"><circle cx="15" cy="15" r="3"/><circle cx="29" cy="12" r="3"/><circle cx="33" cy="22" r="3"/><circle cx="20" cy="24" r="3"/></g>'],
};
const treeSvg = (t: Tree) => {
  const [trunk, crown, shape] = treeSvgs[t];
  return `<svg viewBox="0 0 48 48"><rect x="21" y="24" width="6" height="22" fill="#${trunk}"/><g fill="#${crown}">${shape}</g></svg>`;
};
const seasonIcons = { spring: '🌱', summer: '☀️', autumn: '🍂', winter: '❄️' } as const;

export function openFieldJournal({ progress, lines, sound }: Services, resume: () => void) {
  const game = new FieldJournal(progress.child.journal);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'journal';
  dialog.ariaLabel = 'Field Journal';
  // Free play holds a find and a crayon together; a held stamp is stamped instead until a find or crayon is picked.
  let find: Find | undefined;
  let crayon: Crayon = 'green';
  let stamp: Stamp | undefined;
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('journal.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'journal.' + key;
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
  const wash = control(bar, 'Wash', '🎨');
  const turn = control(bar, 'Turn page', '📖');
  const clear = control(bar, 'Clear', '🧹');

  const stage = add('div', dialog, 'stage');
  const sheet = add('div', stage, 'sheet');
  const slots = Array.from({ length: SLOTS }, (_, i) => control(sheet, `spot ${i + 1}`, '', 'slot'));
  const reaction = add('span', stage, 'reaction');

  const rack = add('div', dialog, 'journal-rack');
  // The tray is rebuilt when the lesson changes: each lesson lays out its own finds.
  let tray: HTMLButtonElement[] = [];
  let trayFor = '';
  const treeButtons = new Map<Tree, HTMLButtonElement>();
  for (const t of trees) {
    const button = control(rack, t + ' tree', treeSvg(t), 'tree');
    treeButtons.set(t, button);
    button.onclick = () => chooseTree(t);
  }
  const crayonButtons = new Map<Crayon, HTMLButtonElement>();
  for (const c of crayons) {
    const button = control(rack, c, '🖍️', 'crayon');
    button.style.setProperty('--c', shades[c]);
    crayonButtons.set(c, button);
    rackItem(button, slots, () => chooseCrayon(c), i => onSlot(i, { crayon: c }));
  }
  const stampButtons = new Map<Stamp, HTMLButtonElement>();
  for (const s of stamps) {
    const button = control(rack, s, stampIcons[s], 'stamp');
    stampButtons.set(s, button);
    rackItem(button, slots, () => chooseStamp(s), i => onSlot(i, { stamp: s }));
  }

  /** The tray for this lesson, or every find in free play. */
  function layTray() {
    const key = game.lesson?.id ?? 'free';
    if (key === trayFor) return;
    trayFor = key;
    for (const b of tray) b.remove();
    const items: Rubbing[] = game.lesson ? [...game.lesson.tray] : finds.map(f => ({ find: f, crayon: 'brown', size: 3 }));
    tray = items.map((item, i) => {
      const name = game.lesson?.id === 'seasons' || game.lesson?.id === 'sizes' ? `leaf ${i + 1}` : item.find;
      const button = control(rack, name, rubbingSvg(item), 'find');
      rackItem(button, slots, () => chooseFind(i), at => onSlot(at, { find: i }));
      return button;
    });
    rack.prepend(...tray);
  }

  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '🍂📔';
    if (goal.kind === 'word') {
      if (goal.word === 'smooth') return '✋🫧';
      if (goal.word === 'rough') return '✋🪨';
      const shape = { lobed: 'oak', toothed: 'birch', needle: 'pine' } as const;
      return `<span class="silhouette">${rubbingSvg({ find: shape[goal.word], crayon: 'brown', size: 4 })}</span>❓`;
    }
    if (goal.kind === 'tree') return rubbingSvg({ find: goal.find, crayon: 'brown', size: 4 }) + '➡️🌳';
    if (goal.kind === 'season') return seasonIcons[goal.season] + '🍃❓';
    return [1, 2, 3].map(size => rubbingSvg({ find: 'oak', crayon: 'green', size })).join('') + '➡️';
  }
  function draw() {
    demo?.cancel();
    layTray();
    const goal = game.goal;
    const glowFind = goalFind(game.lesson, goal);
    dialog.dataset.lesson = game.lesson?.id ?? 'free';
    sheet.style.setProperty('--wash', washShades[game.sheet.wash]);
    sheet.dataset.page = game.free ? String(game.page + 1) : '';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    wash.hidden = turn.hidden = clear.hidden = !game.free;
    card.innerHTML = cardPicture(goal);
    slots.forEach((el, i) => {
      const r = game.sheet.slots[i];
      el.dataset.find = r?.find ?? '';
      el.innerHTML = r ? rubbingSvg(r) + (r.stamp ? `<span class="stamped">${stampIcons[r.stamp]}</span>` : '') : '';
      el.classList.toggle('hint', goal?.kind === 'size' && goal.slot === i);
    });
    tray.forEach((el, i) => {
      el.disabled = !game.free && game.used.has(i);
      el.classList.toggle('hint', glowFind === i);
      el.ariaPressed = String(game.free && !stamp && find === finds[i]);
    });
    for (const b of [...treeButtons.values(), ...crayonButtons.values(), ...stampButtons.values()]) b.classList.remove('hint');
    for (const b of treeButtons.values()) b.hidden = goal?.kind !== 'tree';
    for (const b of [...crayonButtons.values(), ...stampButtons.values()]) b.hidden = !game.free;
    for (const [c, b] of crayonButtons) b.ariaPressed = String(game.free && !stamp && crayon === c);
    for (const [s, b] of stampButtons) b.ariaPressed = String(stamp === s);
  }
  function prompt() {
    const goal = game.goal;
    if (!goal) return say('free');
    if (goal.kind === 'word') return say('word-' + goal.word);
    if (goal.kind === 'tree') return say('tree');
    if (goal.kind === 'season') return say('season-' + goal.season);
    say('size');
  }
  function persist() {
    progress.setJournal(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    sheet.animate([{ scale: '1' }, { scale: '1.03' }, { scale: '1' }], 420);
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step. */
  function after(outcome: Outcome) {
    if (!outcome) {
      draw();
      return prompt();
    }
    sound.play(Tones.rub);
    persist();
    draw();
    cheer('✨');
    if (outcome === 'ok') return say('rubbed', {}, prompt);
    cheer('📔');
    if (outcome === 'light' || outcome === 'all') return say(outcome);
    say('page', {}, prompt);
  }
  function chooseFind(i: number) {
    if (game.free) {
      find = finds[i];
      stamp = undefined;
      draw();
      return say('pick-find', { find: findNames[finds[i]] });
    }
    if (game.goal?.kind === 'tree') return prompt();
    after(game.pick(i));
  }
  function chooseTree(t: Tree) {
    after(game.tree(t));
  }
  function chooseCrayon(c: Crayon) {
    if (!game.free) return prompt();
    crayon = c;
    stamp = undefined;
    draw();
    say('pick-crayon', { crayon: c });
  }
  function chooseStamp(s: Stamp) {
    if (!game.free) return prompt();
    stamp = s;
    draw();
    say('pick-stamp', { stamp: s });
  }
  /** A tap on a page spot, or a find, crayon or stamp slid onto it. */
  function onSlot(i: number, use: { find?: number; crayon?: Crayon; stamp?: Stamp } = {}) {
    if (!game.free) {
      // Sliding a find onto the page picks it, like tapping it.
      if (use.find !== undefined) return chooseFind(use.find);
      return prompt();
    }
    if (use.stamp) stamp = use.stamp;
    if (use.find !== undefined) [find, stamp] = [finds[use.find], undefined];
    if (use.crayon) [crayon, stamp] = [use.crayon, undefined];
    let done: Outcome = false;
    if (stamp) done = game.stamp(i, stamp);
    else if (find) done = game.rub(i, find, crayon);
    if (!done) {
      draw();
      return say('first');
    }
    sound.play(Tones.rub);
    persist();
    draw();
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  slots.forEach((el, i) => { el.onclick = () => onSlot(i); });
  mode.onclick = () => {
    game.toggle();
    persist();
    draw();
    prompt();
  };
  wash.onclick = () => {
    game.wash(washes[(washes.indexOf(game.sheet.wash) + 1) % washes.length]);
    persist();
    draw();
    cheer('🎨');
    say('wash');
  };
  turn.onclick = () => {
    game.turn();
    persist();
    draw();
    cheer('📖');
    say('turn');
  };
  clear.onclick = () => {
    game.clear();
    stamp = undefined;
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
    if (goal.kind === 'tree') return wiggle(treeButtons.get(treeOf[goal.find]!)!);
    const i = game.lesson!.tray.findIndex((f, at) => !game.used.has(at) && answers(goal, f));
    if (i >= 0) wiggle(tray[i]);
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
