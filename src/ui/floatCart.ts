import { lineGroup } from '../content';
import { FloatCart, flavors, holders, isFlavor, sortItems, toppings, treatName, TOWER, type Flavor, type Holder, type Layer, type Result, type Side, type SortItem, type Treat } from '../core/lantern/floatCart';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './floatCart.css';

const SIZE = 400;
export const flavorPaint: Record<Flavor, string> = {
  strawberry: '#f49ac1', lemon: '#f7dc5a', mint: '#8fd9a8', blueberry: '#6f9fe8',
  grape: '#a77bd6', orange: '#f7a14a', vanilla: '#fff6dc', chocolate: '#8a5a3b',
};
const holderIcons: Record<Holder, string> = { cone: '🍦', cup: '🍨', mug: '☕' };
const toppingIcons: Record<(typeof toppings)[number], string> = { cocoa: '🍫', cream: '☁️', mallow: '🙂' };
const toppingNames: Record<(typeof toppings)[number], string> = { cocoa: 'cocoa', cream: 'whipped cream', mallow: 'marshmallow' };
const sortIcons: Record<SortItem, string> = { sorbet: '🍨', cocoa: '☕', ice: '🍧', pie: '🥧' };
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 6000;
/** "Here you go" or "Brr" is said before the next cue. */
const SAID_MS = 3000;
/** How long a peek at a Deeper order lasts before the card turns back over. */
const PEEK_MS = 2500;

/** Each layer's height on the stack (cocoa fills the mug, so it adds none). */
function rise(layer: Layer): number {
  return layer === 'cocoa' ? 0 : layer === 'cream' ? 30 : layer === 'mallow' ? 36 : 40;
}

/** Where the first layer sits: the top of the cone, the cup's or the mug's rim. */
const BASE: Record<Holder, number> = { cone: 255, cup: 300, mug: 250 };

function drawHolder(g: CanvasRenderingContext2D, holder: Holder) {
  g.lineWidth = 4;
  g.strokeStyle = '#6b3f22';
  if (holder === 'cone') {
    g.fillStyle = '#d9a35b';
    g.beginPath();
    g.moveTo(148, 250);
    g.lineTo(252, 250);
    g.lineTo(200, 392);
    g.closePath();
    g.fill();
    g.stroke();
    // The waffle's criss-cross.
    g.save();
    g.clip();
    g.strokeStyle = '#a8743a';
    g.lineWidth = 3;
    for (let d = -160; d < 200; d += 26) {
      g.beginPath();
      g.moveTo(140 + d, 250);
      g.lineTo(260 + d, 400);
      g.moveTo(260 - d, 250);
      g.lineTo(140 - d, 400);
      g.stroke();
    }
    g.restore();
  } else if (holder === 'cup') {
    g.fillStyle = '#f6c1d0';
    g.beginPath();
    g.moveTo(112, 300);
    g.lineTo(288, 300);
    g.lineTo(252, 385);
    g.lineTo(148, 385);
    g.closePath();
    g.fill();
    g.stroke();
  } else {
    g.fillStyle = '#6f9fd8';
    g.beginPath();
    g.ellipse(286, 310, 36, 44, 0, -Math.PI / 2, Math.PI / 2);
    g.lineWidth = 16;
    g.strokeStyle = '#4f7fb8';
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = '#6b3f22';
    g.beginPath();
    g.roundRect(122, 250, 156, 135, [6, 6, 30, 30]);
    g.fill();
    g.stroke();
  }
}

function scoop(g: CanvasRenderingContext2D, y: number, colour: string) {
  g.fillStyle = colour;
  g.beginPath();
  g.arc(200, y - 22, 50, Math.PI * 0.95, Math.PI * 2.05);
  // A drippy bottom edge.
  for (let x = 248; x >= 152; x -= 16) g.quadraticCurveTo(x - 4, y + (x % 32 ? 14 : 4), x - 16, y - 2);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#ffffff55';
  g.beginPath();
  g.ellipse(178, y - 44, 14, 9, -0.5, 0, Math.PI * 2);
  g.fill();
}

