import { lineGroup } from '../content';
import { findCastMember } from '../core/lantern/cast';
import {
  ARRANGE, colours, friends, kinds, piece, plantParts, rows, sizes, warmthOf, wornBy, FlowerBar, RING, VASE,
  type Colour, type Friend, type Kind, type Made, type Piece, type PlantPart, type Result, type Size, type Warmth,
} from '../core/lantern/bouquet';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './bouquet.css';

export const colourHex: Record<Colour, string> = { red: '#e04a3f', orange: '#f28c28', yellow: '#f5c933', blue: '#4a7fe0', purple: '#8e5bd0' };
const basketIcons: Record<Warmth, string> = { warm: '☀️🧺', cool: '❄️🧺' };
/** A picture for each spoken cue, on the card that repeats it. */
const cueIcons: Record<string, string> = {
  stem: '🌱', leaf: '🍃', petal: '🌸', bud: '🌷', berry: '🫐', sort: '☀️❄️', 'sort-red': '☀️❄️', 'sort-orange': '☀️❄️',
  'sort-yellow': '☀️❄️', 'sort-blue': '☀️❄️', 'sort-purple': '☀️❄️', give: '💐', 'give-crown': '👑', 'ring-0': '🌼🍃', 'ring-1': '🌼🍃🌹',
  next: '❓', tall: '📏', middle: '📏', short: '📏', free: '👑', vase: '💐',
};
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 6000;
/** "Thank you" is said before the next cue. */
const THANKS_MS = 2500;

/** A crown piece or a bloom, drawn in CSS: a daisy, rose or tulip in its colour, a leaf or a berry sprig. */
export function pieceEl(p: Piece): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'piece ' + p.kind;
  if (p.colour) el.style.setProperty('--c', colourHex[p.colour]);
  return el;
}

/** Draw a crown or a vase into an element (the friend's worn gift, or the work on the bench). */
export function paintMade(el: HTMLElement, made: Made) {
  el.classList.toggle('crown', made.kind === 'crown');
  el.classList.toggle('vase', made.kind === 'bouquet');
  if (made.kind === 'crown') {
    el.replaceChildren(...made.ring.map((p, i) => {
      const s = pieceEl(p);
      s.style.setProperty('--i', String(i));
      return s;
    }));
    return;
  }
  const r = rows(made);
  el.replaceChildren(...sizes.map((size) => {
    const row = document.createElement('span');
    row.className = 'row ' + size;
    row.append(...r[size].map((s) => stemEl(s, size)));
    return row;
  }));
}

function stemEl(p: Piece, size: Size): HTMLSpanElement {
  const stem = document.createElement('span');
  stem.className = 'stem ' + size;
  stem.append(pieceEl(p));
  return stem;
}

