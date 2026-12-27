/**
 * The train table's screen (train table redo, story tt-05): it puts the parts together and holds
 * what happens between them. The parts are in this folder, so later stories change different files:
 *
 * - look.ts      draws everything, by code. No pictures are downloaded.
 * - table.ts     the canvas and the squares' buttons: fingers, keys, the short answers to a press.
 * - rack.ts      the rack on her hand side.
 * - train.ts     the train: where it stands, the lift to her track, and the ride by the ride's rules (story tt-06).
 * - rails.ts     the sums that set the engine and its wagon on the rail.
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
 * sweeping are sounds, never sentences, and so is all of the ride. One small line is said once in a
 * visit: "All aboard!" for the first friend.
 */
import { lineGroup } from '../../content';
import { edges, joined, type Board, type Dir, type Piece, type Tile } from '../../core/lantern/train';
import {
  clickTogether, endPath, endRub, layPath, openTable, press, rubPath, sweep, tablePieces, undo, walkable,
  type Change, type Hand, type Pressed, type UndoStep,
} from '../../core/lantern/trainPress';
import { homeMark, standsAt, tracks, type RideEvent, type Standing } from '../../core/lantern/trainRide';
import { reducedMotion } from '../../core/motion';
import type { Services } from '../../services';
import { endFlashes, studioBar } from '../studioBar';
import { add, markStudio } from '../studioRack';
import { showCaptions, tableCaptions } from './captions';
import { cardTray, type CardId } from './cards';
import { Lesson, type LessonPress } from './lessons';
import { barButtons, drawBarButton, lookLayout, type BarButton, type LookKind, type LookLayout, type LookPiece, type LookTable, type RackItem } from './look';
import { BAR_NAMES, squareName } from './names';
import { trainRack } from './rack';
import { tableSounds } from './sounds';
import { tableView } from './table';
import { trainPart, type RideEnd } from './train';

/** The finished track is shown at least this long, whatever the ride and the celebration line take. */
const QUIET_CHEER_MS = 3000;
/** A celebration line whose end is never reported (some device voices) still lets the game go on. The longest line is 7.9 s. */
const CHEER_MAX_MS = 10000;
/** GO shows its ring when a train could run and has stood still this long. */
const GO_RING_MS = 5000;
/** The end of the line glows this long after the train has knocked at it. */
const END_GLOWS_MS = 2000;
/** GO with loose pieces: they turn one after another, this far apart, and all of it takes no longer than the second number. */
const CLICK_MS = 170;
const CLICKS_MS = 1700;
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
  /** It landed on the standing engine: its lift is GO, unless it has slid on to another square by then. */
  onEngine?: boolean;
}

