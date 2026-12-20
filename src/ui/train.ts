import { lineGroup } from '../content';
import { depot, edges, pieces, ride, TrainTable, type Dir, type Kind, type Piece, type Tile } from '../core/lantern/train';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { rackItem } from './studioRack';
import './train.css';

type Tool = Piece | 'rubber';
const icons: Record<Tool, string> = {
  straight: '', curve: '', bridge: '', tunnel: '', chime: '', switch: '', cottage: '', rubber: '🧽',
};
const stopIcons: Partial<Record<Kind, string>> = { bakery: '🥐', cabin: '📚', shore: '🐚', cottage: '🏡', chime: '🔔' };
const riders = ['🧸', '🐰', '🦊', '🐻'];
const STEP_MS = 450;
/** The longest spoken celebration, so the next cue never cuts it short. */
const CHEER_MS = 7000;

// Wooden tiles, painted flat: ground, a bridge or hill under the rails, then grooved track and a picture.
const SIZE = 120;
const mid: Record<Dir, [number, number]> = { n: [60, 0], e: [120, 60], s: [60, 120], w: [0, 60] };
const grounds = { grass: '#a7d47e', river: '#6cbbe8', hill: '#86b35e' };

function rail(g: CanvasRenderingContext2D, a: Dir, b: Dir, dim = false) {
  const path = () => {
    g.beginPath();
    g.moveTo(...mid[a]);
    g.quadraticCurveTo(60, 60, ...mid[b]);
  };
  g.lineCap = 'butt';
  for (const [w, c] of [[46, dim ? '#d8c3a2' : '#e2ab6c'], [30, dim ? '#c3a983' : '#b9783f'], [14, dim ? '#d8c3a2' : '#e2ab6c']] as const) {
    path();
    g.lineWidth = w;
    g.strokeStyle = c;
    g.stroke();
  }
}

function stub(g: CanvasRenderingContext2D, d: Dir) {
  const [x, y] = mid[d];
  for (const [w, c] of [[46, '#e2ab6c'], [30, '#b9783f'], [14, '#e2ab6c']] as const) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(60, 60);
    g.lineWidth = w;
    g.strokeStyle = c;
    g.stroke();
  }
}

