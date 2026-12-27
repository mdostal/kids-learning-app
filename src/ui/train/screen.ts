/**
 * The train table's screen (train table redo, story tt-05): it puts the parts together and holds
 * what happens between them. The parts are in this folder, so later stories change different files:
 *
 * - look.ts      draws everything, by code. No pictures are downloaded.
 * - table.ts     the canvas and the squares' buttons: fingers, keys, the short answers to a press.
 * - rack.ts      the rack on her hand side.
 * - train.ts     the engine: where it stands, and today's ride as a plain slide (story tt-06 redoes it).
 * - lessons.ts   the two lessons by today's rules (story tt-07 adds to it).
 * - cards.ts     the card tray.
 * - captions.ts  the words being said, inside the dialog.
 * - sounds.ts    the small sounds, made by code.
 * - names.ts     what a screen reader says.
 * The bar is the shared one, src/ui/studioBar.ts.
 *
 * The rules of laying are not here: free play is the press rules (src/core/lantern/trainPress.ts)
 * and a lesson is today's lesson rules. This file hands each press to them and shows what they say.
 *
 * What is said (design discussion 3.6). The free-play line is said when the table opens on her
 * railway and when Say again is pressed there; a lesson's cue when the lesson opens, after each
 * step, after a wrong piece, and when Say again is pressed. Laying, lifting, turning, flipping and
 * sweeping are sounds, never sentences. Until stories tt-06 and tt-07, three of today's small lines
 * are still said once in a visit: "Toot toot!" on the first GO, "All aboard!" for the first friend,
 * and the line for a ride that ends at a loose end.
 */
import { lineGroup } from '../../content';
import { edges, journey, type Board, type Piece, type Tile } from '../../core/lantern/train';
import {
  clickTogether, endPath, endRub, layPath, openTable, press, rubPath, sweep, tablePieces, undo, walkable,
  type Change, type Hand, type Pressed, type UndoStep,
} from '../../core/lantern/trainPress';
import { homeMark } from '../../core/lantern/trainRide';
import { reducedMotion } from '../../core/motion';
import type { Services } from '../../services';
import { studioBar } from '../studioBar';
import { add, markStudio } from '../studioRack';
import { showCaptions, tableCaptions } from './captions';
import { cardTray, type CardId } from './cards';
import { Lesson, type LessonPress } from './lessons';
import { barButtons, drawBarButton, lookLayout, type BarButton, type LookKind, type LookLayout, type LookPiece, type LookTable, type RackItem } from './look';
import { BAR_NAMES, squareName } from './names';
import { trainRack } from './rack';
import { tableSounds } from './sounds';
import { tableView } from './table';
import { trainPart } from './train';

/** The finished track is shown at least this long, whatever the ride and the celebration line take. */
const QUIET_CHEER_MS = 3000;
/** A celebration line whose end is never reported (some device voices) still lets the game go on. The longest line is 7.9 s. */
const CHEER_MAX_MS = 10000;
/** The "train stopped" line waits for the line being spoken, but not for ever. */
const STUCK_WAIT_MS = 4000;
/** The dialog's margin, which the layout's numbers include. */
const MARGIN = 12;
/** The gap under the bar. */
const GAP = 8;

/** A piece as the look draws it: plain track is one kind, and its shape is the sides its rail ends on. */
export function lookPiece(tile: Tile | null): LookPiece | null {
  if (!tile) return null;
  const kind: LookKind = tile.kind === 'straight' || tile.kind === 'curve' ? 'track' : tile.kind;
  return { kind, ends: edges(tile), to: tile.to };
}

/** A lesson's table as it lies when the lesson is finished: the picture on its card. */
function finished(level: number): Board {
  const lesson = new Lesson(level);
  for (let n = 0; n < 20 && !lesson.finished; n++) {
    const goal = lesson.goal;
    if (!goal) break;
    if (goal.kind === 'flip') lesson.press(goal.at);
    else lesson.drop(goal.kind, goal.at);
  }
  return lesson.board;
}