/** A marshmallow with a face: a smile, a silly tongue, then a one-eyed monster, round and round. */
function mallow(g: CanvasRenderingContext2D, y: number, face: number) {
  g.fillStyle = '#fffaf2';
  g.beginPath();
  g.roundRect(160, y - 40, 80, 44, 14);
  g.fill();
  g.stroke();
  g.fillStyle = '#3b2a1f';
  const kind = face % 3;
  if (kind === 2) {
    g.beginPath();
    g.arc(200, y - 25, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fffaf2';
    g.fillRect(186, y - 12, 8, 7);
    g.fillRect(206, y - 12, 8, 7);
    g.strokeRect(186, y - 12, 8, 7);
    g.strokeRect(206, y - 12, 8, 7);
    return;
  }
  g.beginPath();
  g.arc(186, y - 26, 4, 0, Math.PI * 2);
  g.arc(214, y - 26, 4, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(200, y - 18, 9, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  if (kind === 1) {
    g.fillStyle = '#f07a8a';
    g.beginPath();
    g.ellipse(204, y - 7, 6, 8, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function cream(g: CanvasRenderingContext2D, y: number) {
  g.fillStyle = '#ffffff';
  for (const [w, dy] of [[56, 0], [42, -12], [26, -24]] as const) {
    g.beginPath();
    g.ellipse(200, y - 8 + dy, w, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}

/** Paint a treat, scaled down as a tower grows so ten scoops still fit. */
export function paintTreat(canvas: HTMLCanvasElement, treat: Treat | undefined) {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, SIZE, SIZE);
  if (!treat) return;
  const base = BASE[treat.holder];
  const total = treat.layers.reduce((h, l) => h + rise(l), 0);
  const needed = SIZE - base + total + 90;
  const s = Math.min(1, SIZE / needed);
  g.save();
  g.translate(200, SIZE);
  g.scale(s, s);
  g.translate(-200, -SIZE);
  drawHolder(g, treat.holder);
  g.lineWidth = 4;
  g.strokeStyle = '#6b3f2280';
  let y = base;
  let faces = 0;
  for (const layer of treat.layers) {
    if (layer === 'cocoa') {
      g.fillStyle = '#7a4a2a';
      g.beginPath();
      g.ellipse(200, 262, 72, 12, 0, 0, Math.PI * 2);
      g.fill();
      // Steam.
      g.save();
      g.strokeStyle = '#ffffffaa';
      g.lineWidth = 5;
      for (const x of [170, 200, 230]) {
        g.beginPath();
        g.moveTo(x, 240);
        g.bezierCurveTo(x - 14, 220, x + 14, 205, x, 185);
        g.stroke();
      }
      g.restore();
      y = 262;
      continue;
    }
    if (isFlavor(layer)) scoop(g, y, flavorPaint[layer]);
    else if (layer === 'cream') cream(g, y);
    else mallow(g, y, faces++);
    y -= rise(layer);
  }
  if (treat.stick) {
    g.save();
    g.translate(232, y - 4);
    g.rotate(0.35);
    g.fillStyle = '#a0522d';
    g.fillRect(-6, -70, 12, 80);
    g.strokeRect(-6, -70, 12, 80);
    g.restore();
  }
  g.restore();
}

function paintIcon(canvas: HTMLCanvasElement, icon: string) {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, SIZE, SIZE);
  g.font = '260px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(icon, SIZE / 2, SIZE / 2 + 10);
}

export function openFloatCart({ progress, lines, sound }: Services, resume: () => void) {
  const cart = new FloatCart(progress.cart);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'float-cart';
  dialog.ariaLabel = 'Ice Cream and Hot Cocoa Float Cart';
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  /** The treat just served glows on the counter once. */
  let justServed = false;
  /** A Deeper order turned face up again for a moment. */
  let peeking = false;
  const cues = lineGroup('cart.');
  function say(key: string) {
    const id = 'cart.' + key;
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
  const cardArt = add('canvas', card);
  cardArt.width = cardArt.height = SIZE;
  const mode = control(bar, 'Free play', '');
  const help = control(bar, 'Help', '❓');
  const bell = control(bar, 'Bell', '🛎️');
  const stage = add('div', dialog, 'stage');
  const stand = add('div', stage, 'stand');
  const treatButton = control(stand, 'Treat', '');
  treatButton.classList.add('treat');
  const treatArt = add('canvas', treatButton);
  treatArt.width = treatArt.height = SIZE;
  const counter = add('div', stage, 'counter');
  counter.role = 'list';
  counter.ariaLabel = 'Counter';
  const rack = add('div', dialog, 'cart-rack');
  const tools = new Map<string, HTMLButtonElement>();
  for (const h of holders) {
    const b = control(rack, h, holderIcons[h]);
    b.onclick = () => act(cart.hold(h));
    tools.set(h, b);
  }
  for (const f of flavors) {
    const b = control(rack, f + ' scoop', '');
    b.classList.add('flavor');
    b.style.background = flavorPaint[f];
    b.onclick = () => layer(f);
    tools.set(f, b);
  }
  for (const t of toppings) {
    const b = control(rack, toppingNames[t], toppingIcons[t]);
    b.onclick = () => layer(t);
    tools.set(t, b);
  }
  const stick = control(rack, 'cinnamon stick', '🥢');
  stick.onclick = () => act(cart.toggleStick());
  const sides: Record<Side, HTMLButtonElement> = { cold: control(rack, 'Cold', '❄️'), warm: control(rack, 'Warm', '☀️') };
  for (const side of ['cold', 'warm'] as const) sides[side].onclick = () => sortTo(side);

  /**
   * The buttons that do the next right thing in a lesson. A Deeper order's next layer only glows
   * when Help is asked for: remembering the order is the lesson.
   */
  function hints(asked = false): HTMLElement[] {
    if (cart.free || cheering) return [];
    if (cart.phase === 'serve') return [bell];
    const goal = cart.lightGoal;
    if (goal?.kind === 'sort') return [sides[sortItems[goal.item]]];
    if (goal?.kind === 'flavor') return [tools.get(goal.flavor)!];
    if (goal?.kind === 'count') return [];
    return asked && cart.want ? [tools.get(cart.want)!] : [];
  }

  function draw() {
    const free = cart.free;
    const goal = cart.lightGoal;
    const order = cart.order;
    const sorting = cart.phase === 'sort';
    mode.ariaLabel = free ? 'Guided play' : 'Free play';
    mode.textContent = free ? '📋' : '🌈';
    // The card: the colour to find, how many scoops, the treat to sort, or the order (face down once it is started).
    if (goal?.kind === 'flavor') paintTreat(cardArt, { holder: 'cone', layers: [goal.flavor], stick: false });
    else if (goal?.kind === 'count') paintTreat(cardArt, { holder: 'cone', layers: flavors.slice(0, goal.n), stick: false });
    else if (goal?.kind === 'sort') paintIcon(cardArt, sortIcons[goal.item]);
    else if (order && (peeking || !cart.treat.layers.length)) paintTreat(cardArt, { holder: order.holder, layers: [...order.layers], stick: false });
    else if (order) paintIcon(cardArt, '❓');
    else paintTreat(cardArt, undefined);
    card.classList.toggle('empty', free);
    if (goal?.kind === 'sort') paintIcon(treatArt, sortIcons[goal.item]);
    else paintTreat(treatArt, cart.treat);
    treatButton.ariaLabel = goal?.kind === 'sort' ? goal.item : treatName(cart.treat);
    // A tall free-play tower wobbles harder the higher it gets.
    treatButton.style.setProperty('--wobble', free && !calm ? Math.max(0, cart.treat.layers.length - 3) * 0.7 + 'deg' : '0deg');
    // Show only the tools that can help now: a three-year-old should never face twenty buttons in a lesson.
    for (const [id, b] of tools) {
      const isHolder = (holders as readonly string[]).includes(id);
      const isFlavorTool = (flavors as readonly string[]).includes(id);
      b.hidden = free ? false : sorting || isHolder || (!order && !isFlavorTool);
    }
    stick.hidden = !free;
    for (const b of Object.values(sides)) b.hidden = !sorting;
    const glow = new Set(hints());
    for (const b of [...tools.values(), ...Object.values(sides), bell]) b.classList.toggle('hint', glow.has(b));
    counter.replaceChildren(...[...cart.counter].reverse().map((t, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = SIZE;
      c.role = 'listitem';
      c.ariaLabel = treatName(t);
      if (i === 0 && justServed && !calm) c.classList.add('glow');
      paintTreat(c, t);
      return c;
    }));
    justServed = false;
  }

  function prompt() { say(cart.cue); }
  function later(ms: number, then: () => void) { timers.push(window.setTimeout(then, ms)); }
  function quiet() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  function save() { progress.setCart(cart.save()); }

  function act(result: Result) {
    if (cheering) return;
    quiet();
    draw();
    if (result === 'wrong') return cart.free ? undefined : prompt();
    sound.play(Tones.tap);
    if (!cart.free) prompt();
  }

  function layer(l: Layer) {
    if (cheering) return;
    // In free play, cocoa poured into an empty cone or cup swaps it for a mug.
    if (cart.free && l === 'cocoa' && !cart.treat.layers.length) cart.hold('mug');
    const result = cart.add(l);
    if (result === 'wrong' && cart.free && cart.treat.layers.length >= TOWER) {
      draw();
      return say('tall');
    }
    const goal = cart.lightGoal;
    if (goal?.kind === 'count' && result !== 'wrong') {
      quiet();
      draw();
      sound.play(Tones.tap);
      say('n' + cart.treat.layers.length);
      if (result === 'good') later(1500, prompt);
      return;
    }
    act(result);
  }

  /** After a lesson step: cheer and move on when the lesson is done, else say the next cue. */
  function stepDone(said: string) {
    if (cart.finished) {
      say(cart.level === 0 ? 'light' : 'deeper');
      const wrap = () => {
        cheering = undefined;
        cart.next();
        save();
        draw();
        prompt();
      };
      cheering = wrap;
      later(CHEER_MS, wrap);
    } else {
      say(said);
      if (!cart.free) later(SAID_MS, prompt);
    }
    draw();
  }

  function sortTo(side: Side) {
    if (cheering) return;
    quiet();
    if (cart.sort(side) === 'wrong') {
      draw();
      return prompt();
    }
    sound.play(Tones.sparkle);
    stepDone(side);
  }

  bell.onclick = () => {
    if (cheering) return;
    quiet();
    if (cart.serve() === 'wrong') {
      draw();
      return cart.free ? say('empty') : prompt();
    }
    sound.play(Tones.sparkle);
    justServed = true;
    peeking = false;
    save();
    stepDone('served');
  };
  treatButton.onclick = () => {
    if (cheering) return;
    if (!calm) treatButton.animate([{ scale: '1 1' }, { scale: '1.08 0.92' }, { scale: '1 1' }], { duration: 360 });
    if (cart.slurp()) {
      sound.play(Tones.pop);
      say('slurp');
      draw();
    } else if (!cart.free) prompt();
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = cart.free;
    cheering?.();
    quiet();
    if (cart.free === wasFree) cart.switchMode();
    peeking = false;
    draw();
    prompt();
  };
  card.onclick = () => {
    if (cheering) return;
    // A started order turns face up for a moment, and the whole order is said again.
    const order = cart.order;
    if (order && cart.phase === 'build' && cart.treat.layers.length) {
      peeking = true;
      draw();
      say(order.cue);
      later(PEEK_MS, () => {
        peeking = false;
        draw();
      });
      return;
    }
    prompt();
  };
  help.onclick = () => {
    say(cart.free ? 'free' : 'help');
    if (calm) return;
    for (const b of hints(true)) b.animate([{ translate: '0 0' }, { translate: '0 -14px' }, { translate: '0 0' }], { duration: 700, iterations: 3 });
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
  document.body.append(dialog);
  dialog.showModal();
  draw();
  prompt();
  return () => dialog.close();
}
