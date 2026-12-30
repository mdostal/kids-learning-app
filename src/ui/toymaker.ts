import { lineGroup } from '../content';
import { ToyBench, balanced, bodies, maxAxles, paints, parts, sides, takes, toyName, STRIPES, type Paint, type Part, type Result, type Side, type Toy } from '../core/lantern/toymaker';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './toymaker.css';

const SIZE = 400;
const partIcons: Record<Part, string> = { plank: '🪵', runners: '🛷', top: '🌀', axle: '🥢', wheel: '🛞', peg: '📍', fin: '🔺', sail: '⛵', wings: '🪽' };
const colours: Record<Exclude<Paint, 'rainbow'>, string> = {
  red: '#e0473f', orange: '#f08a2c', yellow: '#f3cf3b', green: '#58b35a', blue: '#3f8fe0', purple: '#9a5cc8', pink: '#f08ab8',
};
const rainbow = ['#e0473f', '#f08a2c', '#f3cf3b', '#58b35a', '#3f8fe0', '#9a5cc8'];
const WOOD = '#d29a5e';
const DARK = '#7a4a2a';
const riderIcons = ['🧸', '🐰', '🦊'];
/** The Repeat card's picture for each lesson cue (the card shows what is asked, so nothing needs reading). */
const cards: Record<string, string> = { balance: '⚖️', fit: '🧸🧸', fitwheels: '🛞🛞', mirror: '🪞', mirror2: '🪞', pairs2: '🛞🛞 🛞🛞', pairs3: '🛞🛞 🛞🛞 🛞🛞' };
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 6000;
/** "Down the ramp" is said before the next cue. */
const ROLLED_MS = 3500;

function paintFill(g: CanvasRenderingContext2D, paint: Paint, y0: number, y1: number): string | CanvasGradient {
  if (paint !== 'rainbow') return colours[paint];
  const grad = g.createLinearGradient(0, y0, 0, y1);
  rainbow.forEach((c, i) => {
    grad.addColorStop(i / rainbow.length, c);
    grad.addColorStop((i + 1) / rainbow.length - 0.001, c);
  });
  return grad;
}

/** Where a toy's body sits on the canvas: its left and right ends, top and bottom. */
function frame(t: Toy) {
  if (t.body === 'top') return { x0: 80, x1: 320, y0: 120, y1: 200 };
  if (t.body === 'runners') return { x0: 80, x1: 320, y0: 190, y1: 230 };
  const w = Math.min(340, 150 + (t.length - 1) * 50);
  return { x0: 200 - w / 2, x1: 200 + w / 2, y0: 180, y1: 240 };
}

