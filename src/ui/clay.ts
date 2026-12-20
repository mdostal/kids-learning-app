import { lineGroup } from '../content';
import { ClayHut, extras, glazes, inFamily, potName, shapers, stamps, takes, RIM, type Extra, type Form, type Glaze, type Pot, type Result, type Shaper, type Stamp } from '../core/lantern/clay';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import './clay.css';

const SIZE = 400;
const shaperIcons: Record<Shaper, string> = { tall: '⬆️', wide: '↔️', round: '⚪', flat: '➖', snail: '🐌' };
const extraIcons: Record<Extra, string> = { handle: '➰', spout: '🫖' };
const stampIcons: Record<Stamp, string> = { leaf: '🍃', flower: '🌸', shell: '🐚', star: '⭐' };
const colours: Record<Exclude<Glaze, 'rainbow'>, string> = {
  red: '#e0473f', orange: '#f08a2c', yellow: '#f3cf3b', green: '#58b35a', teal: '#2fb3a6',
  blue: '#3f8fe0', navy: '#2e4a9a', purple: '#9a5cc8', pink: '#f08ab8',
};
const rainbow = ['#e0473f', '#f08a2c', '#f3cf3b', '#58b35a', '#3f8fe0', '#9a5cc8'];
const CLAY = '#c98a5e';
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 6000;
/** "Out of the kiln" is said before the next cue. */
const FIRED_MS = 3500;

interface Body {
  path: Path2D;
  /** Where the rim stamps sit: a row from x0 to x1 at height y. */
  band?: { x0: number; x1: number; y: number };
  /** The body's sides and middle, for the handle and spout. */
  left: number;
  right: number;
  mid: number;
}

function body(form: Form): Body {
  const path = new Path2D();
  switch (form) {
    case 'tall':
      path.roundRect(140, 60, 120, 290, 34);
      return { path, band: { x0: 148, x1: 252, y: 96 }, left: 140, right: 260, mid: 200 };
    case 'wide':
      path.moveTo(55, 205);
      path.lineTo(345, 205);
      path.quadraticCurveTo(335, 350, 200, 350);
      path.quadraticCurveTo(65, 350, 55, 205);
      path.closePath();
      return { path, band: { x0: 80, x1: 320, y: 232 }, left: 62, right: 338, mid: 260 };
    case 'round':
      path.rect(160, 112, 80, 40);
      path.ellipse(200, 245, 110, 105, 0, 0, Math.PI * 2);
      return { path, band: { x0: 108, x1: 292, y: 240 }, left: 90, right: 310, mid: 250 };
    case 'flat':
      path.ellipse(200, 315, 175, 38, 0, 0, Math.PI * 2);
      return { path, band: { x0: 50, x1: 350, y: 315 }, left: 25, right: 375, mid: 315 };
    case 'snail':
      path.roundRect(70, 312, 270, 40, 20);
      path.ellipse(232, 250, 82, 80, 0, 0, Math.PI * 2);
      path.ellipse(92, 300, 30, 30, 0, 0, Math.PI * 2);
      return { path, left: 62, right: 340, mid: 300 };
    default:
      path.ellipse(200, 300, 95, 58, 0, 0, Math.PI * 2);
      return { path, left: 105, right: 295, mid: 300 };
  }
}

function glazeFill(g: CanvasRenderingContext2D, glaze: Glaze | undefined): string | CanvasGradient {
  if (!glaze) return CLAY;
  if (glaze !== 'rainbow') return colours[glaze];
  const grad = g.createLinearGradient(0, 60, 0, 360);
  rainbow.forEach((c, i) => {
    grad.addColorStop(i / rainbow.length, c);
    grad.addColorStop((i + 1) / rainbow.length - 0.001, c);
  });
  return grad;
}

/** Paint a piece of pottery, with the silhouette to match drawn dashed behind it. */
export function paintPot(canvas: HTMLCanvasElement, pot: Pot | undefined, outline?: Pick<Pot, 'form' | 'handle' | 'spout'>) {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, SIZE, SIZE);
  if (outline) {
    g.save();
    g.setLineDash([18, 12]);
    g.lineWidth = 8;
    g.strokeStyle = '#fffdf3';
    shape(g, { ...outline, rim: [] }, false);
    g.restore();
  }
  if (pot) shape(g, pot, true);
}

