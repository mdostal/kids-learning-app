import { lineGroup } from '../content';
import {
  CENTER, GIFTS, Jeweler, MAX, cords, pieces,
  type Cord, type Goal, type Outcome, type Part, type Piece, type Strand,
} from '../core/lantern/jeweler';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './jeweler.css';

export const shades: Record<Cord, string> = {
  red: '#ff6b5e', orange: '#ff9f43', yellow: '#ffd23f', blue: '#5fb2ff', green: '#5ccf86', purple: '#b07cff',
};
const starPoints = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 9 : 20;
  const a = -Math.PI / 2 + i * Math.PI / 5;
  return `${(24 + r * Math.cos(a)).toFixed(1)},${(26 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
// Flat, original bead art: each material keeps its own color so the child names it by look.
const art: Record<Part, string> = {
  pearl: '<circle cx="24" cy="24" r="17" fill="#bfe9e3" stroke="#5aa69a" stroke-width="3"/><circle cx="18" cy="18" r="5" fill="#ffffff"/>',
  cube: '<rect x="8" y="8" width="32" height="32" rx="6" fill="#d9a46a" stroke="#8a5a35" stroke-width="3"/><line x1="8" y1="24" x2="40" y2="24" stroke="#8a5a35" stroke-width="2" stroke-dasharray="3 3"/>',
  star: `<polygon points="${starPoints}" fill="#ff9f43" stroke="#b5561d" stroke-width="3" stroke-linejoin="round"/>`,
  bell: '<path d="M24 7 C14 7 12 18 12 28 L8 36 L40 36 L36 28 C36 18 34 7 24 7 Z" fill="#ffd23f" stroke="#b58a12" stroke-width="3"/><circle cx="24" cy="40" r="5" fill="#b58a12"/>',
  shell: '<path d="M24 42 L6 20 A20 20 0 0 1 42 20 Z" fill="#ffb3c1" stroke="#c45c76" stroke-width="3" stroke-linejoin="round"/><path d="M24 42 L16 12 M24 42 L24 8 M24 42 L32 12" stroke="#c45c76" stroke-width="2.5"/>',
  heart: '<path d="M24 42 C8 30 4 20 10 13 C16 7 22 10 24 15 C26 10 32 7 38 13 C44 20 40 30 24 42 Z" fill="#ff6b5e" stroke="#b5302a" stroke-width="3"/>',
  clasp: '<circle cx="17" cy="24" r="11" fill="none" stroke="#c9a23a" stroke-width="6"/><path d="M28 24 H38 A6 6 0 1 1 32 30" fill="none" stroke="#c9a23a" stroke-width="6" stroke-linecap="round"/>',
};
export function partSvg(part: Part): string {
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${art[part]}</svg>`;
}
const friendName = (id: string) => id[0].toUpperCase() + id.slice(1);
// Glass, metal and shell ring when they meet; wood and clay click.
const clinks: readonly Part[] = ['pearl', 'bell', 'shell', 'clasp'];

