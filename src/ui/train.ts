import { lineGroup } from '../content';
import { edges, isTrack, journey, pieces, TrainTable, type Dir, type Kind, type Piece, type Tile } from '../core/lantern/train';
import { Tones } from '../core/sound';
import type { Services } from '../services';
import { add, markStudio, rackItem } from './studioRack';
import './train.css';
import { pageRect } from './stayWide';

type Tool = Piece | 'rubber';
const stopIcons: Partial<Record<Kind, string>> = { bakery: '🥐', cabin: '📚', shore: '🐚', cottage: '🏡', chime: '🔔' };
const riders = ['🧸', '🐰', '🦊', '🐻'];
const STEP_MS = 450;
/** The finished track is shown at least this long, whatever the ride and the celebration line take. */
const QUIET_CHEER_MS = 3000;
/** A celebration line whose end is never reported (some device voices) still lets the game go on. The longest line is 7.9 s. */
const CHEER_MAX_MS = 10000;
/** The "train stopped" line waits for the line being spoken, but not for ever. */
const STUCK_WAIT_MS = 4000;
/** A second tap this soon on the square just laid is the tail of a double tap, not a wish to turn. */
const DOUBLE_TAP_MS = 600;
/**
 * Now, on the clock the page stamps its events by: a double tap is timed by when the finger came, not by
 * when a busy page got round to it (found 12-28: two taps 530 ms apart were heard 620 ms apart).
 */
const eventNow = (): number => new Event('now').timeStamp;
/** How long the turn mark stays on a piece. */
const TURN_MARK_MS = 4000;
/** How long Clear offers to bring the table back. */
const UNDO_MS = 8000;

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

/**
 * A round arrow on a cream disc, centred at (x, y): clockwise it is the turn mark on a piece's
 * corner ("tap me and I turn"), the other way round it is the undo picture. Drawn here so it
 * costs no download.
 */
