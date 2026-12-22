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
  return `${(24 + Math.sin(a) * 13 * r).toFixed(1)},${(23 - Math.cos(a) * 18 * r).toFixed(1)}`;
}).join(' ');

/** Each find's outline in a 48 × 48 box: the shape a crayon rubbing picks up. */
const outlines: Record<Find, string> = {
  oak: '<path d="M24 4C30 6 26 11 32 12C38 12 34 18 38 21C43 24 36 28 36 31C38 36 31 36 28 38L26 44H22L20 38C17 36 10 36 12 31C12 28 5 24 10 21C14 18 10 12 16 12C22 11 18 6 24 4Z"/><path class="vein" d="M24 8V42M24 18L31 15M24 18L17 15M24 27L33 24M24 27L15 24"/>',
  birch: `<polygon points="${toothed}"/><path class="vein" d="M24 5V45M24 16L31 12M24 16L17 12M24 25L33 20M24 25L15 20M24 33L31 29M24 33L17 29"/>`,
  pine: '<path class="vein" d="M24 44V20"/><path class="needle" d="M24 22L10 6M24 22L16 4M24 22L24 3M24 22L32 4M24 22L38 6M24 30L8 18M24 30L40 18"/>',
  dogwood: '<path d="M24 4C37 12 39 30 24 42C9 30 11 12 24 4Z"/><path class="vein" d="M24 8V46M24 18C28 16 31 17 33 19M24 18C20 16 17 17 15 19M24 28C28 26 32 27 34 30M24 28C20 26 16 27 14 30"/>',
  pinecone: '<ellipse cx="24" cy="25" rx="12" ry="18"/><path class="vein" d="M13 17L24 23L35 17M12 25L24 31L36 25M13 33L24 39L35 33M17 10L24 15L31 10"/><path class="vein" d="M24 7V3"/>',
  feather: '<path d="M30 4C40 14 36 30 22 40C16 36 14 22 30 4Z"/><path class="vein" d="M30 4C28 18 24 32 12 46M28 14L35 16M26 22L35 24M23 30L31 33M28 14L20 18M25 22L17 27"/>',
  bark: '<rect x="8" y="5" width="32" height="38" rx="5"/><path class="vein" d="M14 7C12 16 17 24 13 41M22 7C24 15 20 26 23 41M30 7C28 17 33 25 30 41M36 9C37 18 35 30 37 39"/>',
};

/** A rubbing as flat SVG: the find's outline filled and hatched in crayon, sized 1 (smallest) to 4. */
export function rubbingSvg(r: Pick<Rubbing, 'find' | 'crayon' | 'size'>): string {
  const scale = (0.4 + 0.15 * r.size).toFixed(2);
  const c = shades[r.crayon];
  return `<svg class="rub" viewBox="0 0 48 48" aria-hidden="true" style="--ink:${c}"><g transform="translate(24 24) scale(${scale}) translate(-24 -24)">${outlines[r.find]}</g></svg>`;
}

/** A tree as flat SVG, for the sorting lesson's tree buttons. */
const treeSvgs: Record<Tree, string> = {
  oak: '<rect x="21" y="28" width="6" height="18" fill="#7a4a2a"/><circle cx="16" cy="22" r="10" fill="#4c9a4f"/><circle cx="32" cy="22" r="10" fill="#4c9a4f"/><circle cx="24" cy="13" r="11" fill="#5aab5c"/>',
  birch: '<rect x="21" y="18" width="6" height="28" fill="#f4f1e8" stroke="#555" stroke-width="1"/><path d="M21 26h3M24 33h3M21 39h2" stroke="#333" stroke-width="2"/><ellipse cx="24" cy="15" rx="12" ry="13" fill="#9fcf5c"/>',
  pine: '<rect x="21" y="36" width="6" height="10" fill="#7a4a2a"/><polygon points="24,2 10,22 38,22" fill="#2f7a46"/><polygon points="24,12 6,38 42,38" fill="#2f7a46"/>',
  dogwood: '<rect x="21" y="28" width="6" height="18" fill="#7a4a2a"/><ellipse cx="24" cy="18" rx="17" ry="13" fill="#5aab5c"/><circle cx="15" cy="15" r="3" fill="#fff"/><circle cx="29" cy="12" r="3" fill="#fff"/><circle cx="33" cy="22" r="3" fill="#fff"/><circle cx="20" cy="24" r="3" fill="#fff"/>',
};
const treeSvg = (t: Tree) => `<svg viewBox="0 0 48 48" aria-hidden="true">${treeSvgs[t]}</svg>`;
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