/** One finger that is down on her railway, and the line it is drawing or rubbing. */
interface Line {
  path: number[];
  step?: UndoStep;
  /** What a slide of this finger does: lays track, lifts, or nothing. */
  draws?: 'track' | 'rubber';
}

export function openTrainScreen({ progress, lines, sound }: Services, resume: () => void): () => void {
  const child = progress.child;
  const calm = reducedMotion(child.calm);
  const side = child.hand === 'left' ? 'left' : 'right';
  const words = child.signWords === true;
  const saved = progress.train;
  /** Lessons finished: 0, 1 or 2, as it is saved. */
  let done = saved?.done ?? 0;
  /** Her railway. */
  const free = openTable(saved?.table);
  const home = homeMark(free.board);
  /** In her hand in free play: Track when the table opens, and then whatever she last picked. */
  let held: Hand = 'track';
  /** The lesson being played; none on her railway. */
  let lesson: Lesson | undefined;
  /** A half-done lesson is kept for the visit, as today. */
  const kept: (Lesson | undefined)[] = [undefined, undefined];
  const fingers = new Map<number, Line>();
  /** The lock after a finished lesson; calling it ends the celebration. */
  let cheering: (() => void) | undefined;
  let cheerTimers: number[] = [];
  /** The card tray has been opened in this visit. */
  let trayOpened = false;
  let demo: Animation | undefined;
  const play = tableSounds(sound);
  const train = trainPart({ calm, home });

  // Speech -------------------------------------------------------------------
  const cues = lineGroup('train.');
  /** Lines of small actions already heard in this opening of the table. */
  const heard = new Set<string>();
  let waiting: { next: () => void; timer: number } | undefined;
  function hush() {
    if (waiting) window.clearTimeout(waiting.timer);
    waiting = undefined;
  }
  function say(key: string): boolean {
    hush();
    const id = 'train.' + key;
    return cues.includes(id) && !!lines.say(id);
  }
  /**
   * A small action's line is said once in an opening of the table; after that the action has only
   * its sound. It never cuts a line that is being spoken. A line that could not be said (the sound
   * is off) is not counted as heard.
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
    window.setTimeout(() => {
      if (!lines.speaking) fire(w);
    }, 0);
  });
  /** The instruction for where she is: the lesson's cue, or the free-play line. */
  function prompt() {
    if (lesson) {
      if (lesson.cue) say(lesson.cue);
    } else say('free');
  }

  // The screen ---------------------------------------------------------------
  const dialog = document.createElement('dialog');
  dialog.className = 'train';
  dialog.classList.toggle('calm', calm);
  dialog.classList.toggle('left', side === 'left');
  dialog.ariaLabel = 'Meadow Overlook Train Table';
  const room = add('div', dialog, 'room');
  const bar = studioBar(room, barButtons.map((id) => ({ id, name: BAR_NAMES[id] })), {
    words,
    calm,
    paint: (id, g, w, h) => drawBarButton(g, id as BarButton, { x: 0, y: 0, w, h }, words, id === 'go' && train.moving, false),
    onTap,
  });
  bar.el.classList.add('train-bar');
  /** The Cards button's dot: there is something behind it she has not seen. */
  const dot = add('span', bar.button('cards'), 'dot');
  dot.ariaHidden = 'true';
  /** Everything under the bar. The table is one element of its own inside it (table.el). */
  const floor = add('div', room, 'train-floor');
  const table = tableView(floor, { calm, onLand: land, onEnter: entered, onLift: lifted, train: () => train.look(), moving: () => train.moving });
  const rack = trainRack(floor, { calm, squares: table.cells, onPick: pick, onDrop: dropped });
  const strip = add('div', floor, 'train-caption');
  const tray = cardTray(floor, { calm, words, onPick: chose });
  const stopCaptions = tableCaptions(strip, lines, () => showCaptions(child, sound));

  const boardNow = (): Board => lesson?.board ?? free.board;
  const inHand = (): RackItem | undefined => (lesson ? lesson.hand : held);

  let L: LookLayout;
  /** Put everything where the size table has it (design discussion, section 2), for the room there is now. */
  function layout() {
    const board = boardNow();
    const w = (room.clientWidth || window.innerWidth - 2 * MARGIN) + 2 * MARGIN;
    const h = (room.clientHeight || window.innerHeight - 2 * MARGIN) + 2 * MARGIN;
    L = lookLayout(w, h, { hand: side, cols: board.cols, rows: board.rows, lesson: lesson?.rack });
    const small = L.unit < 88;
    dialog.classList.toggle('small', small);
    bar.place(L.buttons.map(({ id, box }) => ({ id, box: { ...box, x: box.x - MARGIN, y: box.y - MARGIN } })));
    const top = L.bar.y + L.bar.h + GAP;
    floor.style.top = top - MARGIN + 'px';
    table.size(board.cols, board.rows);
    table.place(L, MARGIN, top);
    rack.show(lesson ? lesson.rack : ['track', 'switch', 'bridge', 'tunnel', 'chime', 'cottage', 'turn', 'rubber']);
    rack.place(L, MARGIN, top);
    Object.assign(strip.style, { left: L.caption.x - MARGIN + 'px', top: L.caption.y - top + 'px', width: L.caption.w + 'px', height: L.caption.h + 'px' });
    // A card is 220 by 160; smaller where the window is (the size table's 200 by 150 at 960 by 600).
    if (small) tray.place(150, 112);
    else if (h < 700) tray.place(200, 150);
    else tray.place(220, 160);
  }

  /** The table as the look draws it. */
  function lookOf(board: Board, at: 'here' | 'card'): LookTable {
    const goal = at === 'here' ? lesson?.goal : undefined;
    return {
      cols: board.cols,
      rows: board.rows,
      ground: board.ground,
      pieces: board.tiles.map(lookPiece),
      home: board === free.board ? home : undefined,
      glow: goal ? { at: goal.at } : undefined,
      hand: side,
      words,
    };
  }

  /** Write the screen from what is true now: the squares' names, the rack's ring, the picture. */
  function render() {
    const board = boardNow();
    const goal = lesson?.goal;
    const standsOn = train.moving ? -1 : train.at;
    board.tiles.forEach((tile, at) => {
      const cell = table.cells[at];
      if (!cell) return;
      cell.ariaLabel = squareName(board, at, { engine: at === standsOn, gap: !!goal && goal.at === at && goal.kind !== 'flip' });
      cell.classList.toggle('asked', goal?.at === at);
      markStudio(cell, { kind: tile?.kind ?? '', ground: board.ground[at], rot: tile ? tile.rot : '', to: tile?.kind === 'switch' ? (tile.to ?? 0) : undefined });
    });
    rack.mark(inHand(), goal && goal.kind !== 'flip' ? goal.kind : undefined);
    dot.hidden = trayOpened || done >= 2;
    table.show(lookOf(board, 'here'));
    tell();
  }

  /** For the tools only: the table's state on the dialog (docs/dev.md "The table check"). */
  function tell() {
    if (!navigator.webdriver) return;
    const rode = train.rode;
    markStudio(dialog, {
      mode: lesson ? 'lesson' : 'free',
      level: lesson ? lesson.level + 1 : undefined,
      step: lesson?.step,
      tool: inHand() ?? '',
      busy: cheering ? 'cheer' : '',
      undo: free.steps.length,
      riders: train.friends,
      train: train.moving ? 'running' : 'standing',
      trainAt: train.moving ? undefined : train.at,
      ride: train.moving ? 'running' : rode ? 'stopped' : 'idle',
      ridePath: rode?.path.join(' '),
      rideLoop: rode ? Number(rode.loop) : undefined,
      rideLoose: rode ? Number(rode.loose) : undefined,
      tray: tray.open ? 'open' : '',
      done,
      square: L.square,
      form: L.unit < 88 ? 'small' : 'tablet',
    });
  }

  function save() {
    progress.setTrain({ done, table: tablePieces(free) });
  }

  // Her railway --------------------------------------------------------------

  /** Show and sound what a press on her railway did. */
  function answer(r: Pressed) {
    const at = r.at;
    switch (r.did) {
      case 'go':
        return go();
      case 'laid':
        play('lay');
        table.fx(at, 'laid');
        break;
      case 'turned':
        play('turn');
        table.fx(at, 'spin');
        break;
      case 'lifted':
        play('lift');
        table.fx(at, 'pop');
        break;
      case 'no-piece':
        // Nothing here for the tool: its picture blinks at her finger, and the Track item hops.
        play('tick');
        table.fx(at, r.tool === 'turn' ? 'blink-turn' : 'blink-rubber');
        rack.hop('track');
        break;
      case 'answer':
        if (r.answer === 'flip') play('flip');
        else if (r.answer === 'ring') {
          play('chime');
          table.fx(at, 'ring');
        } else if (r.answer === 'door') {
          play('door');
          table.fx(at, 'door');
        } else {
          play('tick');
          table.fx(at, 'wobble');
        }
        break;
      default:
        return;
    }
    changed(r.changes, [at]);
  }

  /** The table changed (or a press was answered): pieces the game turned or bent show it, the table is saved and drawn. */
  function changed(changes: readonly Change[], own: readonly number[] = []) {
    for (const c of changes) if (!own.includes(c.at) && (c.how === 'turned' || c.how === 'bent')) table.fx(c.at, 'spin');
    // The engine does not stand on a square that has lost its track.
    train.settle(free.board, home);
    if (changes.length) save();
    render();
  }

  function land(finger: number, at: number) {
    if (tray.open) return;
    demo?.cancel();
    // The lock after a finished lesson: no press acts, as today (story tt-07 shows the wait).
    if (cheering) return;
    if (lesson) return lessonAnswer(lesson.press(at));
    const r = press(free, held, at, train.engine(free.board));
    // A finger that pressed the engine draws nothing; with Track it may go on to draw a line, with the Rubber to rub one.
    const draws = r.did === 'go' || r.did === 'off' ? undefined : held === 'track' ? 'track' : held === 'rubber' ? 'rubber' : undefined;
    fingers.set(finger, { path: [at], step: r.step, draws });
    answer(r);
  }

  function entered(finger: number, at: number) {
    const f = fingers.get(finger);
    if (!f?.draws || lesson || tray.open) return;
    const engine = train.engine(free.board);
    if (f.draws === 'track') {
      // Track is a joined line: a square the finger cut past is filled in by the rules.
      f.path = walkable(free.board, [at], f.path);
      const d = layPath(free, f.path, f.step, engine);
      f.step = d.step ?? f.step;
      if (d.laid.length) play('lay');
      for (const sq of d.laid) table.fx(sq, 'laid');
      if (d.changes.length) changed(d.changes, d.laid);
      return;
    }
    // The Rubber lifts only the square her finger came into, never one it cut past or passed while off the mat.
    f.path.push(at);
    const d = rubPath(free, [at], f.step, engine);
    f.step = d.step ?? f.step;
    if (d.lifted.length) play('lift');
    for (const sq of d.lifted) table.fx(sq, 'pop');
    for (const s of d.skipped) table.fx(s.at, 'wobble');
    if (d.changes.length) changed(d.changes, d.lifted);
  }

  function lifted(finger: number) {
    const f = fingers.get(finger);
    fingers.delete(finger);
    if (!f?.draws || lesson) return;
    // A press that changed nothing and went nowhere has no line to close.
    if (f.path.length < 2 && !f.step) return;
    const engine = train.engine(free.board);
    const d = f.draws === 'track' ? endPath(free, f.path, f.step, engine) : endRub(free, [], f.step, engine);
    if (d.changes.length) changed(d.changes);
  }

  /** After Undo or New table: a finger that is still down starts afresh on the square it is on. */
  function restartFingers() {
    for (const f of fingers.values()) {
      f.path = f.path.slice(-1);
      f.step = undefined;
    }
  }

  function pick(id: RackItem) {
    if (tray.open) return;
    demo?.cancel();
    if (inHand() === id) {
      // Already in her hand: it says so, and nothing changes.
      rack.pulse(id);
      play('tick');
      return;
    }
    if (lesson) lesson.hand = id as Piece;
    else held = id as Hand;
    render();
  }

  /** A piece dragged from the rack and let go inside a square. What is in her hand on her railway stays as it was. */
  function dropped(id: RackItem, at: number) {
    if (tray.open || cheering) return;
    demo?.cancel();
    if (lesson) return lessonAnswer(lesson.drop(id as Piece, at));
    if (id === 'turn' || id === 'rubber') return;
    const engine = train.engine(free.board);
    const r = press(free, id as Hand, at, engine);
    answer(r);
    // Dragged track is a line of one square: it is closed at once.
    if (r.step?.line) endPath(free, [at], r.step, engine);
  }

  function undoLast() {
    const u = undo(free, train.engine(free.board));
    if (!u || u.refused) {
      // Nothing to take back, or it would change the square under the moving engine.
      bar.shake('undo');
      play('tick');
      return;
    }
    play('undo');
    restartFingers();
    for (const c of u.changes) table.fx(c.at, c.after ? 'laid' : 'pop');
    changed(u.changes);
  }

  function newTable() {
    const was = free.board.tiles.map(lookPiece);
    stopRide();
    const swept = sweep(free);
    play('broom');
    table.sweepOff(was);
    // New table ends the ride, and the engine goes back to its home mark.
    train.stand([home]);
    restartFingers();
    if (swept.changes.length) save();
    render();
  }

  // The lessons --------------------------------------------------------------

  function lessonAnswer(r: LessonPress) {
    switch (r.did) {
      case 'laid':
        play('lay');
        table.fx(r.at, 'laid');
        break;
      case 'flipped':
        play('flip');
        break;
      case 'wrong':
        // Not this piece: her hand is emptied and the cue is said again, as today.
        table.fx(r.at, 'ring');
        render();
        return prompt();
      case 'answer':
        // Not the gap: the square gives its own answer and nothing is laid.
        if (r.answer === 'ring') {
          play('chime');
          table.fx(r.at, 'ring');
        } else if (r.answer === 'door') {
          play('door');
          table.fx(r.at, 'door');
        } else {
          play('tick');
          table.fx(r.at, r.empty ? 'ring' : 'wobble');
        }
        return;
    }
    render();
    if (!finish()) prompt();
  }

  /** A finished lesson: the train runs the route, then the next lesson (or her railway) begins. */
  function finish(): boolean {
    if (!lesson?.finished) return false;
    const level = lesson.level;
    say(level === 0 ? 'loop' : 'route');
    let ridden = false, told = false;
    const wrap = () => {
      if (cheering !== wrap) return;
      cheering = undefined;
      for (const t of cheerTimers) window.clearTimeout(t);
      cheerTimers = [];
      done = Math.max(done, level + 1);
      // A finished lesson starts afresh the next time its card is picked.
      kept[level] = undefined;
      save();
      enter(level === 0 ? 1 : 'free');
    };
    // The table stays locked until the ride is over and the celebration line has ended, and for
    // three seconds at least: a voice that ends at once must not skip the celebration.
    const settle = () => {
      if (ridden && told) wrap();
    };
    const ms = startRide(false);
    cheering = wrap;
    tell();
    whenQuiet(() => {
      told = true;
      settle();
    }, CHEER_MAX_MS);
    cheerTimers.push(
      window.setTimeout(() => {
        ridden = true;
        settle();
      }, Math.max(ms, QUIET_CHEER_MS)),
    );
    cheerTimers.push(window.setTimeout(wrap, CHEER_MAX_MS));
    return true;
  }

  /** Go to a lesson (0 or 1) or to her railway, and say its instruction. */
  function enter(to: 0 | 1 | 'free') {
    stopRide();
    demo?.cancel();
    for (const id of [...fingers.keys()]) fingers.delete(id);
    if (to === 'free') {
      lesson = undefined;
      train.stand([home]);
    } else {
      lesson = kept[to] ??= new Lesson(to);
      // The engine stands at the lesson's first stop from the start: on the loop's first straight, at the Bakery.
      train.stand(to === 0 ? [0, 1] : [6]);
    }
    layout();
    bar.repaint();
    render();
    prompt();
  }

  // The train ----------------------------------------------------------------

  function stopRide() {
    const was = train.moving;
    train.stop();
    hush();
    if (was) bar.repaint('go');
  }

  /**
   * Run the train along the track: today's ride. Returns how long it lasts. With `announce` (GO)
   * the first ride of a visit is the spoken "Toot toot!"; every other has the toot alone.
   */
  function startRide(announce: boolean): number {
    stopRide();
    const board = boardNow();
    // GO always finds a train to run: when no track is two squares long, the loose pieces click together first.
    if (!lesson && (journey(board)?.path.length ?? 0) < 2) {
      const clicked = clickTogether(free);
      if (clicked.why === 'clicked') {
        play('turn');
        for (const at of clicked.turned) table.fx(at, 'spin');
        save();
      }
    }
    const route = journey(board);
    if (!route || (!lesson && route.path.length < 2)) {
      // No train can run: GO shakes its head, the Track item hops and the home mark shows a ring.
      bar.shake('go');
      play('oops');
      rack.hop('track');
      table.fx(home, 'ring');
      render();
      return 0;
    }
    if (!announce || !once('whistle')) play('toot');
    const { path, loop } = route;
    const last = board.tiles[path[path.length - 1]]?.kind;
    const loose = !loop && last !== 'shore' && last !== 'buffer' && last !== 'bakery';
    const ms = train.run(
      path,
      { path, loop, loose },
      (at) => {
        if (board.tiles[at]?.kind === 'chime') play('chime');
      },
      () => {
        bar.repaint('go');
        // A piece lifted from under the end of the ride while the train was on its way: it does not stand on bare grass.
        if (!lesson) train.settle(free.board, home);
        render();
        // Never over the line being spoken (the first "Toot toot!" of a short ride).
        if (loose && !heard.has('stuck')) whenQuiet(() => once('stuck'), STUCK_WAIT_MS);
      },
    );
    // In Calm Mode the train does not slide, it is there: a ring shows where (on a ring of track, where it stood).
    if (calm) table.fx(path[path.length - 1], 'ring');
    bar.repaint('go');
    render();
    return ms;
  }

  /** GO starts the train, and stops it while it runs. */
  function go() {
    if (cheering) return;
    if (train.moving) {
      stopRide();
      play('tick');
      if (!lesson) train.settle(free.board, home);
      return render();
    }
    startRide(true);
  }

  // The bar ------------------------------------------------------------------

  function onTap(id: string) {
    demo?.cancel();
    if (id === 'back') return dialog.close();
    if (id === 'whistle') return void play('toot');
    if (id === 'friends') {
      const aboard = train.board();
      if (!aboard) play('out');
      else if (!once('rider')) play('giggle');
      return render();
    }
    // The lock after a finished lesson, as today.
    if (cheering) return;
    if (id === 'cards') return tray.open ? closeTray() : openTray();
    if (id === 'say') return sayAgain();
    if (id === 'go') return go();
    // Undo and New table are her railway's: neither is on the bar in a lesson, and neither may reach it from there.
    if (lesson) return;
    if (id === 'undo') return undoLast();
    if (id === 'new') return newTable();
  }

  /** Say again: the instruction once more. In a lesson the right piece also shows where it goes; it is not laid. */
  function sayAgain() {
    prompt();
    const goal = lesson?.goal;
    if (!goal) return;
    if (goal.kind === 'flip') return table.fx(goal.at, 'ring');
    const from = rack.button(goal.kind);
    if (calm || !from || typeof from.animate !== 'function') return;
    const a = from.getBoundingClientRect();
    const b = table.cells[goal.at].getBoundingClientRect();
    const x = b.x + b.width / 2 - a.x - a.width / 2;
    const y = b.y + b.height / 2 - a.y - a.height / 2;
    demo = from.animate([{ translate: '0 0' }, { translate: x + 'px ' + y + 'px' }], { duration: 1450, iterations: 2 });
  }

  // The card tray ------------------------------------------------------------

  /** While the tray is open only Back and Cards work; the rest of the bar looks switched off. */
  const UNDER_TRAY: readonly BarButton[] = ['say', 'friends', 'whistle', 'undo', 'new', 'go'];
  let lessonLooks: [LookTable, LookTable] | undefined;

  function openTray() {
    trayOpened = true;
    lessonLooks ??= [lookOf(finished(0), 'card'), lookOf(finished(1), 'card')];
    tray.show({
      current: lesson ? (lesson.level === 0 ? 'lesson-1' : 'lesson-2') : 'railway',
      // Lesson 2 opens when Lesson 1 is done, as today.
      locked: done >= 1 ? [] : ['lesson-2'],
      tables: { railway: lookOf(free.board, 'card'), 'lesson-1': lessonLooks[0], 'lesson-2': lessonLooks[1] },
    });
    // A finger still down on the table is let go: its line is closed, and it draws nothing under the tray.
    table.release();
    table.el.inert = rack.el.inert = true;
    for (const id of UNDER_TRAY) bar.setOff(id, true);
    render();
  }
  function closeTray() {
    // The card that had the focus is about to be hidden: the focus goes back to the button that opened the tray.
    if (tray.el.contains(document.activeElement)) bar.button('cards').focus();
    tray.hide();
    table.el.inert = rack.el.inert = false;
    for (const id of UNDER_TRAY) bar.setOff(id, false);
    render();
  }
  function chose(id: CardId) {
    if (id === 'lesson-2' && done < 1) {
      tray.refuse(id);
      play('tick');
      return;
    }
    const now: CardId = lesson ? (lesson.level === 0 ? 'lesson-1' : 'lesson-2') : 'railway';
    closeTray();
    if (id === now) return prompt();
    enter(id === 'railway' ? 'free' : id === 'lesson-1' ? 0 : 1);
  }

  // Opening and closing ------------------------------------------------------

  const again = () => {
    if (!dialog.open) return;
    layout();
    bar.repaint();
    render();
  };
  const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(again) : undefined;
  window.addEventListener('resize', again);
  // A long press must not open the browser's own menu over the table.
  dialog.addEventListener('contextmenu', (e) => e.preventDefault());
  // Everything here acts on the finger itself (its landing, its lift). The mouse press and the click the
  // browser makes up after a touch are not wanted, and after Back they would land on the game underneath.
  // It is the landing that is refused, never the lift alone: the game under the table hears every touch
  // on the page that is not refused, and one whose lift it never heard it counts as still down. Three
  // such and it has no finger left to hear with, once she is back in the meadow.
  dialog.addEventListener('touchstart', (e) => e.cancelable && e.preventDefault(), { passive: false });
  dialog.onclose = () => {
    // Leaving mid-celebration still counts the finished lesson.
    cheering?.();
    for (const t of cheerTimers) window.clearTimeout(t);
    hush();
    offSpeak();
    stopCaptions();
    demo?.cancel();
    watcher?.disconnect();
    window.removeEventListener('resize', again);
    train.dispose();
    table.dispose();
    lines.stop();
    dialog.remove();
    resume();
  };
  document.body.append(dialog);
  // The dialog itself takes the focus, so no button shows a focus ring until a key is used.
  dialog.tabIndex = -1;
  dialog.showModal();
  dialog.focus();
  layout();
  render();
  watcher?.observe(room);
  prompt();
  return () => dialog.close();
}