export function paintArrow(canvas: HTMLCanvasElement, x: number, y: number, r: number, clockwise = true) {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.save();
  g.translate(x, y);
  if (!clockwise) g.scale(-1, 1);
  g.fillStyle = '#fff9e9';
  g.strokeStyle = '#8a5a35';
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.arc(0, 0, r * 0.94, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // Most of a circle, ending in an arrow head that points the way round.
  const from = -Math.PI * 0.4, to = Math.PI * 1.05, arc = r * 0.5;
  g.strokeStyle = g.fillStyle = '#c2452d';
  g.lineWidth = r * 0.22;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(0, 0, arc, from, to);
  g.stroke();
  const px = Math.cos(to) * arc, py = Math.sin(to) * arc;
  const tx = -Math.sin(to), ty = Math.cos(to);
  g.beginPath();
  g.moveTo(px + tx * r * 0.46, py + ty * r * 0.46);
  g.lineTo(px + Math.cos(to) * r * 0.36, py + Math.sin(to) * r * 0.36);
  g.lineTo(px - Math.cos(to) * r * 0.36, py - Math.sin(to) * r * 0.36);
  g.closePath();
  g.fill();
  g.restore();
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
  dialog.classList.toggle('calm', calm);
  dialog.ariaLabel = 'Meadow Overlook Train Table';
  /** Free play always has a piece in hand, so the first tap on the table lays track. */
  let selected: Tool | undefined = game.free ? 'straight' : undefined;
  let demo: Animation | undefined;
  let trip: Animation | undefined;
  let onTable = false;
  let riding = false;
  let timers: number[] = [];
  let cheering: (() => void) | undefined;
  let aboard = 0;
  /** The square just laid, for the double-tap guard (`time` on the events' clock, eventNow). */
  let just: { at: number; time: number } | undefined;
  /** The square that shows the turn mark: a tap on it turns the piece. */
  let marked: number | undefined;
  let markTimer = 0;
  /** The table Clear swept, while the button offers to bring it back. Building on the clean table keeps the offer. */
  let swept: { tiles: (Tile | null)[]; timer: number } | undefined;
  let sweptAt = -Infinity;
  /** The ride the train is on, or stands at the end of (for tell()). */
  let rode: { path: number[]; loop: boolean; loose: boolean } | undefined;

  // Speech -------------------------------------------------------------------
  const cues = lineGroup('train.');
  /** Lines of small actions already heard in this opening of the table. */
  const heard = new Set<string>();
  let waiting: { next: () => void; timer: number } | undefined;
  function hush() {
    if (waiting) clearTimeout(waiting.timer);
    waiting = undefined;
  }
  function say(key: string): boolean {
    hush();
    const id = 'train.' + key;
    return cues.includes(id) && !!lines.say(id);
  }
  /**
   * A small action's line is said once in an opening of the table; after that the action has only
   * its tone. It never cuts a line that is being spoken: then it waits for a later tap. A line that
   * could not be said (the sound is off) is not counted as heard.
   */
  function once(key: string): boolean {
    if (heard.has(key) || lines.speaking) return false;
    const said = say(key);
    if (said) heard.add(key);
    return said;
  }
  /** Run `next` when the line being spoken has ended (now, when nothing is), or after `capMs` at the latest. */
  function whenQuiet(next: () => void, capMs: number) {
    hush();
    if (!lines.speaking) return next();
    const w = { next, timer: window.setTimeout(() => fire(w), capMs) };
    waiting = w;
  }
  function fire(w: { next: () => void }) {
    if (waiting !== w) return;
    hush();
    w.next();
  }
  const offSpeak = lines.onSpeak((_, speaking) => {
    const w = waiting;
    if (speaking || !w) return;
    // On the next tick: a line stopped to make way for another is not the end of speech.
    window.setTimeout(() => { if (!lines.speaking) fire(w); }, 0);
  });

  // The screen ---------------------------------------------------------------
  /** A top-bar button: a picture, and under it a short word for grown-ups. Nothing depends on reading it. */
  function control(name: string) {
    const el = add('button', bar);
    add('span', el, 'pic');
    add('span', el, 'word').ariaHidden = 'true';
    return face(el, name, '');
  }
  function face(el: HTMLButtonElement, name: string, picture: string | HTMLCanvasElement) {
    el.ariaLabel = name;
    el.querySelector('.pic')!.replaceChildren(picture);
    el.querySelector('.word')!.textContent = name;
    markStudio(el, { pic: typeof picture === 'string' ? picture : picture.dataset.pic });
    return el;
  }
  /** A drawn picture. `name` says what it shows, for the tools only (a tool cannot see a drawing). */
  function picture(paint: (c: HTMLCanvasElement) => void, name: string) {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    paint(c);
    markStudio(c, { pic: name });
    return c;
  }
  const bar = add('header', dialog);
  const back = face(control('Back'), 'Back', '↩️');
  const card = control('Again');
  const mode = control('Build');
  const help = face(control('Help'), 'Help', '❓');
  const whistle = face(control('Go'), 'Go', '🚂');
  const rider = face(control('Friend'), 'Friend', '🧸');
  const clear = control('Clear');
  const stage = add('div', dialog, 'stage');
  const track = add('div', stage, 'track');
  const engine = add('span', track, 'engine');
  let cells: { button: HTMLButtonElement; canvas: HTMLCanvasElement }[] = [];
  const rack = add('div', dialog, 'train-rack');
  const choices = new Map<Tool, HTMLButtonElement>();
  for (const tool of [...pieces, 'rubber'] as const) {
    const button = add('button', rack);
    button.ariaLabel = tool;
    if (tool === 'rubber') button.textContent = '🧽';
    else button.append(picture(c => paintTile(c, { kind: tool, rot: 0 }, 'grass'), 'piece ' + tool));
    markStudio(button, { pic: tool === 'rubber' ? '🧽' : 'piece ' + tool });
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
      button.onclick = e => tap(i, e.timeStamp);
      track.insertBefore(button, engine);
      return { button, canvas };
    });
    const targets = cells.map(c => c.button);
    for (const [tool, button] of choices) {
      rackItem(button, targets, () => {
        selected = tool;
        // A new piece in hand is a new wish: the next tap on the table lays or rubs out, it does not turn.
        mark();
        just = undefined;
        draw();
      }, i => use(tool, i));
    }
  }
  function draw() {
    demo?.cancel();
    const board = game.board;
    if (cells.length !== board.tiles.length) rebuild();
    // The mode button shows where it leads: a piece of track to the free table, a clipboard to the lessons.
    if (game.free) face(mode, 'Lessons', '📋');
    else face(mode, 'Build', picture(c => paintTile(c, { kind: 'curve', rot: 1 }, 'grass'), 'piece curve'));
    if (swept) face(clear, 'Undo', picture(c => paintArrow(c, SIZE / 2, SIZE / 2, SIZE / 2, false), 'arrow back'));
    else face(clear, 'Clear', '🧹');
    clear.classList.toggle('undo', !!swept);
    clear.hidden = rider.hidden = choices.get('rubber')!.hidden = !game.free;
    const goal = game.goal;
    // "Say it again": a speaker in free play, the piece the lesson wants in a lesson.
    if (goal && goal.kind !== 'flip') {
      const kind = goal.kind;
      face(card, 'Again', picture(c => paintTile(c, { kind, rot: 0 }, 'grass'), 'piece ' + kind));
    } else face(card, 'Again', goal ? '🔀' : game.free ? '🔊' : '🚂');
    for (const [tool, button] of choices) {
      button.classList.toggle('hint', tool === goal?.kind);
      button.ariaPressed = String(tool === selected);
    }
    board.tiles.forEach((tile, i) => {
      const { button, canvas } = cells[i];
      const turns = !!tile && marked === i;
      paintTile(canvas, tile, board.ground[i]);
      if (turns) paintArrow(canvas, SIZE - 30, 30, 26);
      button.ariaLabel = (tile ? tile.kind : board.ground[i]) + ' ' + (i % board.cols + 1) + ' ' + (Math.floor(i / board.cols) + 1);
      button.classList.toggle('hint', goal?.at === i);
      button.classList.toggle('turn', turns);
      button.dataset.rot = tile ? String(tile.rot) : '';
      if (navigator.webdriver) markStudio(button, { kind: tile?.kind ?? '', ground: board.ground[i], to: tile?.kind === 'switch' ? tile.to ?? 0 : undefined, mark: turns ? 'turn' : '' });
    });
    engine.textContent = '🚂' + riders.slice(0, aboard).join('');
    engine.hidden = !onTable;
    tell();
  }
  /** For the tools only: the table's state on the dialog (docs/dev.md "The table check"). */
  function tell() {
    if (!navigator.webdriver) return;
    markStudio(dialog, {
      mode: game.free ? 'free' : 'lesson',
      level: game.free ? undefined : game.level + 1,
      step: game.free ? undefined : game.step,
      tool: selected ?? '',
      busy: cheering ? 'cheer' : '',
      undo: swept ? 1 : 0,
      riders: aboard,
      train: !onTable ? 'hidden' : riding ? 'running' : 'standing',
      trainAt: onTable && !riding ? rode?.path.at(-1) : undefined,
      ride: riding ? 'running' : onTable ? 'stopped' : 'idle',
      ridePath: rode?.path.join(' '),
      rideLoop: rode ? Number(rode.loop) : undefined,
      rideLoose: rode ? Number(rode.loose) : undefined,
    });
  }
  function prompt() { say(game.lesson?.cue ?? 'free'); }
  function save() { progress.setTrain(game.save()); }
  /** Show the turn mark on a square for a few seconds (no square: take it away). */
  function mark(i?: number) {
    clearTimeout(markTimer);
    marked = i;
    if (i !== undefined) markTimer = window.setTimeout(() => { marked = undefined; draw(); }, TURN_MARK_MS);
  }
  /** Clear no longer offers the old table back: its time is up, or she left the free table. */
  function forget() {
    if (swept) clearTimeout(swept.timer);
    swept = undefined;
  }
  function tap(i: number, time: number) {
    // The lock after a finished lesson: no tap acts, and none starts a line over the celebration.
    if (cheering) return;
    if (just?.at === i && time - just.time < DOUBLE_TAP_MS) return;
    const tile = game.board.tiles[i];
    if (game.free && tile && marked === i && selected !== 'rubber') return turn(i);
    if (tile?.kind === 'switch' && selected !== 'switch' && selected !== 'rubber') return turnSwitch(i);
    const tool = selected ?? (game.goal?.kind !== 'flip' ? game.goal?.kind : undefined);
    if (tool) use(tool, i, time);
    else if (!game.free) prompt();
  }
  function turn(i: number) {
    if (!game.turn(i)) return;
    mark(i);
    save();
    draw();
    sound.play(Tones.bead);
  }
  function turnSwitch(i: number) {
    if (cheering) return;
    if (!game.flip(i)) return prompt();
    // Click clack: the switch has its sound, not a sentence.
    sound.play(Tones.crabClick);
    draw();
    if (game.free) save(); else if (!finish()) prompt();
  }
  function use(tool: Tool, i: number, time = eventNow()) {
    if (cheering) return;
    if (tool === 'rubber') {
      if (!game.lift(i)) return;
      mark();
      save();
      draw();
      sound.play(Tones.pop);
      return;
    }
    const placed = game.place(tool, i);
    if (!game.free) selected = undefined;
    if (placed !== 'wrong') {
      just = placed === 'laid' ? { at: i, time } : undefined;
      // A cottage looks the same every way round, so it gets no turn mark.
      mark(game.free && isTrack(tool) ? i : undefined);
    }
    draw();
    if (placed === 'wrong') return prompt();
    sound.play(placed === 'turned' ? Tones.bead : Tones.tap);
    if (game.free) return save();
    if (!finish()) prompt();
  }
  /**
   * Run the train along the track. Returns how long the trip lasts. With `announce` (the engine
   * button) the first whistle of a visit is the spoken "Toot toot!"; every other is the tone alone.
   */
  function run(announce = false): number {
    stop();
    const board = game.board;
    const route = journey(board);
    if (!route) {
      if (!announce || !once('empty')) sound.play(Tones.oops);
      // The engine of an earlier ride does not stay on a table she has since emptied.
      draw();
      return 0;
    }
    if (!announce || !once('whistle')) sound.play(Tones.toot);
    const { path, loop } = route;
    const centre = (i: number) => ({
      left: ((i % board.cols) + 0.5) / board.cols * 100 + '%',
      top: (Math.floor(i / board.cols) + 0.5) / board.rows * 100 + '%',
    });
    const end = centre(path.at(-1)!);
    engine.style.left = end.left;
    engine.style.top = end.top;
    engine.dataset.path = path.join(' ');
    const ms = calm ? 0 : path.length * STEP_MS;
    onTable = riding = true;
    trip = calm ? undefined : engine.animate(path.map(centre), { duration: ms, easing: 'linear' });
    path.forEach((at, n) => {
      if (board.tiles[at]?.kind === 'chime') timers.push(window.setTimeout(() => sound.play(Tones.chime), calm ? 0 : n * STEP_MS));
    });
    const last = board.tiles[path.at(-1)!]?.kind;
    const stuck = !loop && last !== 'shore' && last !== 'buffer' && last !== 'bakery';
    rode = { path, loop, loose: stuck };
    timers.push(window.setTimeout(() => {
      riding = false;
      tell();
      // Never over the line being spoken (the first "Toot toot!" of a short ride).
      if (stuck && !heard.has('stuck')) whenQuiet(() => once('stuck'), STUCK_WAIT_MS);
    }, ms));
    draw();
    return ms;
  }
  function stop() {
    trip?.cancel();
    trip = undefined;
    onTable = riding = false;
    rode = undefined;
    for (const t of timers) clearTimeout(t);
    timers = [];
    hush();
  }
  /** A finished lesson: the train runs the route, then the next level (or free play) begins. */
  function finish(): boolean {
    if (!game.finished) return false;
    say(game.level === 0 ? 'loop' : 'route');
    let ridden = false, told = false;
    const wrap = () => {
      if (cheering !== wrap) return;
      cheering = undefined;
      game.next();
      save();
      stop();
      selected = game.free ? 'straight' : undefined;
      just = undefined;
      draw();
      prompt();
    };
    // The table stays locked until the ride is over and the celebration line has ended, and for
    // three seconds at least: a voice that ends at once must not skip the celebration.
    const settle = () => { if (ridden && told) wrap(); };
    const ms = run();
    cheering = wrap;
    tell();
    whenQuiet(() => { told = true; settle(); }, CHEER_MAX_MS);
    timers.push(window.setTimeout(() => { ridden = true; settle(); }, Math.max(ms, QUIET_CHEER_MS)));
    timers.push(window.setTimeout(wrap, CHEER_MAX_MS));
    return true;
  }
  whistle.onclick = () => {
    if (cheering) return;
    // A ride under way is not started again: the whistle only blows.
    if (riding) return void sound.play(Tones.toot);
    run(true);
  };
  rider.onclick = () => {
    aboard = (aboard + 1) % (riders.length + 1);
    draw();
    if (!aboard) sound.play(Tones.tap);
    else if (!once('rider')) sound.play(Tones.giggle);
  };
  mode.onclick = () => {
    if (cheering) return;
    stop();
    forget();
    mark();
    just = undefined;
    game.toggle();
    selected = game.free ? 'straight' : undefined;
    draw();
    prompt();
  };
  clear.onclick = e => {
    // The second tap of a double tap must not undo the sweep (or sweep again after an undo).
    if (e.timeStamp - sweptAt < DOUBLE_TAP_MS) return;
    sweptAt = e.timeStamp;
    stop();
    mark();
    if (swept) {
      // The old table comes back; what she laid since stays where the old table had an empty square.
      game.restore(swept.tiles);
      forget();
      save();
      draw();
      sound.play(Tones.pick);
      return;
    }
    const tiles = game.clear();
    save();
    if (tiles.some(Boolean)) swept = { tiles, timer: window.setTimeout(() => { forget(); draw(); }, UNDO_MS) };
    draw();
    if (!once('clear')) sound.play(Tones.whoosh);
  };
  card.onclick = () => { if (!cheering) prompt(); };
  help.onclick = () => {
    if (cheering) return;
    const goal = game.goal;
    say('help');
    if (!goal) return;
    if (goal.kind !== 'flip') selected = goal.kind;
    draw();
    if (calm || goal.kind === 'flip') return;
    const from = choices.get(goal.kind)!;
    const a = pageRect(from);
    const b = pageRect(cells[goal.at].button);
    const x = b.x + b.width / 2 - a.x - a.width / 2;
    const y = b.y + b.height / 2 - a.y - a.height / 2;
    demo = from.animate([{ translate: '0 0' }, { translate: x + 'px ' + y + 'px' }], { duration: 1450, iterations: 2 });
  };
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    // Leaving mid-celebration still counts the finished lesson.
    cheering?.();
    stop();
    forget();
    mark();
    offSpeak();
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