export function paintTile(canvas: HTMLCanvasElement, tile: Tile | null, ground: keyof typeof grounds) {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, SIZE, SIZE);
  g.fillStyle = grounds[ground];
  g.fillRect(0, 0, SIZE, SIZE);
  if (ground === 'hill') {
    g.fillStyle = '#5f9443';
    g.beginPath();
    g.ellipse(60, 92, 58, 70, 0, Math.PI, 0);
    g.fill();
  }
  if (!tile) return;
  const e = edges(tile);
  if (tile.kind === 'bridge') {
    // Stone arch planks under the rails, with a rail each side.
    const across = e[0] === 'n' || e[0] === 's';
    g.fillStyle = '#9a8b7b';
    if (across) g.fillRect(28, 0, 64, SIZE); else g.fillRect(0, 28, SIZE, 64);
    g.fillStyle = '#6f6153';
    if (across) { g.fillRect(22, 0, 8, SIZE); g.fillRect(90, 0, 8, SIZE); } else { g.fillRect(0, 22, SIZE, 8); g.fillRect(0, 90, SIZE, 8); }
  }
  if (tile.kind === 'switch') {
    const [trunk, ahead, side] = e;
    rail(g, trunk, tile.to ? ahead : side, true);
    rail(g, trunk, tile.to ? side : ahead);
    // A red lever on the side the train will go.
    const [x, y] = mid[tile.to ? side : ahead];
    g.fillStyle = '#e0473f';
    g.beginPath();
    g.arc((x + 60) / 2, (y + 60) / 2, 13, 0, Math.PI * 2);
    g.fill();
  } else if (e.length === 2) rail(g, e[0], e[1]);
  else if (e.length === 1) stub(g, e[0]);
  if (tile.kind === 'tunnel') {
    // The hill over the middle of the rails, dark mouths at both ends.
    g.fillStyle = '#4f7f37';
    g.beginPath();
    g.arc(60, 60, 40, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2b3b24';
    for (const d of e) {
      const [x, y] = mid[d];
      g.beginPath();
      g.arc((x + 60 * 2) / 3, (y + 60 * 2) / 3, 16, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (tile.kind === 'buffer') {
    g.fillStyle = '#d64545';
    const across = e[0] === 'w' || e[0] === 'e';
    if (across) g.fillRect(56, 26, 18, 68); else g.fillRect(26, 56, 68, 18);
  }
  const icon = stopIcons[tile.kind];
  if (icon) {
    g.font = (tile.kind === 'chime' ? 44 : 64) + 'px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(icon, 60, 64);
  }
}

export function openTrainTable({ progress, lines, sound }: Services, resume: () => void) {
  const game = new TrainTable(progress.train);
  const calm = progress.child.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'train';
  dialog.ariaLabel = 'Meadow Overlook Train Table';
  let selected: Tool | undefined;
  let demo: Animation | undefined;
  let trip: Animation | undefined;
  let onTable = false;
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  let aboard = 0;
  const cues = lineGroup('train.');
  function say(key: string) {
    const id = 'train.' + key;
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
  const whistle = control(bar, 'Whistle', '🚂');
  const rider = control(bar, 'Passenger', '🧸');
  const clear = control(bar, 'Clear', '🧹');
  const stage = add('div', dialog, 'stage');
  const track = add('div', stage, 'track');
  const engine = add('span', track, 'engine');
  let cells: { button: HTMLButtonElement; canvas: HTMLCanvasElement }[] = [];
  const rack = add('div', dialog, 'train-rack');
  const choices = new Map<Tool, HTMLButtonElement>();
  for (const tool of [...pieces, 'rubber'] as const) {
    const button = control(rack, tool, icons[tool]);
    if (tool !== 'rubber') {
      const canvas = add('canvas', button);
      canvas.width = canvas.height = SIZE;
      paintTile(canvas, { kind: tool, rot: 0 }, 'grass');
    }
    choices.set(tool, button);
  }
  // The rack's drop targets are the current table's squares, so rebuild them with the table.
  function rebuild() {
    const board = game.board;
    for (const c of cells) c.button.remove();
    track.style.setProperty('--cols', String(board.cols));
    track.style.setProperty('--rows', String(board.rows));
    cells = board.tiles.map((_, i) => {
      const button = document.createElement('button');
      button.className = 'cell';
      const canvas = add('canvas', button);
      canvas.width = canvas.height = SIZE;
      button.onclick = () => tap(i);
      track.insertBefore(button, engine);
      return { button, canvas };
    });
    const targets = cells.map(c => c.button);
    for (const [tool, button] of choices) {
      rackItem(button, targets, () => {
        selected = tool;
        draw();
      }, i => use(tool, i));
    }
  }
  function draw() {
    demo?.cancel();
    const board = game.board;
    if (cells.length !== board.tiles.length) rebuild();
    mode.ariaLabel = game.free ? 'Guided play' : 'Free play';
    mode.textContent = game.free ? '📋' : '🌈';
    clear.hidden = rider.hidden = choices.get('rubber')!.hidden = !game.free;
    const goal = game.goal;
    card.textContent = goal ? (goal.kind === 'flip' ? '🔀' : '') : game.free ? '🌈' : '🚂';
    card.querySelector('canvas')?.remove();
    if (goal && goal.kind !== 'flip') {
      const c = add('canvas', card);
      c.width = c.height = SIZE;
      paintTile(c, { kind: goal.kind, rot: 0 }, 'grass');
    }
    for (const [tool, button] of choices) {
      button.classList.toggle('hint', tool === goal?.kind);
      button.ariaPressed = String(tool === selected);
    }
    board.tiles.forEach((tile, i) => {
      const { button, canvas } = cells[i];
      paintTile(canvas, tile, board.ground[i]);
      button.ariaLabel = (tile ? tile.kind : board.ground[i]) + ' ' + (i % board.cols + 1) + ' ' + (Math.floor(i / board.cols) + 1);
      button.classList.toggle('hint', goal?.at === i);
    });
    engine.textContent = '🚂' + riders.slice(0, aboard).join('');
    engine.hidden = !onTable;
  }
  function prompt() { say(game.lesson?.cue ?? 'free'); }
  function save() { progress.setTrain(game.save()); }
  function tap(i: number) {
    const tile = game.board.tiles[i];
    if (tile?.kind === 'switch' && selected !== 'switch' && selected !== 'rubber') return turnSwitch(i);
    const tool = selected ?? (game.goal?.kind !== 'flip' ? game.goal?.kind : undefined);
    if (tool) use(tool, i);
    else if (!game.free) prompt();
  }
  function turnSwitch(i: number) {
    if (cheering) return;
    if (!game.flip(i)) return prompt();
    sound.play(Tones.tap);
    draw();
    if (game.free) { save(); say('flip'); } else if (!finish()) prompt();
  }
  function use(tool: Tool, i: number) {
    if (cheering) return;
    if (tool === 'rubber') {
      if (game.lift(i)) { save(); draw(); say('lift'); }
      return;
    }
    const placed = game.place(tool, i);
    if (!game.free) selected = undefined;
    draw();
    if (placed === 'wrong') return prompt();
    sound.play(Tones.tap);
    if (game.free) return save();
    if (!finish()) prompt();
  }
  /** Run the train along the track, then call `done`. Returns how long the trip lasts. */
  function run(done?: () => void): number {
    stop();
    const board = game.board;
    const start = depot(board);
    if (start === undefined) { say('empty'); return 0; }
    const { path, loop } = ride(board, start);
    sound.play(Tones.toot);
    const centre = (i: number) => ({
      left: ((i % board.cols) + 0.5) / board.cols * 100 + '%',
      top: (Math.floor(i / board.cols) + 0.5) / board.rows * 100 + '%',
    });
    const end = centre(path.at(-1)!);
    engine.style.left = end.left;
    engine.style.top = end.top;
    const ms = calm ? 0 : path.length * STEP_MS;
    onTable = true;
    trip = calm ? undefined : engine.animate(path.map(centre), { duration: ms, easing: 'linear' });
    path.forEach((at, n) => {
      if (board.tiles[at]?.kind === 'chime') timers.push(window.setTimeout(() => sound.play(Tones.chime), calm ? 0 : n * STEP_MS));
    });
    const last = board.tiles[path.at(-1)!]?.kind;
    const stuck = !loop && last !== 'shore' && last !== 'buffer' && last !== 'bakery';
    timers.push(window.setTimeout(() => {
      if (done) done();
      else if (stuck) say('stuck');
    }, ms));
    draw();
    return ms;
  }
  function stop() {
    trip?.cancel();
    trip = undefined;
    onTable = false;
    for (const t of timers) clearTimeout(t);
    timers = [];
  }
  /** A finished lesson: the train runs the route, then the next level (or free play) begins. */
  function finish(): boolean {
    if (!game.finished) return false;
    say(game.level === 0 ? 'loop' : 'route');
    const wrap = () => {
      cheering = undefined;
      game.next();
      save();
      stop();
      draw();
      prompt();
    };
    const ms = run();
    cheering = wrap;
    timers.push(window.setTimeout(wrap, Math.max(ms, CHEER_MS)));
    return true;
  }
  whistle.onclick = () => {
    if (cheering) return;
    say('whistle');
    run();
  };
  rider.onclick = () => {
    aboard = (aboard + 1) % (riders.length + 1);
    draw();
    if (aboard) say('rider');
  };
  mode.onclick = () => {
    // Mid-celebration the lesson ends first; when that already opened free play, stay there.
    const wasFree = game.free;
    cheering?.();
    stop();
    if (game.free === wasFree) game.toggle();
    selected = undefined;
    draw();
    prompt();
  };
  clear.onclick = () => {
    stop();
    game.clear();
    save();
    draw();
    say('clear');
  };
  card.onclick = prompt;
  help.onclick = () => {
    const goal = game.goal;
    say('help');
    if (!goal) return;
    if (goal.kind !== 'flip') selected = goal.kind;
    draw();
    if (calm || goal.kind === 'flip') return;
    const from = choices.get(goal.kind)!;
    const a = from.getBoundingClientRect();
    const b = cells[goal.at].button.getBoundingClientRect();
    const x = b.x + b.width / 2 - a.x - a.width / 2;
    const y = b.y + b.height / 2 - a.y - a.height / 2;
    demo = from.animate([{ translate: '0 0' }, { translate: x + 'px ' + y + 'px' }], { duration: 1450, iterations: 2 });
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    // Leaving mid-celebration still counts the finished lesson.
    cheering?.();
    stop();
    demo?.cancel();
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