export function openBouquet({ progress, lines, sound }: Services, resume: () => void) {
  const bar = new FlowerBar(progress.bouquet);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'bouquet';
  dialog.ariaLabel = 'Bouquet Bar';
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  /** The friend just given a gift glows once. */
  let justGiven = false;
  /** Choosing is the lesson, so its answer only glows after a miss (or on Help). */
  let missed = false;
  const cues = lineGroup('bouquet.');
  function say(key: string) {
    const id = 'bouquet.' + key;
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
  const header = add('header', dialog);
  const back = control(header, 'Back', '↩️');
  const card = control(header, 'Repeat', '');
  const mode = control(header, 'Free play', '');
  const help = control(header, 'Help', '❓');
  const stage = add('div', dialog, 'stage');

  // Guided Light's plant: each part is a button where it grows.
  const plant = add('div', stage, 'plant');
  plant.role = 'group';
  plant.ariaLabel = 'Plant';
  const partButtons = new Map<PlantPart, HTMLButtonElement>();
  for (const part of plantParts) {
    const b = control(plant, part + ' on the plant', '');
    b.classList.add('part', part);
    add('span', b, 'shape');
    b.onclick = () => act(bar.touch(part));
    partButtons.set(part, b);
  }
  // The bloom waiting for its basket.
  const sorter = add('div', stage, 'sorter');
  sorter.ariaLabel = 'Flower to sort';

  const work = add('div', stage, 'work');
  work.role = 'group';
  const crown = add('div', work, 'crown');
  const slots = Array.from({ length: RING }, (_, i) => {
    const slot = control(crown, 'Place ' + (i + 1), '');
    slot.style.setProperty('--i', String(i));
    slot.onclick = () => (bar.free ? act(bar.takeOut(i)) : prompt());
    return slot;
  });
  const vase = add('div', work, 'vase');

  const circle = add('div', stage, 'friends');
  circle.role = 'group';
  circle.ariaLabel = 'Friends';
  const friendButtons = new Map<Friend, { button: HTMLButtonElement; worn: HTMLElement }>();
  for (const f of friends) {
    const button = control(circle, findCastMember(f)?.name ?? f, '');
    button.classList.add('friend');
    const plush = add('span', button, 'plush');
    plush.style.backgroundImage = 'url(assets/lantern/plush/' + f + '.webp)';
    const worn = add('span', button, 'worn');
    button.onclick = () => give(f);
    friendButtons.set(f, { button, worn });
  }

  const rack = add('div', dialog, 'bouquet-rack');
  const baskets = new Map<Warmth, HTMLButtonElement>();
  for (const w of ['warm', 'cool'] as const) {
    const b = control(rack, w + ' basket', basketIcons[w]);
    b.onclick = () => act(bar.sort(w));
    baskets.set(w, b);
  }
  const swatches = new Map<Colour, HTMLButtonElement>();
  for (const c of colours) {
    const b = control(rack, c, '');
    b.classList.add('swatch');
    b.style.background = colourHex[c];
    b.onclick = () => act(bar.pick(c));
    swatches.set(c, b);
  }
  const kindButtons = new Map<Kind, HTMLButtonElement>();
  for (const k of kinds) {
    const b = control(rack, k, '');
    b.onclick = () => act(bar.add(k));
    kindButtons.set(k, b);
  }
  const sizeButtons = new Map<Size, HTMLButtonElement>();
  for (const s of sizes) {
    const b = control(rack, s, '');
    b.classList.add('size');
    b.onclick = () => act(bar.free ? bar.measure(s) : bar.place(s));
    sizeButtons.set(s, b);
  }
  const swap = control(rack, 'Switch', '');
  const clear = control(rack, 'Empty', '🧽');

  /** The buttons that do the next right thing in a lesson. */
  function hints(): HTMLElement[] {
    if (bar.free || cheering) return [];
    switch (bar.phase) {
      case 'part': return [partButtons.get(bar.wantPart!)!];
      case 'sort': return [baskets.get(warmthOf[bar.toSort!.colour!])!];
      case 'ring': return [kindButtons.get(bar.wantKind!)!];
      case 'arrange': return [sizeButtons.get(bar.wantSize!)!];
      case 'give': return [...friendButtons.values()].map((f) => f.button);
      default: return [];
    }
  }

  function draw() {
    const free = bar.free;
    const phase = bar.phase;
    const made = bar.made;
    mode.ariaLabel = free ? 'Guided play' : 'Free play';
    mode.textContent = free ? '📋' : '🌈';
    card.textContent = cueIcons[bar.cue] ?? '';
    plant.hidden = phase !== 'part';
    const bloom = bar.toSort;
    sorter.hidden = !bloom;
    sorter.replaceChildren(...(bloom ? [pieceEl(bloom)] : []));
    for (const b of baskets.values()) b.hidden = phase !== 'sort';
    for (const [c, b] of swatches) {
      b.hidden = !free;
      b.ariaPressed = String(bar.colour === c);
    }
    for (const [k, b] of kindButtons) {
      b.hidden = !(free || phase === 'ring');
      b.replaceChildren(pieceEl(piece(k, free ? bar.colour : undefined)));
    }
    // Free play: the size for the next stem. Deeper: the stems still on the bench, each its own height.
    const bench = bar.bench;
    for (const [s, b] of sizeButtons) {
      b.hidden = free ? made.kind !== 'bouquet' : !bench.some((st) => st.size === s);
      b.ariaLabel = free ? s : s + ' stem';
      b.ariaPressed = free ? String(bar.size === s) : null;
      // The bench never lines the stems up tallest first: finding the tallest is the lesson.
      b.style.order = free ? '' : String(ARRANGE.findIndex((x) => x.size === s));
      const st = bench.find((x) => x.size === s);
      b.replaceChildren(stemEl(st ?? { kind: 'leaf' }, s));
    }
    swap.hidden = clear.hidden = !free;
    swap.ariaLabel = made.kind === 'crown' ? 'Vase' : 'Crown';
    swap.textContent = made.kind === 'crown' ? '💐' : '👑';
    // The work: the crown's places (empty ones dotted), or the vase standing in rows.
    crown.hidden = made.kind !== 'crown';
    vase.hidden = made.kind !== 'bouquet';
    work.ariaLabel = made.kind === 'crown' ? 'Crown' : 'Vase';
    if (made.kind === 'crown') {
      slots.forEach((slot, i) => {
        const p = made.ring[i];
        slot.replaceChildren(...(p ? [pieceEl(p)] : []));
        slot.ariaLabel = 'Place ' + (i + 1) + (p ? ' ' + p.kind : '');
      });
    } else {
      // Every stem is a button so free play can take one out; the rows keep tall at the back.
      const r = rows(made);
      vase.replaceChildren(...sizes.map((size) => {
        const row = document.createElement('div');
        row.className = 'row ' + size;
        for (const st of r[size]) {
          const at = made.stems.indexOf(st);
          const b = control(row, 'Stem ' + (at + 1) + ' ' + st.kind, '');
          b.append(stemEl(st, size));
          b.onclick = () => (bar.free ? act(bar.takeOut(at)) : prompt());
        }
        return row;
      }));
    }
    const worn = wornBy(bar.gifts);
    for (const [f, { button, worn: el }] of friendButtons) {
      const gift = worn[f];
      if (gift) paintMade(el, gift);
      else el.replaceChildren();
      el.hidden = !gift;
      button.ariaLabel = (findCastMember(f)?.name ?? f) + (gift ? ', ' + (gift.kind === 'crown' ? 'wearing a crown' : 'holding flowers') : '');
      button.classList.toggle('glow', justGiven && !calm && bar.given?.friend === f);
    }
    justGiven = false;
    const choosing = phase === 'part' || phase === 'sort' || phase === 'ring' || phase === 'arrange';
    const glow = new Set(choosing && !missed ? [] : hints());
    for (const b of [...partButtons.values(), ...baskets.values(), ...kindButtons.values(), ...sizeButtons.values(), ...[...friendButtons.values()].map((f) => f.button)]) {
      b.classList.toggle('hint', glow.has(b));
    }
  }

  function prompt() { say(bar.cue); }
  function later(ms: number, then: () => void) { timers.push(window.setTimeout(then, ms)); }
  function quiet() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  function save() { progress.setBouquet(bar.save()); }

  function act(result: Result) {
    if (cheering) return;
    quiet();
    missed = result === 'wrong';
    draw();
    if (result === 'wrong') {
      const made = bar.made;
      const full = made.kind === 'crown' ? made.ring.length >= RING : made.stems.length >= VASE;
      return !bar.free || !full ? prompt() : say('full');
    }
    sound.play(Tones.tap);
    if (!bar.free) prompt();
  }

  function give(friend: Friend) {
    if (cheering) return;
    quiet();
    const kind = bar.made.kind;
    const result = bar.give(friend);
    if (result === 'wrong') {
      missed = true;
      draw();
      return bar.free ? say('empty') : prompt();
    }
    missed = false;
    sound.play(Tones.sparkle);
    justGiven = true;
    save();
    if (bar.finished) {
      say(bar.level === 0 ? 'light' : 'deeper');
      const wrap = () => {
        cheering = undefined;
        bar.next();
        save();
        draw();
        prompt();
      };
      cheering = wrap;
      later(CHEER_MS, wrap);
    } else if (bar.free) say(kind === 'crown' ? 'wear' : 'hold');
    else {
      say('thanks');
      later(THANKS_MS, prompt);
    }
    draw();
  }

  swap.onclick = () => {
    if (cheering || !bar.switchMade()) return;
    sound.play(Tones.tap);
    draw();
    prompt();
  };
  clear.onclick = () => {
    if (cheering || !bar.empty()) return;
    sound.play(Tones.pop);
    say('fresh');
    draw();
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = bar.free;
    cheering?.();
    quiet();
    if (bar.free === wasFree) bar.switchMode();
    missed = false;
    draw();
    prompt();
  };
  card.onclick = prompt;
  help.onclick = () => {
    say(bar.free ? bar.cue : 'help');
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