export function openJeweler({ progress, lines, sound }: Services, resume: () => void) {
  const game = new Jeweler(progress.child.jeweler);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'jeweler';
  dialog.ariaLabel = 'Charm Jeweler';
  let then: { id: string; next: () => void } | undefined;
  let demo: Animation | undefined;
  const cues = lineGroup('jeweler.');
  const offSpeak = lines.onSpeak((line, speaking) => {
    if (speaking || then?.id !== line.id) return;
    const { next } = then;
    then = undefined;
    next();
  });

  function say(key: string, slots: Record<string, string> = {}, next?: () => void) {
    then = undefined;
    const id = 'jeweler.' + key;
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
  function clink(part: Part) {
    sound.play(clinks.includes(part) ? Tones.clink : Tones.bead);
  }

  const bar = add('header', dialog);
  const back = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat');
  const mode = control(bar, 'Free play');
  const help = control(bar, 'Help', '❓');
  const undo = control(bar, 'Undo', '↶');
  const wrap = control(bar, 'Wrap', '🎁');
  const clear = control(bar, 'Clear', '🧹');

  const stage = add('div', dialog, 'stage');
  const table = add('div', stage, 'table');
  const pattern = add('div', table, 'pattern');
  pattern.role = 'img';
  const cord = add('div', table, 'cord');
  cord.role = 'list';
  const wrist = add('div', table, 'wrist');
  wrist.role = 'img';
  const reaction = add('span', table, 'reaction');
  const shelf = add('div', stage, 'shelf');
  const boxes = Array.from({ length: GIFTS }, () => {
    const box = add('span', shelf, 'gift');
    box.role = 'img';
    return box;
  });

  const rack = add('div', dialog, 'jeweler-rack');
  const partButtons = new Map<Part, HTMLButtonElement>();
  for (const p of [...pieces, 'clasp'] as Part[]) {
    const button = control(rack, p, partSvg(p), 'part');
    partButtons.set(p, button);
    button.onclick = () => (p === 'clasp' ? onClasp() : onPiece(p));
  }
  const cordButtons = new Map<Cord, HTMLButtonElement>();
  for (const c of cords) {
    const button = control(rack, c + ' cord', '', 'swatch');
    button.style.setProperty('--c', shades[c]);
    cordButtons.set(c, button);
    button.onclick = () => onCord(c);
  }

  /** How many places the cord shows: the lesson's length, or one past the beads in free play. */
  function places(goal: Goal | undefined, s: Strand): number {
    const lesson = game.lesson;
    if (!lesson) return s.closed ? s.beads.length : Math.min(MAX, s.beads.length + 1);
    if (lesson.pattern) return lesson.pattern.length;
    if (lesson.id === 'mirror') return CENTER * 2 + 1;
    if (goal?.kind === 'count') return goal.n;
    return 0;
  }
  function cardPicture(goal: Goal | undefined): string {
    if (!goal) return '💎';
    if (goal.kind === 'name') return partSvg(goal.part);
    if (goal.kind === 'clasp') return partSvg('clasp');
    if (goal.kind === 'count') return `🖐️ ${goal.n}`;
    return game.lesson?.id === 'mirror' ? '🪞' : '📿';
  }
  function draw() {
    demo?.cancel();
    const s = game.strand;
    const goal = game.goal;
    const lesson = game.lesson;
    dialog.dataset.lesson = lesson?.id ?? 'free';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    undo.hidden = wrap.hidden = clear.hidden = !game.free;
    for (const button of cordButtons.values()) button.hidden = !game.free;
    card.innerHTML = cardPicture(goal);
    pattern.hidden = !lesson?.pattern;
    pattern.ariaLabel = lesson?.pattern ? 'pattern card: ' + lesson.pattern.join(', ') : '';
    pattern.innerHTML = (lesson?.pattern ?? []).map(partSvg).join('');
    cord.style.setProperty('--c', shades[s.cord]);
    cord.dataset.closed = String(s.closed);
    const n = places(goal, s);
    const next = s.beads.length;
    cord.replaceChildren();
    for (let i = 0; i < n; i++) {
      const piece = s.beads[i];
      const bead = add('span', cord, 'bead');
      bead.role = 'listitem';
      bead.ariaLabel = piece ?? 'empty';
      bead.innerHTML = piece ? partSvg(piece) : '';
      const hint = goal?.kind === 'string' && i === next;
      // On the mirror necklace the bead across the charm glows too: that is the one to copy.
      const partner = hint && lesson?.id === 'mirror' ? CENTER * 2 - next : -1;
      bead.classList.toggle('hint', hint);
      if (partner >= 0) cord.children[partner]?.classList.add('mirror');
    }
    if (s.closed) {
      const end = add('span', cord, 'bead closed');
      end.role = 'listitem';
      end.ariaLabel = 'clasp';
      end.innerHTML = partSvg('clasp');
    }
    wrist.hidden = goal?.kind !== 'count';
    if (goal?.kind === 'count') {
      wrist.ariaLabel = `wrist: ${next} of ${goal.n} beads`;
      wrist.textContent = '●'.repeat(next) + '○'.repeat(goal.n - next);
    }
    boxes.forEach((box, i) => {
      const gift = game.gifts[i];
      box.ariaLabel = gift ? `gift for ${friendName(gift.to)}` : `empty shelf ${i + 1}`;
      box.textContent = gift ? '🎁' : '';
      box.dataset.to = gift ? friendName(gift.to) : '';
    });
    for (const button of [...partButtons.values()]) button.classList.remove('hint');
    for (const [c, button] of cordButtons) button.ariaPressed = String(s.cord === c);
  }
  function prompt() {
    const goal = game.goal;
    const lesson = game.lesson;
    if (!goal || !lesson) return say('free');
    if (goal.kind === 'name') return say('name-' + goal.part);
    if (goal.kind === 'clasp') return say('clasp');
    if (goal.kind === 'count') return say(game.strand.beads.length === goal.n ? 'full' : 'wrist');
    if (game.at > 0) return say(lesson.id === 'mirror' ? 'mirror-next' : 'next');
    say(lesson.id);
  }
  function persist() {
    progress.setJeweler(game.save());
  }
  function cheer(text: string) {
    reaction.textContent = text;
    if (calm) return;
    cord.animate([{ rotate: '-3deg' }, { rotate: '3deg' }, { rotate: '0deg' }], 520);
    reaction.animate([{ translate: '0 24px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 650);
  }
  /** React to a lesson step: a miss only repeats the cue. */
  function after(outcome: Outcome) {
    draw();
    if (!outcome) return prompt();
    persist();
    if (outcome === 'ok') {
      cheer('✨');
      return prompt();
    }
    cheer('💎');
    sound.play(Tones.chime);
    if (outcome === 'light' || outcome === 'all') return say(outcome);
    say('done', {}, prompt);
  }
  function onPiece(p: Piece) {
    if (!game.free) {
      const goal = game.goal;
      const outcome = game.pick(p);
      if (outcome) clink(p);
      if (outcome === 'ok' && goal?.kind === 'count') {
        draw();
        persist();
        const n = game.strand.beads.length;
        return n === goal.n ? say('full') : say('count', { n: String(n) });
      }
      return after(outcome);
    }
    if (!game.pick(p)) return say(game.strand.closed ? 'closed' : 'cord-full', { friend: friendName(game.nextFriend) });
    clink(p);
    persist();
    draw();
    say('pick', { piece: p });
  }
  function onClasp() {
    if (!game.free) {
      const outcome = game.clasp();
      if (outcome) clink('clasp');
      return after(outcome);
    }
    if (!game.clasp()) return game.strand.closed ? say('closed', { friend: friendName(game.nextFriend) }) : prompt();
    clink('clasp');
    persist();
    draw();
    cheer('✨');
    say('closed', { friend: friendName(game.nextFriend) });
  }
  function onCord(c: Cord) {
    if (!game.cord(c)) return;
    persist();
    draw();
    say('cord', { color: c });
  }
  function wiggle(target: HTMLElement) {
    target.classList.add('hint');
    if (!calm) demo = target.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], { duration: 700, iterations: 3 });
  }

  mode.onclick = () => {
    game.toggle();
    persist();
    draw();
    prompt();
  };
  undo.onclick = () => {
    if (!game.undo()) return;
    persist();
    draw();
    say('undo');
  };
  wrap.onclick = () => {
    const to = friendName(game.nextFriend);
    if (!game.wrap()) return say('not-closed');
    persist();
    draw();
    cheer('🎀');
    sound.play(Tones.chime);
    say('wrap', { friend: to });
  };
  clear.onclick = () => {
    game.clear();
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
    if (goal.kind === 'name') wiggle(partButtons.get(goal.part)!);
    else if (goal.kind === 'string') wiggle(partButtons.get(goal.piece)!);
    else if (goal.kind === 'clasp' || game.strand.beads.length === goal.n) wiggle(partButtons.get('clasp')!);
    else wiggle(partButtons.get('pearl')!);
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