function shape(g: CanvasRenderingContext2D, pot: Pick<Pot, 'form' | 'handle' | 'spout'> & Partial<Pot>, fill: boolean) {
  const b = body(pot.form);
  const paint = fill ? glazeFill(g, pot.glaze) : 'transparent';
  if (pot.handle && takes(pot.form, 'handle')) {
    g.beginPath();
    g.ellipse(b.right, b.mid - 20, 46, 62, 0, -Math.PI / 2, Math.PI / 2);
    g.lineWidth = fill ? 24 : 8;
    if (fill) g.strokeStyle = paint;
    g.stroke();
  }
  if (pot.spout && takes(pot.form, 'spout')) {
    const spout = new Path2D();
    spout.moveTo(b.left + 12, b.mid - 30);
    spout.lineTo(b.left - 62, b.mid - 100);
    spout.lineTo(b.left - 44, b.mid - 112);
    spout.lineTo(b.left + 20, b.mid + 20);
    spout.closePath();
    if (fill) {
      g.fillStyle = paint;
      g.fill(spout);
    } else g.stroke(spout);
  }
  if (!fill) {
    g.stroke(b.path);
    return;
  }
  g.fillStyle = paint;
  g.fill(b.path);
  // A soft shine down the left, then the rim's stamps.
  g.save();
  g.clip(b.path);
  g.fillStyle = '#ffffff40';
  g.fillRect(b.left + 18, 0, 22, SIZE);
  g.restore();
  g.lineWidth = 4;
  g.strokeStyle = '#7a4a2a80';
  g.stroke(b.path);
  if (pot.form === 'snail') {
    g.beginPath();
    for (let t = 0; t < Math.PI * 5; t += 0.2) {
      const r = 64 - t * 4;
      g.lineTo(232 + Math.cos(t) * r, 250 + Math.sin(t) * r);
    }
    g.stroke();
    g.font = '28px sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#3b2a1f';
    g.fillText('• •', 92, 300);
  }
  const band = b.band;
  if (band && pot.rim) {
    const step = (band.x1 - band.x0) / RIM;
    g.font = Math.round(step * 0.85) + 'px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    pot.rim.forEach((s, i) => {
      if (s) g.fillText(stampIcons[s], band.x0 + step * (i + 0.5), band.y);
    });
  }
}

