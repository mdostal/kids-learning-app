import { lineGroup } from '../content';
import {
  Dollhouse, FREE_AFTER, FRIENDS, PAPERS, PIECE_IDS, PIECES, ROOM_ICON, ROOMS, SLOTS, guestDoes, layerOf, roomOf, missing, spotsFor,
  type Friend, type Goal, type Paper, type PieceId, type Result, type RoomId, type Spot,
} from '../core/lantern/dollhouse';
import type { Services } from '../services';
import { pagePoint, pageRect } from './stayWide';
import './dollhouse.css';

/** Pictures for the clue card's relation words: under, next to, above, between. */
const REL_ICON = { under: '⬇️', 'next-to': '↔️', above: '⬆️', between: '↔️' } as const;
const DOES_ICON = { nap: '💤', read: '📖', snack: '🍪', play: '🎈' } as const;
/** How far (CSS px) outside a room a drag may end and still land in it. */
const SNAP = 60;

type Held = { piece: PieceId } | { friend: Friend } | { paper: Paper };

/** A piece's picture: an emoji, or a small drawn shape for the ones without one (pillow, table, curtains, rug). */
function pieceEl(piece: PieceId): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'piece piece-' + piece;
  el.textContent = PIECES[piece].icon;
  return el;
}

function plushEl(friend: Friend): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'plush';
  el.style.backgroundImage = 'url(assets/lantern/plush/' + friend + '.webp)';
  return el;
}