/** Where the engine stands when a lesson opens: on the loop's first straight with its wagon behind; at the Bakery, facing the way out. */
const LESSON_STANDS: readonly Standing[] = [{ at: 1, heading: 'e', wagon: 0 }, { at: 6, heading: 'e', wagon: undefined }];
/** What the spoken region tells a screen reader. Nobody sees it and the narrator does not say it. */
const TOLD = {
  starts: 'The train is going.',
  end: 'The train is at the end of the track. It turns back.',
  stops: 'The train has stopped.',
  stopsAtEnd: 'The train is at the end of the track. It has stopped.',
} as const;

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
  /** The ends of the line that glow now, by square and side. */
  const ends = new Map<string, { at: number; side: Dir; timer: number }>();
  /** The train has stood still for five seconds. */
  let stood = false;
  let standTimer = 0;
  /** What follows a lesson's own ride. */
  let afterRide: (() => void) | undefined;
  const train = trainPart({ calm, onEvent: rideEvent, onOver: rideOver, onFade: () => table.fade(), onMoved: () => { tellWhere(); table.redraw(); } });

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
    paint: (id, g, w, h) => drawBarButton(g, id as BarButton, { x: 0, y: 0, w, h }, words, id === 'go' && train.going, false),
    onTap,
  });
  bar.el.classList.add('train-bar');
  /** The Cards button's dot: there is something behind it she has not seen. */
  const dot = add('span', bar.button('cards'), 'dot');
  dot.ariaHidden = 'true';
  /** For a screen reader only: when the train starts, comes to the end of the track, and stops. */
  const told = add('p', room, 'train-told');
  told.setAttribute('role', 'status');
  told.ariaLive = 'polite';
  /** Everything under the bar. The table is one element of its own inside it (table.el). */
  const floor = add('div', room, 'train-floor');
  const table = tableView(floor, { calm, onLand: land, onEnter: entered, onLift: lifted, train: () => train.look(), moving: () => train.sliding });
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
      ends: at === 'here' ? [...ends.values()] : undefined,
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
      markStudio(cell, { kind: tile?.kind ?? '', ground: board.ground[at], rot: tile ? tile.rot : '', to: tile?.kind === 'switch' ? (tile.to ?? 0) : undefined, mark: [...ends.values()].some((e) => e.at === at) ? 'end' : undefined });
    });
    rack.mark(inHand(), goal && goal.kind !== 'flip' ? goal.kind : undefined);
    dot.hidden = trayOpened || done >= 2;
    bar.button('go').classList.toggle('ready', stood && couldRun());
    table.show(lookOf(board, 'here'));
    tell();
  }

  /** A train could run on her railway if GO were pressed now. In a lesson the glow is on what the lesson asks for, and GO has none. */
  function couldRun(): boolean {
    if (lesson || tray.open || train.moving) return false;
    if (tracks(free.board).some((t) => t.length >= 2)) return true;
    // Loose pieces: would they click together? Asked of a copy, turned by her own hand as the table is.
    const tiles = free.board.tiles.map((tile) => tile && { ...tile });
    const byHand = new Set(free.byHand);
    return clickTogether({ board: { ...free.board, tiles, byHand }, byHand, steps: [] }).why === 'clicked';
  }
  /** The train has just moved, or has just been set down: the five seconds begin again. */
  function standsStill() {
    window.clearTimeout(standTimer);
    stood = false;
    standTimer = window.setTimeout(() => {
      stood = true;
      render();
    }, GO_RING_MS);
  }

  /** For the tools only: the square under the moving engine. */
  const tellWhere = () => markStudio(dialog, { trainOn: train.moving ? train.at : undefined });
  /** For the tools only: the table's state on the dialog (docs/dev.md "The table check"). */
  function tell() {
    if (!navigator.webdriver) return;
    tellWhere();
    const rode = train.rode;
    markStudio(dialog, {
      mode: lesson ? 'lesson' : 'free',
      level: lesson ? lesson.level + 1 : undefined,
      step: lesson?.step,
      tool: inHand() ?? '',
      busy: cheering ? 'cheer' : '',
      undo: free.steps.length,
      riders: train.friends,
      ready: bar.button('go').classList.contains('ready') ? 1 : undefined,
      train: train.moving ? 'running' : 'standing',
      trainAt: train.moving ? undefined : train.at,
      go: train.going ? 'stop' : 'start',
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
    changed(r.changes, [at], r.answer === 'flip' ? undefined : at);
  }

  /**
   * The table changed (or a press was answered): pieces the game turned or bent show it, the train
   * comes to her track, the table is saved and drawn. `last`: the square she changed; left out for a
   * flipped switch and for Undo, which never call the train to another track.
   */
  function changed(changes: readonly Change[], own: readonly number[] = [], last?: number) {
    for (const c of changes) if (!own.includes(c.at) && (c.how === 'turned' || c.how === 'bent')) table.fx(c.at, 'spin');
    if (changes.length) {
      const was = train.at;
      train.settle(free.board, last);
      if (train.at !== was) standsStill();
      // An end that has been carried on is no end.
      for (const [key, e] of ends) if (!isLoose(free.board, e.at, e.side)) dropEnd(key);
      save();
    }
    render();
  }

  function land(finger: number, at: number) {
    if (tray.open) return;
    demo?.cancel();
    // The lock after a finished lesson: no press acts, as today (story tt-07 shows the wait).
    if (cheering) return;
    const engine = train.engine(boardNow());
    // A finger with Track may go on to draw a line, one with the Rubber to rub one.
    const draws = lesson ? undefined : held === 'track' ? 'track' : held === 'rubber' ? 'rubber' : undefined;
    if (engine && !engine.moving && engine.at === at && lesson?.goal?.at !== at) {
      // The engine is a button, and like GO it acts on the lift: a finger that slides on from it is
      // carrying her line on from there, and must not send the train. The ring says the press was felt.
      fingers.set(finger, { path: [at], draws, onEngine: true });
      table.fx(at, 'ring');
      return;
    }
    if (lesson) return lessonAnswer(lesson.press(at));
    const r = press(free, held, at, engine);
    fingers.set(finger, { path: [at], step: r.step, draws: r.did === 'off' ? undefined : draws });
    answer(r);
  }

  function entered(finger: number, at: number) {
    const f = fingers.get(finger);
    // It slid on from the engine: no GO, and the square under the engine is the first of her line.
    const from = f?.onEngine ? f.path : [];
    if (f) f.onEngine = false;
    if (!f?.draws || lesson || tray.open) return;
    const engine = train.engine(free.board);
    if (f.draws === 'track') {
      // Track is a joined line: a square the finger cut past is filled in by the rules.
      f.path = walkable(free.board, [at], f.path);
      const d = layPath(free, f.path, f.step, engine);
      f.step = d.step ?? f.step;
      if (d.laid.length) play('lay');
      for (const sq of d.laid) table.fx(sq, 'laid');
      if (d.changes.length) changed(d.changes, d.laid, at);
      return;
    }
    // The Rubber lifts only the squares her finger was on, never one it cut past or passed while off the mat.
    f.path.push(at);
    const d = rubPath(free, [...from, at], f.step, engine);
    f.step = d.step ?? f.step;
    if (d.lifted.length) play('lift');
    for (const sq of d.lifted) table.fx(sq, 'pop');
    for (const s of d.skipped) table.fx(s.at, 'wobble');
    if (d.changes.length) changed(d.changes, d.lifted);
  }

  function lifted(finger: number, taken: boolean) {
    const f = fingers.get(finger);
    fingers.delete(finger);
    if (f?.onEngine) {
      const engine = train.engine(boardNow());
      if (!taken && !tray.open && engine && !engine.moving && engine.at === f.path[0]) go();
      return;
    }
    if (!f?.draws || lesson) return;
    // A press that changed nothing and went nowhere has no line to close.
    if (f.path.length < 2 && !f.step) return;
    const engine = train.engine(free.board);
    const d = f.draws === 'track' ? endPath(free, f.path, f.step, engine) : endRub(free, [], f.step, engine);
    if (d.changes.length) changed(d.changes, [], f.draws === 'track' ? f.path.at(-1) : undefined);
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
    const swept = sweep(free);
    play('broom');
    table.sweepOff(was);
    // New table ends the ride, and the engine is carried back to its home mark.
    const away = train.moving || train.at !== home;
    dropRide(() => train.stand(free.board, standsAt(free.board), away));
    standsStill();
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
    let ridden = false, shown = false, spoken = false;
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
      if (ridden && shown && spoken) wrap();
    };
    // The finished track is ridden once: round the loop, or from the first stop to the last.
    dropRide();
    train.stand(lesson.board, LESSON_STANDS[level]);
    afterRide = () => {
      ridden = true;
      settle();
    };
    if (train.ride(lesson.board, true)) started();
    else ridden = true;
    cheering = wrap;
    tell();
    whenQuiet(() => {
      spoken = true;
      settle();
    }, CHEER_MAX_MS);
    cheerTimers.push(
      window.setTimeout(() => {
        shown = true;
        settle();
      }, QUIET_CHEER_MS),
    );
    cheerTimers.push(window.setTimeout(wrap, CHEER_MAX_MS));
    return true;
  }

  /** Go to a lesson (0 or 1) or to her railway, and say its instruction. */
  function enter(to: 0 | 1 | 'free') {
    dropRide();
    demo?.cancel();
    for (const id of [...fingers.keys()]) fingers.delete(id);
    if (to === 'free') {
      lesson = undefined;
      train.stand(free.board, standsAt(free.board));
    } else {
      lesson = kept[to] ??= new Lesson(to);
      train.stand(lesson.board, LESSON_STANDS[to]);
    }
    standsStill();
    layout();
    bar.repaint();
    render();
    prompt();
  }

  // The train ----------------------------------------------------------------

  const isLoose = (board: Board, at: number, side: Dir): boolean => {
    const tile = board.tiles[at];
    return !!tile && edges(tile).includes(side) && !joined(board, at, side);
  };
  function dropEnd(key: string) {
    window.clearTimeout(ends.get(key)?.timer);
    ends.delete(key);
  }

  /** The ride ends here and now, with nothing more told: the table under it is going. `stand`: where the train goes then. */
  function dropRide(stand = () => train.drop()) {
    const was = train.moving;
    afterRide = undefined;
    stand();
    for (const key of [...ends.keys()]) dropEnd(key);
    hush();
    if (was) {
      told.textContent = TOLD.stops;
      bar.repaint('go');
    }
  }

  /** A ride has begun. */
  function started() {
    play('chuff');
    told.textContent = TOLD.starts;
    window.clearTimeout(standTimer);
    stood = false;
    bar.repaint('go');
    render();
  }

  /** What the ride meets on its way: a sound for each, and what the table shows. No sentence for any of it. */
  function rideEvent(e: RideEvent) {
    tellWhere();
    const board = boardNow();
    switch (e.kind) {
      case 'entered': {
        const [kind, ground] = [board.tiles[e.at]?.kind, board.ground[e.at]];
        if (ground === 'hill' || kind === 'tunnel') play('whoosh');
        else if (ground === 'river' || kind === 'bridge') play('rumble');
        // Calm Mode: no sound for each square.
        else if (!calm) play('click');
        break;
      }
      case 'chime':
        play('chime');
        break;
      case 'atStop':
        play('bell');
        break;
      case 'cottage':
        play('bell');
        for (const at of e.cottages ?? []) table.fx(at, 'visit');
        break;
      case 'knock': {
        play('knock');
        const key = e.at + e.heading;
        dropEnd(key);
        const timer = window.setTimeout(() => {
          ends.delete(key);
          render();
        }, END_GLOWS_MS);
        ends.set(key, { at: e.at, side: e.heading, timer });
        told.textContent = TOLD.end;
        render();
        break;
      }
    }
  }

  /** The ride is over: the engine stands where the rules set it down. */
  function rideOver(how: RideEnd, again: boolean) {
    // GO's own stop has had its two tones with the press.
    if (how !== 'stopped') play('stop');
    told.textContent = how === 'parked' && train.rode?.loose ? TOLD.stopsAtEnd : TOLD.stops;
    // Pieces may have gone from under the wagon while it was on its way: the engine never stands on bare grass.
    if (!lesson) train.settle(free.board);
    standsStill();
    bar.repaint('go');
    render();
    const next = afterRide;
    afterRide = undefined;
    next?.();
    if (again) startRide();
  }

  /** GO, and a press on the standing engine: a train sets off, or GO says why not. */
  function startRide() {
    let turned: readonly number[] = [];
    const gap = (n: number) => Math.min(CLICK_MS, CLICKS_MS / Math.max(1, n));
    const runs = lesson
      ? train.ride(lesson.board, false)
      : train.go(free.board, () => (turned = clickTogether(free).turned) as number[], (sqs) => (sqs.length ? sqs.length * gap(sqs.length) + 120 : 0));
    // Loose pieces click together one after another, where she can see it, before the train sets off.
    turned.forEach((at, n) => table.fx(at, calm ? 'ring' : 'spin', n * gap(turned.length)));
    if (turned.length) {
      play('turn');
      save();
    }
    if (runs) return started();
    // No train can run: GO shakes its head, the Track item hops and the home mark shows a ring. In a
    // lesson it is the piece the lesson asks for that hops, and its gap that shows the ring.
    bar.shake('go');
    play('oops');
    const goal = lesson?.goal;
    if (!lesson) rack.hop('track');
    else if (goal && goal.kind !== 'flip') rack.hop(goal.kind);
    if (!lesson || goal) table.fx(goal?.at ?? home, 'ring');
    render();
  }

  /** GO starts the train, and stops it while it runs: it slows down and stands on the next square. */
  function go() {
    if (cheering) return;
    if (!train.moving) return startRide();
    const was = train.going;
    train.halt();
    // Pressed again before it stands: it will set off once more.
    play(was ? 'stop' : 'chuff');
    bar.repaint('go');
    render();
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
    window.clearTimeout(standTimer);
    for (const key of [...ends.keys()]) dropEnd(key);
    endFlashes(dialog);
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
  // On a saved railway the train stands on the longest track; on an empty table, on its home mark.
  train.stand(free.board, standsAt(free.board));
  standsStill();
  layout();
  render();
  watcher?.observe(room);
  prompt();
  return () => dialog.close();
}