/** Paint a wooden toy, side on. An unlevel seat tips the toy towards the heavier side. */
export function paintToy(canvas: HTMLCanvasElement, t: Toy | undefined) {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, SIZE, SIZE);
  if (!t?.body) {
    // The bare bench: a little pile of parts waiting.
    g.font = '64px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🪵🛞🥢', 200, 260);
    return;
  }
  const f = frame(t);
  g.save();
  if (takes(t.body, 'riders') && !balanced(t)) {
    g.translate(200, 300);
    g.rotate(((t.riders[1] - t.riders[0]) * 6 * Math.PI) / 180);
    g.translate(-200, -300);
  }
  const body = new Path2D();
  if (t.body === 'top') {
    body.ellipse(200, 160, 120, 44, 0, Math.PI, 0);
    body.lineTo(320, 165);
    body.quadraticCurveTo(300, 250, 200, 340);
    body.quadraticCurveTo(100, 250, 80, 165);
    body.closePath();
  } else body.roundRect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, 14);
  // Behind the body: the fin at the back, the sail's mast and the wing.
  if (t.fin) {
    g.fillStyle = '#e0473f';
    g.beginPath();
    g.moveTo(f.x0 + 10, f.y0);
    g.lineTo(f.x0 - 10, f.y0 - 90);
    g.lineTo(f.x0 + 70, f.y0);
    g.fill();
  }
  if (t.sail) {
    g.fillStyle = DARK;
    g.fillRect(196, f.y0 - 160, 8, 160);
    g.fillStyle = '#fffdf3';
    g.beginPath();
    g.moveTo(208, f.y0 - 150);
    g.lineTo(300, f.y0 - 20);
    g.lineTo(208, f.y0 - 20);
    g.fill();
  }
  if (t.wings) {
    g.fillStyle = '#9fd3f0';
    g.beginPath();
    g.ellipse(170, f.y0 - 10, 110, 26, -0.35, 0, Math.PI * 2);
    g.fill();
  }
  if (t.body === 'runners') {
    g.strokeStyle = DARK;
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(70, 290);
    g.lineTo(320, 290);
    g.quadraticCurveTo(370, 290, 360, 240);
    g.stroke();
    for (const x of [120, 280]) g.fillRect(x - 6, f.y1, 12, 290 - f.y1);
  }
  g.fillStyle = WOOD;
  g.fill(body);
  // Stripes: six bands across the body, three each side of the middle.
  g.save();
  g.clip(body);
  const band = (f.x1 - f.x0) / STRIPES;
  t.stripes.forEach((s, i) => {
    if (!s) return;
    g.fillStyle = paintFill(g, s, 100, 340);
    g.fillRect(f.x0 + band * (i + 0.2), 0, band * 0.6, SIZE);
  });
  g.restore();
  g.lineWidth = 4;
  g.strokeStyle = DARK;
  g.stroke(body);
  if (t.body === 'plank') {
    // Plank joins, then the axles (a stub when bare) and the wheels in pairs: the far wheel peeks out behind.
    for (let i = 1; i < t.length; i++) {
      const x = f.x0 + ((f.x1 - f.x0) * i) / t.length;
      g.beginPath();
      g.moveTo(x, f.y0);
      g.lineTo(x, f.y1);
      g.stroke();
    }
    const slots = maxAxles(t);
    const xs = Array.from({ length: t.axles }, (_, i) => (t.axles === 1 ? 200 : f.x0 + 28 + ((f.x1 - f.x0 - 56) * i) / (t.axles - 1)));
    xs.forEach((x, i) => {
      if (i < t.pairs) {
        const r = Math.min(36, 170 / slots);
        g.fillStyle = '#5a3a22';
        g.beginPath();
        g.arc(x + 8, f.y1 + r - 14, r, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#e8c48e';
        g.beginPath();
        g.arc(x, f.y1 + r - 8, r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = DARK;
        g.beginPath();
        g.arc(x, f.y1 + r - 8, 7, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = DARK;
        g.fillRect(x - 8, f.y1, 16, 30);
      }
    });
  }
  // Pegs stand on top: at the front for a pull string, or the top's handle.
  for (let i = 0; i < t.pegs; i++) {
    const x = t.body === 'top' ? 200 : f.x1 - 24 - i * 36;
    const y = t.body === 'top' ? 116 : f.y0;
    g.fillStyle = '#b9844f';
    g.fillRect(x - 8, y - 36, 16, 36);
    g.beginPath();
    g.arc(x, y - 40, 12, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  // Plushies sit on the left and right halves of the seat.
  g.font = '44px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  t.riders.forEach((n, side) => {
    for (let i = 0; i < n; i++) g.fillText(riderIcons[i], side ? 230 + i * 40 : 170 - i * 40, f.y0 + 6);
  });
  g.restore();
}

export function openToymaker({ progress, lines, sound }: Services, resume: () => void) {
  const bench = new ToyBench(progress.toymaker);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'toymaker';
  dialog.ariaLabel = 'Pine Woods Carpenter Shed';
  let paint: Paint | undefined;
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  /** In a naming step the asked part glows only after a miss: choosing it is the lesson. */
  let missed = false;
  /** The toy just rolled glows on the shelf once. */
  let justRolled = false;
  const cues = lineGroup('toymaker.');
  function say(key: string) {
    const id = 'toymaker.' + key;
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
  const ramp = control(bar, 'Ramp', '🛝');
  const stage = add('div', dialog, 'stage');
  const workbench = add('div', stage, 'workbench');
  const toyButton = control(workbench, 'parts', '');
  toyButton.classList.add('toy');
  const toyCanvas = add('canvas', toyButton);
  toyCanvas.width = toyCanvas.height = SIZE;
  const shelf = add('div', stage, 'shelf');
  shelf.role = 'list';
  shelf.ariaLabel = 'Toy shelf';
  const stripeRow = add('div', dialog, 'stripes');
  const stripeSlots = Array.from({ length: STRIPES }, (_, i) => {
    const slot = control(stripeRow, 'Stripe ' + (i + 1), '');
    slot.onclick = () => usePaint(paint ?? bench.stripeGoal?.paint, i);
    return slot;
  });
  const rack = add('div', dialog, 'toy-rack');
  const tools = new Map<string, HTMLButtonElement>();
  for (const p of parts) {
    const b = control(rack, p, partIcons[p]);
    b.onclick = () => addPart(p);
    tools.set(p, b);
  }
  for (const pt of paints) {
    const b = control(rack, pt + ' paint', '');
    b.classList.add('paint');
    b.style.background = pt === 'rainbow' ? `linear-gradient(${rainbow.join(', ')})` : colours[pt];
    b.onclick = () => usePaint(pt);
    tools.set(pt, b);
  }
  const seats = new Map<Side, HTMLButtonElement>();
  for (const side of sides) {
    const b = control(rack, side + ' seat', '');
    b.classList.add('seat');
    b.onclick = () => act(bench.seat(side));
    seats.set(side, b);
  }
  const apart = control(rack, 'Take apart', '🔨');

  /** The buttons that do the next right thing in a lesson. */
  function hints(): HTMLElement[] {
    if (bench.free || cheering) return [];
    if (bench.ready) return [ramp];
    const t = bench.toy;
    const want = bench.wantPart;
    if (want) return missed ? [tools.get(want)!] : [];
    const light = bench.lightGoal;
    const deeper = bench.deeperGoal;
    if (light || deeper?.kind === 'fit') {
      if (deeper && t.length < 2) return [tools.get('plank')!];
      return [tools.get(t.axles > t.pairs ? 'wheel' : 'axle')!];
    }
    if (deeper?.kind === 'balance') return [seats.get(t.riders[0] > t.riders[1] ? 'right' : 'left')!];
    const stripe = bench.stripeGoal!;
    return [tools.get(stripe.paint)!, stripeSlots[stripe.at]];
  }

  /** Whether a tool shows now: a three-year-old should never face twenty buttons in a lesson. */
  function shows(id: string): boolean {
    const t = bench.toy;
    if (bench.free) {
      // Body parts always show (another plank, or swap the base); the rest only once they fit; paints once there is a toy.
      if ((bodies as readonly string[]).includes(id)) return true;
      return (parts as readonly string[]).includes(id) ? takes(t.body, id as Part) : t.body !== null;
    }
    if (bench.wantPart) return bench.offer!.includes(id as Part);
    if (bench.lightGoal) return id === 'axle' || id === 'wheel';
    const kind = bench.deeperGoal?.kind;
    if (kind === 'fit') return ['plank', 'axle', 'wheel'].includes(id);
    return kind === 'mirror' && (paints as readonly string[]).includes(id) && id !== 'rainbow';
  }

  function draw() {
    const free = bench.free;
    const t = bench.toy;
    mode.ariaLabel = free ? 'Guided play' : 'Free play';
    mode.textContent = free ? '📋' : '🌈';
    const want = bench.wantPart;
    card.textContent = free ? '' : bench.ready ? '🛝' : want ? partIcons[want] : (cards[bench.cue] ?? partIcons.wheel);
    card.classList.toggle('empty', free);
    paintToy(toyCanvas, t);
    toyButton.ariaLabel = toyName(t);
    for (const [id, b] of tools) {
      b.hidden = !shows(id);
      b.ariaPressed = String(id === paint);
    }
    const seated = takes(t.body, 'riders') && (free || bench.deeperGoal?.kind === 'balance');
    t.riders.forEach((n, i) => {
      const b = seats.get(sides[i])!;
      b.hidden = !seated;
      b.textContent = n ? riderIcons.slice(0, n).join('') : '🪑';
      b.ariaLabel = sides[i] + ' seat ' + n;
    });
    apart.hidden = !free;
    stripeRow.hidden = !(takes(t.body, 'stripes') && (free || bench.deeperGoal?.kind === 'mirror'));
    stripeSlots.forEach((slot, i) => {
      const s = t.stripes[i];
      slot.style.background = s ? (s === 'rainbow' ? `linear-gradient(${rainbow.join(', ')})` : colours[s]) : '';
      slot.ariaLabel = 'Stripe ' + (i + 1) + (s ? ' ' + s : '');
    });
    const glow = new Set(hints());
    for (const b of [...tools.values(), ...seats.values(), ...stripeSlots, ramp]) b.classList.toggle('hint', glow.has(b));
    shelf.replaceChildren(...[...bench.shelf].reverse().map((toy, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = SIZE;
      c.role = 'listitem';
      c.ariaLabel = toyName(toy);
      if (i === 0 && justRolled && !calm) c.classList.add('glow');
      paintToy(c, toy);
      return c;
    }));
    justRolled = false;
  }

  function prompt() { say(bench.cue); }
  function later(ms: number, then: () => void) { timers.push(window.setTimeout(then, ms)); }
  function quiet() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  function save() { progress.setToymaker(bench.save()); }

  function act(result: Result) {
    if (cheering) return;
    quiet();
    if (result === 'wrong' && bench.wantPart) missed = true;
    if (result === 'good') missed = false;
    draw();
    if (result === 'wrong') return bench.free ? (bench.toy.body ? undefined : say('start')) : prompt();
    sound.play(result === 'good' ? Tones.sparkle : Tones.tap);
    if (!bench.free) prompt();
  }

  function addPart(p: Part) {
    act(bench.add(p));
  }

  function usePaint(p: Paint | undefined, at?: number) {
    if (!p) return;
    paint = p;
    act(bench.paint(p, at));
    // In a lesson each paint is picked afresh, so tapping the glowing stripe alone paints what the mirror wants.
    if (!bench.free) {
      paint = undefined;
      draw();
    }
  }

  ramp.onclick = () => {
    if (cheering) return;
    quiet();
    const t = bench.toy;
    const result = bench.roll();
    if (result === 'wrong') {
      draw();
      if (!bench.free) return prompt();
      return say(!t.body ? 'start' : 'nowheels');
    }
    sound.play(Tones.sparkle);
    if (!calm) toyButton.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '60% 30%', rotate: t.body === 'top' ? '720deg' : '12deg', opacity: 0 }], { duration: 900 });
    justRolled = true;
    missed = false;
    save();
    paint = undefined;
    if (bench.finished) {
      say(bench.level === 0 ? 'light' : 'deeper');
      const wrap = () => {
        cheering = undefined;
        bench.next();
        save();
        draw();
        prompt();
      };
      cheering = wrap;
      later(CHEER_MS, wrap);
    } else {
      say('rolled');
      if (!bench.free) later(ROLLED_MS, prompt);
    }
    draw();
  };
  toyButton.onclick = () => {
    if (cheering) return;
    if (!calm) toyButton.animate([{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '4deg' }, { rotate: '0deg' }], { duration: 360 });
    if (bench.takeApart()) {
      sound.play(Tones.pop);
      say('apart');
      paint = undefined;
      draw();
    } else if (!bench.free) prompt();
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = bench.free;
    cheering?.();
    quiet();
    if (bench.free === wasFree) bench.switchMode();
    paint = undefined;
    missed = false;
    draw();
    prompt();
  };
  card.onclick = prompt;
  help.onclick = () => {
    say(bench.free ? 'free' : 'help');
    // Asking for help counts as a miss: the asked part may glow now.
    if (bench.wantPart) {
      missed = true;
      draw();
    }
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
  document.body.append(dialog);
  dialog.showModal();
  draw();
  prompt();
  return () => dialog.close();
}