/** Open the Dollhouse Decorator over the paused room. Returns a function that closes it. */
export function openDollhouse({ lines, progress, sound }: Services, resume: () => void): () => void {
  const game = new Dollhouse(progress.dollhouse);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const said = new Set(lineGroup('dollhouse.'));
  const say = (id: string) => { if (said.has('dollhouse.' + id)) lines.say('dollhouse.' + id); };

  const dialog = document.createElement('dialog');
  dialog.className = 'dollhouse';
  dialog.setAttribute('aria-label', 'Dollhouse');
  // Phaser also hears touches outside its canvas (window listeners), so a tap here would land on the
  // game's buttons under the dialog too (the mute button sits under Help). Keep them in the dialog.
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup']) {
    dialog.addEventListener(type, (e) => e.stopPropagation());
  }
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, parent: HTMLElement = dialog) {
    const el = document.createElement(tag);
    el.className = css;
    parent.append(el);
    return el;
  }
  function control(parent: HTMLElement, label: string, picture: string, css = '') {
    const b = add('button', css, parent);
    b.type = 'button';
    b.ariaLabel = label;
    b.textContent = picture;
    return b;
  }

  const bar = add('header', '');
  const close = control(bar, 'Back', '↩️');
  const card = control(bar, 'Repeat', '', 'card');
  const mode = control(bar, 'Free play', '🌈', 'mode');
  const sky = control(bar, 'Night', '🌙', 'sky');
  const help = control(bar, 'Help', '❓', 'help');

  const house = add('div', 'house');
  const roomEls = new Map<RoomId, HTMLElement>();
  const cells = new Map<string, HTMLButtonElement>();
  const key = (room: RoomId, row: 'wall' | 'floor', slot: number) => room + ':' + row + ':' + slot;
  for (const room of ROOMS) {
    const el = add('section', 'room', house);
    el.dataset.room = room;
    const sign = control(el, room + ' room', ROOM_ICON[room], 'sign');
    sign.onclick = () => drop(room, -1, sign);
    roomEls.set(room, el);
    for (const row of ['wall', 'floor'] as const) {
      const r = add('div', 'row ' + row, el);
      for (let slot = 0; slot < SLOTS; slot++) {
        const c = control(r, room + ' ' + row + ' ' + (slot + 1), '', 'cell');
        c.dataset.room = room;
        c.dataset.row = row;
        c.dataset.slot = String(slot);
        c.onclick = () => drop(room, slot, c);
        cells.set(key(room, row, slot), c);
      }
    }
  }

  const rack = add('div', 'rack');
  const rackButtons: { b: HTMLButtonElement; held: Held }[] = [];
  function rackItem(held: Held, label: string, content: HTMLElement) {
    const b = control(rack, label, '');
    b.append(content);
    if ('piece' in held) b.dataset.piece = held.piece;
    if ('friend' in held) b.dataset.friend = held.friend;
    if ('paper' in held) b.dataset.paper = held.paper;
    rackButtons.push({ b, held });
    gesture(b, held);
    return b;
  }
  for (const piece of PIECE_IDS) rackItem({ piece }, piece, pieceEl(piece));
  const extras: HTMLButtonElement[] = [];
  for (const friend of FRIENDS) extras.push(rackItem({ friend }, friend, plushEl(friend)));
  for (const paper of PAPERS) {
    const sw = document.createElement('span');
    sw.className = 'swatch paper-' + paper;
    extras.push(rackItem({ paper }, paper + ' wallpaper', sw));
  }

  let held: Held | undefined;
  let night = false;
  let timer = 0;
  let demo: Animation | undefined;

  function prompt() {
    const g = game.goal;
    say(g ? 'goal.' + g.id : 'free');
    if (g?.kind === 'sort') say('sort.' + g.piece);
  }

  function select(next: Held | undefined) {
    held = next;
    for (const { b, held: h } of rackButtons) b.classList.toggle('held', !!next && JSON.stringify(h) === JSON.stringify(next));
    if (next && 'piece' in next) say('piece.' + next.piece);
  }

  function glow(spots: Spot[] | RoomId | undefined) {
    for (const c of cells.values()) c.classList.remove('glow');
    for (const r of roomEls.values()) r.classList.remove('glow');
    if (!spots) return;
    if (typeof spots === 'string') { roomEls.get(spots)!.classList.add('glow'); return; }
    for (const s of spots) cells.get(key(s.room, s.layer === 'wall' ? 'wall' : 'floor', s.slot))?.classList.add('glow');
  }

  function drawCard() {
    card.replaceChildren();
    const g = game.goal;
    const tile = (content: HTMLElement | string, css = '') => {
      const t = add('span', 'tile ' + css, card);
      if (typeof content === 'string') t.textContent = content; else t.append(content);
      return t;
    };
    if (!g) { tile('🌈'); tile('🏠'); tile('🧸'); return; }
    if (g.kind === 'sort') { tile(pieceEl(g.piece)); tile('➡️'); for (const r of ROOMS) tile(ROOM_ICON[r], 'small'); return; }
    if (g.kind === 'spot') {
      tile(pieceEl(g.piece));
      tile(REL_ICON[g.rel], 'rel-' + g.rel);
      tile(pieceEl(g.to));
      if (g.and) tile(pieceEl(g.and));
      return;
    }
    tile(plushEl(g.friend), 'friend');
    const m = missing(game.house[g.room], g);
    for (const [p, n] of Object.entries(g.needs) as [PieceId, number][]) {
      const left = m.pieces.find(([q]) => q === p)?.[1] ?? 0;
      for (let i = 0; i < n; i++) {
        const t = tile(pieceEl(p));
        if (i < n - left) t.classList.add('got');
      }
    }
    if (g.paper) {
      const sw = document.createElement('span');
      sw.className = 'swatch paper-' + g.paper;
      tile(sw).classList.toggle('got', !m.paper);
    }
  }

  function drawHouse(h = game.house) {
    const g = h === game.house ? game.goal : undefined;
    const locked = g?.kind === 'spot' ? g : undefined;
    for (const room of ROOMS) {
      const r = h[room];
      const el = roomEls.get(room)!;
      for (const p of PAPERS) el.classList.toggle('paper-' + p, r.paper === p);
      for (let slot = 0; slot < SLOTS; slot++) {
        const wall = cells.get(key(room, 'wall', slot))!;
        wall.replaceChildren();
        if (r.wall[slot]) wall.append(pieceEl(r.wall[slot]!));
        const floor = cells.get(key(room, 'floor', slot))!;
        floor.replaceChildren();
        if (r.rug[slot]) floor.append(pieceEl('rug'));
        const piece = r.floor[slot];
        if (piece) floor.append(pieceEl(piece));
        floor.classList.toggle('lit', night && (piece === 'lamp' || piece === 'nightlight'));
        floor.classList.toggle('locked', !!locked && locked.room === room && locked.setup[slot] !== undefined);
        const guest = r.guest[slot];
        if (guest) {
          floor.append(plushEl(guest));
          const does = add('span', 'does', floor);
          does.textContent = DOES_ICON[night && guestDoes(r, slot) === 'play' ? 'nap' : guestDoes(r, slot)];
        }
        floor.dataset.filled = [r.rug[slot] && 'rug', piece, guest].filter(Boolean).join(' ');
        wall.dataset.filled = r.wall[slot] ?? '';
      }
    }
  }

  function draw() {
    window.clearTimeout(timer);
    demo?.cancel();
    dialog.classList.toggle('free', game.free);
    dialog.classList.toggle('night', game.free && night);
    mode.textContent = game.free ? '📋' : '🌈';
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    sky.textContent = night ? '☀️' : '🌙';
    sky.ariaLabel = night ? 'Day' : 'Night';
    for (const b of extras) b.hidden = !game.free && !(game.goal?.kind === 'clue' && b.dataset.paper);
    for (const { b, held: h } of rackButtons) b.classList.toggle('hint', 'piece' in h && h.piece === game.asked);
    glow(undefined);
    drawCard();
    drawHouse();
  }

  function cheer(target: HTMLElement) {
    if (calm) return;
    target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 420);
    sound.play([{ freq: 660, ms: 90 }, { freq: 880, ms: 140 }]);
  }

  function bounce(from: HTMLElement | undefined) {
    if (calm || !from) return;
    from.animate([{ translate: '0 0' }, { translate: '-10px 0' }, { translate: '10px 0' }, { translate: '0 0' }], 360);
  }

  function after(r: Result, before: Goal | undefined, at: HTMLElement, from: HTMLElement | undefined) {
    const g = game.goal;
    if (r === 'done') {
      select(undefined);
      cheer(at);
      say(before?.kind === 'clue' ? 'thanks.' + before.friend : ['yay.1', 'yay.2', 'yay.3'][game.solved % 3]);
      for (const { b } of rackButtons) b.classList.remove('hint');
      glow(undefined);
      drawCard();
      drawHouse(game.finished);
      // Show the finished room a moment, then the next goal (or free play, once it opens).
      timer = window.setTimeout(() => {
        draw();
        if (game.free && game.solved === FREE_AFTER) say('free.open');
        else prompt();
      }, 1500);
      return;
    }
    if (r === 'not-asked') { bounce(from); select(undefined); for (const { b, held: h } of rackButtons) b.classList.toggle('hint', 'piece' in h && h.piece === game.asked); return; }
    if (r === 'wrong-room' && g?.kind === 'sort') { bounce(from); glow(roomOf(g.piece)!); say('room.' + roomOf(g.piece)!); return; }
    if (r === 'wrong-spot' && g?.kind === 'spot') { bounce(from); glow(spotsFor(g)); say('glow'); return; }
    if (r === 'no-fit') { bounce(from); return; }
    cheer(at);
    drawCard();
    drawHouse();
    if (game.free) progress.setDollhouse(game.own);
  }

  /** Put what is held into a room (slot -1: the room's sign, for wallpaper and sorting). */
  function drop(room: RoomId, slot: number, at: HTMLElement, what = held, from?: HTMLElement) {
    if (!what) {
      // Nothing held: a sign says its room; in free play a filled cell gives its top thing back.
      if (slot < 0) { say('room.' + room); return; }
      const row = at.dataset.row as 'wall' | 'floor';
      const r = game.house[room];
      const top: Spot['layer'] | undefined = row === 'wall' ? (r.wall[slot] ? 'wall' : undefined)
        : r.guest[slot] ? 'guest' : r.floor[slot] ? 'floor' : r.rug[slot] ? 'rug' : undefined;
      if (!top) return;
      if (game.free || game.goal?.kind === 'clue') {
        game.remove({ room, layer: top, slot });
        drawHouse();
        drawCard();
        if (game.free) progress.setDollhouse(game.own);
      }
      return;
    }
    const before = game.goal;
    from ??= rackButtons.find(({ held: h }) => JSON.stringify(h) === JSON.stringify(what))?.b;
    if ('paper' in what) {
      say('paper');
      after(game.paper(room, what.paper), before, roomEls.get(room)!, from);
      return;
    }
    if ('friend' in what) {
      if (!game.free) return;
      const s = slot < 0 ? 1 : slot;
      game.seat(what.friend, room, s);
      drawHouse();
      progress.setDollhouse(game.own);
      cheer(at);
      say('guest.' + guestDoes(game.house[room], s));
      return;
    }
    // Sorting only asks for a room, so the sign or any slot of it will do.
    const s = slot < 0 ? Math.max(0, game.house[room][layerOf(what.piece) === 'wall' ? 'wall' : 'floor'].indexOf(null)) : slot;
    after(game.drop(what.piece, room, s), before, at, from);
  }

  /** The room and slot nearest a point, within the forgiving snap distance; the slot by column. */
  function landing(x: number, y: number): { room: RoomId; slot: number; at: HTMLElement } | undefined {
    for (const [room, el] of roomEls) {
      const r = pageRect(el);
      if (x < r.left - SNAP || x > r.right + SNAP || y < r.top - SNAP || y > r.bottom + SNAP) continue;
      const slot = Math.max(0, Math.min(SLOTS - 1, Math.floor(((x - r.left) / r.width) * SLOTS)));
      const row = y < r.top + r.height * 0.55 ? 'wall' : 'floor';
      return { room, slot, at: cells.get(key(room, row, slot))! };
    }
    return undefined;
  }

  /** A short wobble is a tap (pick it up); a drag drops it on the nearest slot. */
  function gesture(button: HTMLButtonElement, what: Held) {
    let start: { pointerId: number; x: number; y: number } | undefined;
    button.onpointerdown = (e) => {
      if (!e.isPrimary) return;
      start = { pointerId: e.pointerId, ...pagePoint(e) };
      button.setPointerCapture(e.pointerId);
    };
    button.onpointermove = (e) => {
      if (start?.pointerId !== e.pointerId) return;
      const { x, y } = pagePoint(e);
      button.style.translate = (x - start.x) + 'px ' + (y - start.y) + 'px';
      button.style.zIndex = '3';
    };
    button.onlostpointercapture = () => {
      button.style.translate = button.style.zIndex = '';
      start = undefined;
    };
    button.onpointerup = (e) => {
      if (start?.pointerId !== e.pointerId) return;
      const { x, y } = pagePoint(e);
      if (Math.hypot(x - start.x, y - start.y) < 36) { select(what); return; }
      const land = landing(x, y);
      if (land) drop(land.room, land.slot, land.at, what, button);
    };
    button.onclick = (e) => { if (e.detail === 0) select(what); };
  }

  mode.onclick = () => {
    game.free = !game.free;
    select(undefined);
    draw();
    say(game.free ? 'free' : 'guided');
    if (!game.free) timer = window.setTimeout(prompt, 1200);
  };
  sky.onclick = () => {
    night = !night;
    draw();
    say(night ? 'night' : 'day');
  };
  card.onclick = prompt;
  help.onclick = () => {
    draw();
    say('help');
    // Show the move: the asked piece (or a bed in free play) glides to a slot that takes it.
    const g = game.goal;
    const piece: PieceId = game.asked ?? (g?.kind === 'clue' ? (missing(game.house[g.room], g).pieces[0]?.[0] ?? 'rug') : 'bed');
    const b = rackButtons.find(({ held: h }) => 'piece' in h && h.piece === piece)?.b;
    if (!b) return;
    b.classList.add('hint');
    const spot: Spot | undefined = g?.kind === 'spot' ? spotsFor(g)[0]
      : { room: g?.kind === 'sort' ? roomOf(g.piece)! : g?.kind === 'clue' ? g.room : 'sleep', layer: layerOf(piece), slot: 1 };
    if (g?.kind === 'spot') glow(spotsFor(g));
    else if (spot) glow(spot.room);
    if (calm || !spot) return;
    const target = cells.get(key(spot.room, spot.layer === 'wall' ? 'wall' : 'floor', spot.slot))!;
    const a = pageRect(b), z = pageRect(target);
    demo = b.animate(
      [{ translate: '0 0' }, { translate: (z.x + z.width / 2 - a.x - a.width / 2) + 'px ' + (z.y + z.height / 2 - a.y - a.height / 2) + 'px' }],
      { duration: 1300, iterations: 2 },
    );
  };
  close.onclick = () => dialog.close();
  dialog.onclose = () => {
    window.clearTimeout(timer);
    demo?.cancel();
    lines.stop();
    dialog.remove();
    resume();
  };

  document.body.append(dialog);
  dialog.showModal();
  draw();
  say('hello');
  timer = window.setTimeout(prompt, 2600);
  return () => { if (dialog.open) dialog.close(); };
}
