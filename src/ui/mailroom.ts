import { lineGroup } from '../content';
import {
  bagColors, friends, initialOf, places, seals, sizes, stickers, washes, STAMP_STARS, Mailroom,
  type BagColor, type Card, type Friend, type Place, type Result, type Seal, type Size, type Sticker, type Wash,
} from '../core/lantern/mailroom';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './mailroom.css';

const placeIcons: Record<Place, string> = { pond: '🦆', bridge: '🌉', garden: '🌻', tree: '🌳', cabin: '🏡', pier: '⚓' };
const stickerIcons: Record<Sticker, string> = {
  heart: '💖', star: '⭐', snowflake: '❄️', mitten: '🧤', bird: '🐦', flower: '🌸', moon: '🌙', gift: '🎁',
};
const washColours: Record<Wash, string> = { sky: '#bfe3f5', rose: '#f8c8d4', meadow: '#cdebb8', sun: '#fbe3a1' };
const bagColours: Record<BagColor, string> = { red: '#d9534a', blue: '#4a7fd9', yellow: '#f0c330' };
const sealColours: Record<Seal, string> = { brass: '#c99a3b', red: '#b2392f', blue: '#3b5bb2' };
const friendColours: Record<Friend, string> = {
  pipkin: '#f2a65a', luma: '#7fc8a9', fern: '#8bbf5a', nubbin: '#c79a62', mallow: '#e9a3c9', wick: '#f0c330',
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** A picture for each spoken cue, on the card that repeats it. */
const cueIcons: Record<string, string> = {
  'stamp-pond': '🦆❓', 'stamp-bridge': '🌉❓', 'stamp-garden': '🌻❓', 'bag-blue': '✉️🔵', 'shelf-big': '📦⬆️',
  seal: '🔏', press: '🔏', send: '📮', 'to-pipkin': 'P❓', 'to-luma': 'L❓', 'to-fern': 'F❓', 'postage-3': '⭐⭐⭐',
  'postage-5': '⭐×5', free: '💌',
};
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 6000;
/** "Into the cubby" is said before the next cue. */
const SENT_MS = 2500;

/** Draw a postcard's wash, stickers, stamp and seal into an element (stickers as buttons when they can be peeled). */
export function paintCard(el: HTMLElement, card: Card, peel?: (at: number) => void) {
  el.style.setProperty('--wash', washColours[card.wash]);
  const art = card.stickers.map((s, i) => {
    const sticker = document.createElement(peel ? 'button' : 'span');
    sticker.className = 'sticker';
    sticker.ariaLabel = 'Peel ' + s;
    sticker.textContent = stickerIcons[s];
    if (peel) sticker.onclick = () => peel(i);
    return sticker;
  });
  const stamp = document.createElement('span');
  stamp.className = 'stamp';
  stamp.hidden = !card.stamp;
  stamp.textContent = card.stamp ? placeIcons[card.stamp] : '';
  const seal = document.createElement('span');
  seal.className = 'seal';
  seal.hidden = !card.seal;
  if (card.seal) seal.style.setProperty('--seal', sealColours[card.seal]);
  el.replaceChildren(...art, stamp, seal);
}

export function openMailroom({ progress, lines, sound }: Services, resume: () => void) {
  const room = new Mailroom(progress.mailroom);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'mailroom';
  dialog.ariaLabel = 'Post Office';
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  /** Choosing is the lesson, so its answer only glows after a miss (or on Help). */
  let missed = false;
  const cues = lineGroup('mailroom.');
  function say(key: string) {
    const id = 'mailroom.' + key;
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
  const repeat = control(bar, 'Repeat', '');
  const mode = control(bar, 'Free play', '');
  const help = control(bar, 'Help', '❓');
  const slot = control(bar, 'Mail slot', '📮');
  const stage = add('div', dialog, 'stage');
  const desk = add('div', stage, 'desk');
  // What the lesson is about: a landmark picture, an envelope, a parcel, an address letter or the postage stars.
  const subject = add('div', desk, 'subject');
  subject.role = 'img';
  const card = add('div', desk, 'postcard');
  card.role = 'group';
  card.ariaLabel = 'Postcard';
  const cubbies = add('div', stage, 'cubbies');
  cubbies.role = 'group';
  cubbies.ariaLabel = 'Cubbies';
  const cubbyButtons = new Map<Friend, HTMLButtonElement>();
  for (const f of friends) {
    const b = control(cubbies, cap(f), '');
    b.style.setProperty('--friend', friendColours[f]);
    b.onclick = () => act(room.deliver(f), f);
    cubbyButtons.set(f, b);
  }
  const rack = add('div', dialog, 'mail-rack');
  const stampButtons = new Map<Place, HTMLButtonElement>();
  for (const p of places) {
    const b = control(rack, p + ' stamp', placeIcons[p]);
    b.classList.add('stamp-button');
    b.onclick = () => act(room.stamp(p));
    stampButtons.set(p, b);
  }
  const bagButtons = new Map<BagColor, HTMLButtonElement>();
  for (const c of bagColors) {
    const b = control(rack, c + ' bag', '👜');
    b.style.background = bagColours[c];
    b.onclick = () => act(room.bag(c));
    bagButtons.set(c, b);
  }
  const shelfButtons = new Map<Size, HTMLButtonElement>();
  for (const s of sizes) {
    const b = control(rack, s + ' shelf', '🗄️');
    b.classList.add('shelf', s);
    b.onclick = () => act(room.shelf(s));
    shelfButtons.set(s, b);
  }
  const press = control(rack, 'Seal', '🔏');
  press.onclick = () => {
    if (!calm && !cheering) card.animate([{ scale: '1 1' }, { scale: '1.04 0.94' }, { scale: '1 1' }], { duration: 260 });
    act(room.seal());
  };
  const payButtons = new Map<number, HTMLButtonElement>();
  for (const n of STAMP_STARS) {
    const b = control(rack, n + (n === 1 ? ' star' : ' stars'), '⭐'.repeat(n));
    b.classList.add('pay');
    b.onclick = () => act(room.pay(n));
    payButtons.set(n, b);
  }
  const washButtons = new Map<Wash, HTMLButtonElement>();
  for (const w of washes) {
    const b = control(rack, w + ' wash', '🖌️');
    b.style.background = washColours[w];
    b.onclick = () => act(room.wash(w));
    washButtons.set(w, b);
  }
  const stickerButtons = new Map<Sticker, HTMLButtonElement>();
  for (const s of stickers) {
    const b = control(rack, s, stickerIcons[s]);
    b.onclick = () => act(room.sticker(s));
    stickerButtons.set(s, b);
  }
  const sealButtons = new Map<Seal, HTMLButtonElement>();
  for (const s of seals) {
    const b = control(rack, s + ' seal', '');
    b.classList.add('wax');
    b.style.setProperty('--seal', sealColours[s]);
    b.onclick = () => {
      if (cheering) return;
      room.seal(s);
      sound.play(Tones.pop);
      say('squish');
      draw();
      if (!calm) card.querySelector('.seal')?.animate([{ scale: '1.5 0.6' }, { scale: '0.9 1.1' }, { scale: '1 1' }], { duration: 420 });
    };
    sealButtons.set(s, b);
  }
  const clear = control(rack, 'Fresh card', '🧽');

  /** The buttons that do the next right thing in a lesson. */
  function hints(): HTMLElement[] {
    if (room.free || cheering) return [];
    const light = room.lightGoal;
    const deep = room.deepGoal;
    switch (room.phase) {
      case 'stamp': return light?.kind === 'stamp' ? [stampButtons.get(light.place)!] : [];
      case 'bag': return light?.kind === 'bag' ? [bagButtons.get(light.color)!] : [];
      case 'shelf': return light?.kind === 'shelf' ? [shelfButtons.get(light.size)!] : [];
      case 'seal': return [press];
      case 'address': return deep?.kind === 'address' ? [cubbyButtons.get(deep.to)!] : [];
      case 'postage': return [payButtons.get(1)!];
      default: return [slot];
    }
  }

  function drawSubject() {
    const light = room.lightGoal;
    const deep = room.deepGoal;
    subject.className = 'subject';
    subject.style.removeProperty('--bag');
    if (room.free || room.phase === 'send') {
      subject.hidden = true;
      return;
    }
    subject.hidden = false;
    if (light?.kind === 'stamp') {
      subject.textContent = placeIcons[light.place];
      subject.ariaLabel = 'A picture of the ' + light.place;
    } else if (light?.kind === 'bag') {
      subject.textContent = '✉️';
      subject.classList.add('envelope');
      subject.style.setProperty('--bag', bagColours[light.color]);
      subject.ariaLabel = 'A ' + light.color + ' envelope';
    } else if (light?.kind === 'shelf') {
      subject.textContent = '📦';
      subject.classList.add('parcel', light.size);
      subject.ariaLabel = 'A ' + light.size + ' parcel';
    } else if (light?.kind === 'seal') {
      subject.textContent = '✉️' + '●'.repeat(room.beats) + '○'.repeat(light.beats - room.beats);
      subject.ariaLabel = 'An envelope to seal';
    } else if (deep?.kind === 'address') {
      subject.textContent = initialOf[deep.to];
      subject.classList.add('address');
      subject.ariaLabel = 'To ' + initialOf[deep.to];
    } else if (deep?.kind === 'postage') {
      subject.textContent = '📦' + '⭐'.repeat(room.stars) + '☆'.repeat(deep.stars - room.stars);
      subject.classList.add('parcel');
      subject.ariaLabel = room.stars + ' of ' + deep.stars + ' stars';
    }
  }

  function draw(glowAt?: Friend) {
    const free = room.free;
    const phase = room.phase;
    mode.ariaLabel = free ? 'Guided play' : 'Free play';
    mode.textContent = free ? '📋' : '🌈';
    repeat.textContent = cueIcons[room.cue] ?? '';
    const choices = room.choices;
    for (const [p, b] of stampButtons) {
      b.hidden = free ? false : !choices.includes(p);
      b.ariaPressed = String(free && room.card.stamp === p);
    }
    for (const b of bagButtons.values()) b.hidden = phase !== 'bag';
    for (const b of shelfButtons.values()) b.hidden = phase !== 'shelf';
    press.hidden = phase !== 'seal';
    for (const b of payButtons.values()) b.hidden = phase !== 'postage';
    for (const [w, b] of washButtons) {
      b.hidden = !free;
      b.ariaPressed = String(room.card.wash === w);
    }
    for (const b of stickerButtons.values()) b.hidden = !free;
    for (const [s, b] of sealButtons) {
      b.hidden = !free;
      b.ariaPressed = String(room.card.seal === s);
    }
    clear.hidden = !free;
    slot.hidden = free;
    drawSubject();
    paintCard(card, room.card, free ? (at) => act(room.peel(at)) : undefined);
    const counts = new Map<Friend, number>();
    for (const l of room.mail) counts.set(l.to, (counts.get(l.to) ?? 0) + 1);
    for (const [f, b] of cubbyButtons) {
      const n = counts.get(f) ?? 0;
      b.ariaLabel = cap(f) + (n ? ', ' + n + (n === 1 ? ' card' : ' cards') : '');
      b.replaceChildren();
      add('span', b, 'letter').textContent = initialOf[f];
      add('span', b, 'mail').textContent = '💌'.repeat(Math.min(n, 3));
      b.classList.toggle('glow', f === glowAt && !calm);
    }
    const choosing = phase === 'stamp' || phase === 'bag' || phase === 'shelf' || phase === 'address' || phase === 'postage';
    const glow = new Set(choosing && !missed ? [] : hints());
    for (const b of [...stampButtons.values(), ...bagButtons.values(), ...shelfButtons.values(), press, ...payButtons.values(), ...cubbyButtons.values(), slot]) {
      b.classList.toggle('hint', glow.has(b));
    }
  }

  function prompt() { say(room.cue); }
  function later(ms: number, then: () => void) { timers.push(window.setTimeout(then, ms)); }
  function quiet() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  function save() { progress.setMailroom(room.save()); }

  function act(result: Result, to?: Friend) {
    if (cheering) return;
    quiet();
    const phase = room.phase;
    missed = result === 'wrong';
    if (result === 'wrong') {
      draw();
      if (room.free) return say(to ? 'empty' : 'full');
      return say(phase === 'postage' ? 'over' : room.cue);
    }
    if (to) {
      // A card went into a cubby: it glows once and is saved.
      sound.play(Tones.sparkle);
      save();
      draw(to);
      if (room.free) return say('delivered');
      say('sent');
      return later(SENT_MS, prompt);
    }
    sound.play(Tones.tap);
    draw();
    if (!room.free) prompt();
  }

  slot.onclick = () => {
    if (cheering) return;
    quiet();
    if (room.send() === 'wrong') {
      draw();
      return prompt();
    }
    sound.play(Tones.sparkle);
    say(room.level === 0 ? 'light' : 'deeper');
    if (!calm) slot.animate([{ rotate: '0deg' }, { rotate: '-8deg' }, { rotate: '8deg' }, { rotate: '0deg' }], { duration: 600 });
    const wrap = () => {
      cheering = undefined;
      room.next();
      save();
      draw();
      prompt();
    };
    cheering = wrap;
    later(CHEER_MS, wrap);
    draw();
  };
  clear.onclick = () => {
    if (cheering || !room.fresh()) return;
    sound.play(Tones.pop);
    say('fresh');
    draw();
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = room.free;
    cheering?.();
    quiet();
    if (room.free === wasFree) room.switchMode();
    missed = false;
    draw();
    prompt();
  };
  repeat.onclick = prompt;
  help.onclick = () => {
    say(room.free ? room.cue : 'help');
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