export function openClayHut({ progress, lines, sound }: Services, resume: () => void) {
  const hut = new ClayHut(progress.clay);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'clay';
  dialog.ariaLabel = 'Riverbank Clay Hut';
  let stamp: Stamp | undefined;
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  /** The piece just out of the kiln glows on the shelf once. */
  let justFired = false;
  const cues = lineGroup('clay.');
  function say(key: string) {
    const id = 'clay.' + key;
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
  const cardPot = add('canvas', card);
  cardPot.width = cardPot.height = SIZE;
  const mode = control(bar, 'Free play', '');
  const help = control(bar, 'Help', '❓');
  const kiln = control(bar, 'Kiln', '🔥');
  const stage = add('div', dialog, 'stage');
  const wheel = add('div', stage, 'wheel');
  add('div', wheel, 'disc');
  const potButton = control(wheel, 'Clay', '');
  potButton.classList.add('pot');
  const potCanvas = add('canvas', potButton);
  potCanvas.width = potCanvas.height = SIZE;
  const shelf = add('div', stage, 'shelf');
  shelf.role = 'list';
  shelf.ariaLabel = 'Shelf';
  const rim = add('div', dialog, 'rim');
  const rimSlots = Array.from({ length: RIM }, (_, i) => {
    const slot = control(rim, 'Rim ' + (i + 1), '');
    slot.onclick = () => useStamp(stamp ?? hut.stampGoal?.stamp, i);
    return slot;
  });
  const rack = add('div', dialog, 'clay-rack');
  const tools = new Map<string, HTMLButtonElement>();
  for (const s of shapers) {
    const b = control(rack, s, shaperIcons[s]);
    b.onclick = () => act(hut.shape(s));
    tools.set(s, b);
  }
  for (const e of extras) {
    const b = control(rack, e, extraIcons[e]);
    b.onclick = () => act(hut.toggle(e));
    tools.set(e, b);
  }
  for (const gz of glazes) {
    const b = control(rack, gz + ' glaze', '');
    b.classList.add('glaze');
    b.style.background = gz === 'rainbow' ? `linear-gradient(${rainbow.join(', ')})` : colours[gz];
    b.onclick = () => act(hut.paint(gz));
    tools.set(gz, b);
  }
  for (const s of stamps) {
    const b = control(rack, s + ' stamp', stampIcons[s]);
    b.onclick = () => useStamp(s);
    tools.set(s, b);
  }
  const squish = control(rack, 'Squish', '✊');

  /** The buttons that do the next right thing in a lesson. */
  function hints(): HTMLElement[] {
    if (hut.free || cheering) return [];
    const phase = hut.phase;
    if (phase === 'fire') return [kiln];
    const goal = hut.shapeGoal;
    if (goal) {
      if (hut.pot.form !== goal.form) return [tools.get(goal.form)!];
      return extras.filter((e) => hut.pot[e] !== goal[e]).map((e) => tools.get(e)!);
    }
    const deeper = hut.glazeGoal!;
    if (phase === 'glaze') return glazes.filter((gz) => gz !== 'rainbow' && inFamily(gz, deeper.family)).map((gz) => tools.get(gz)!);
    const want = hut.stampGoal!;
    return [tools.get(want.stamp)!, rimSlots[want.at]];
  }

  function draw() {
    const free = hut.free;
    const phase = hut.phase;
    mode.ariaLabel = free ? 'Guided play' : 'Free play';
    mode.textContent = free ? '📋' : '🌈';
    paintPot(cardPot, undefined, hut.outline);
    card.classList.toggle('empty', !hut.outline);
    paintPot(potCanvas, hut.pot, hut.outline);
    potButton.ariaLabel = potName(hut.pot);
    // Show only the tools that can help now: a three-year-old should never face twenty buttons in a lesson.
    const deeper = hut.glazeGoal;
    for (const [id, b] of tools) {
      const isShape = (shapers as readonly string[]).includes(id) || (extras as readonly string[]).includes(id);
      const isGlaze = (glazes as readonly string[]).includes(id);
      b.hidden = free ? false : deeper ? (isShape || (isGlaze ? phase !== 'glaze' : phase !== 'stamp')) : !isShape;
      b.ariaPressed = String(id === stamp);
    }
    squish.hidden = !free;
    const rimOpen = takes(hut.pot.form, 'rim') && (free || phase === 'stamp');
    rim.hidden = !rimOpen;
    rimSlots.forEach((slot, i) => {
      const s = hut.pot.rim[i];
      slot.textContent = s ? stampIcons[s] : '';
      slot.ariaLabel = 'Rim ' + (i + 1) + (s ? ' ' + s : '');
    });
    const glow = new Set(hints());
    for (const b of [...tools.values(), ...rimSlots, kiln]) b.classList.toggle('hint', glow.has(b));
    shelf.replaceChildren(...[...hut.shelf].reverse().map((pot, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = SIZE;
      c.role = 'listitem';
      c.ariaLabel = potName(pot);
      if (i === 0 && justFired && !calm) c.classList.add('glow');
      paintPot(c, pot);
      return c;
    }));
    justFired = false;
  }

  function prompt() { say(hut.cue); }
  function later(ms: number, then: () => void) { timers.push(window.setTimeout(then, ms)); }
  function quiet() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  function save() { progress.setClay(hut.save()); }

  function act(result: Result) {
    if (cheering) return;
    quiet();
    draw();
    if (result === 'wrong') return hut.free ? say('lump') : prompt();
    sound.play(Tones.tap);
    if (!hut.free) prompt();
  }

  function useStamp(s: Stamp | undefined, at?: number) {
    if (!s) return;
    stamp = s;
    act(hut.stamp(s, at));
    // In a lesson each stamp is picked afresh, so tapping the glowing rim place alone stamps what the pattern wants.
    if (!hut.free) {
      stamp = undefined;
      draw();
    }
  }

  kiln.onclick = () => {
    if (cheering) return;
    quiet();
    const result = hut.fire();
    if (result === 'wrong') {
      draw();
      return hut.free ? say('lump') : prompt();
    }
    sound.play(Tones.sparkle);
    justFired = true;
    save();
    stamp = undefined;
    if (hut.finished) {
      say(hut.level === 0 ? 'light' : 'deeper');
      const wrap = () => {
        cheering = undefined;
        hut.next();
        save();
        draw();
        prompt();
      };
      cheering = wrap;
      later(CHEER_MS, wrap);
    } else {
      say('fired');
      if (!hut.free) later(FIRED_MS, prompt);
    }
    draw();
  };
  potButton.onclick = () => {
    if (cheering) return;
    if (!calm) potButton.animate([{ scale: '1 1' }, { scale: '1.12 0.85' }, { scale: '1 1' }], { duration: 360 });
    if (hut.squish()) {
      sound.play(Tones.pop);
      say('squish');
      draw();
    } else if (!hut.free) prompt();
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = hut.free;
    cheering?.();
    quiet();
    if (hut.free === wasFree) hut.switchMode();
    stamp = undefined;
    draw();
    prompt();
  };
  card.onclick = prompt;
  help.onclick = () => {
    say(hut.free ? 'free' : 'help');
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
  wheel.classList.toggle('still', calm);
  document.body.append(dialog);
  dialog.showModal();
  draw();
  prompt();
  return () => dialog.close();
}
