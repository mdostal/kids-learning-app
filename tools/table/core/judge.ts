/*
 * What a sitting is judged by (rules.ts): each function reads the presses of one sitting, or the
 * lines said in it, and says what broke a rule. None knows a game.
 */
import type { Numbers } from './rules';
import { WORDS, type Finding, type Press, type Said, type Seat, type Square, type TableState, type Thing, type Words } from './types';

const EVERYWHERE = 'every state';

/** Presses one thing at a seat and writes the press down. Returns nothing when the thing is not on screen. */
export function pressOn(seat: Seat, id: string, presses: Press[], everyMs = 0): Press | undefined {
  const things = seat.things();
  const thing = things.find((t) => t.id === id);
  if (!thing) return undefined;
  const before = seat.read();
  const at = seat.now?.() ?? presses.length * everyMs;
  const answer = seat.press(thing.id);
  const press: Press = { n: presses.length + 1, thing, hand: things.find((t) => t.id === before.tool), at, before, after: seat.read(), answer };
  presses.push(press);
  return press;
}

/** Play one child at a seat: she presses, time passes, until she is done or `until` says so. */
export function sit(
  seat: Seat,
  next: (things: readonly Thing[], state: TableState) => string | null,
  opts: { everyMs: number; until?: (state: TableState) => boolean; onThings?: (things: readonly Thing[]) => void },
): Press[] {
  const presses: Press[] = [];
  let state = seat.read();
  while (state.open && !opts.until?.(state)) {
    const things = seat.things();
    opts.onThings?.(things);
    const id = next(things, state);
    const press = id ? pressOn(seat, id, presses, opts.everyMs) : undefined;
    if (!press) break;
    seat.wait?.(opts.everyMs);
    // What a wait changed (something stopped moving, a wait is over) is what she sees before her next press.
    state = seat.wait ? seat.read() : press.after;
  }
  return presses;
}

export const pieceCount = (s: TableState): number => s.squares.filter((q) => q.kind !== '').length;
const answered = (p: Press) => !p.answer || p.answer.seen || p.answer.tone || p.answer.words.length > 0;

/** What a press was on, in a few words: the same words for every press of that sort. */
export function sortOf(p: Press, words: Words = WORDS): string {
  const { thing, before } = p;
  if (thing.role === 'tool' && thing.id === before.tool) return `${words.tool} already in her hand`;
  if (thing.role !== 'square') return thing.name || thing.id;
  const square = before.squares[thing.at ?? -1];
  const hand = !before.tool ? 'nothing in hand' : p.hand?.tags.includes('eraser') ? `${words.eraser} in hand` : `${words.piece} in hand`;
  return `${square?.kind ? `a square with ${words.piece}` : 'an empty square'}, ${hand}`;
}

/** Rule 3: a press that got no answer a second or more into a busy stretch, on a thing that did not look switched off. */
export function deadStretch(presses: readonly Press[], deadMs: number, words: Words = WORDS): Finding[] {
  let since: number | undefined;
  for (const p of presses) {
    if (!p.before.busy) since = undefined;
    else since ??= p.at;
    if (p.before.busy && since !== undefined && p.at - since >= deadMs && !answered(p) && !p.thing.off) {
      // The numbers a listed line is held to: the longest wait of the sitting, and every press a wait left unanswered.
      const lock = lockOf(presses, deadMs, presses[presses.length - 1].at);
      const found = `press ${p.n} (${sortOf(p, words)}) came ${((p.at - since) / 1000).toFixed(0)} s into a wait and got no answer; nothing looked switched off`;
      return [{ rule: 3, where: p.before.mode, found, worst: { 'wait s': lock.seconds, 'unanswered presses': lock.unanswered } }];
    }
    if (!p.before.busy && p.after.busy) since = p.at;
  }
  return [];
}

/**
 * Rule 3, measured: the longest busy stretch of a sitting in seconds, and how many presses in it
 * got no answer a second or more in, on things that did not look switched off. `end`: when the
 * sitting was over (a stretch still going then is counted up to it).
 */
export function lockOf(presses: readonly Press[], deadMs: number, end: number): { seconds: number; unanswered: number } {
  let since: number | undefined;
  let [longest, unanswered] = [0, 0];
  const over = (at: number) => {
    if (since !== undefined) longest = Math.max(longest, at - since);
    since = undefined;
  };
  for (const p of presses) {
    if (!p.before.busy) over(p.at);
    else since ??= p.at;
    if (p.before.busy && since !== undefined && p.at - since >= deadMs && !answered(p) && !p.thing.off) unanswered++;
    if (!p.before.busy && p.after.busy) since = p.at;
    if (p.before.busy && !p.after.busy) over(p.at);
  }
  over(end);
  return { seconds: Math.round(longest / 1000), unanswered };
}

/** One line for each sort of press that fails a rule, with how many presses of that sort did. */
function bySort(rule: number, presses: readonly Press[], words: Words, fails: (p: Press) => string | null): Finding[] {
  const out = new Map<string, Finding & { worst: { presses: number } }>();
  for (const p of presses) {
    const found = fails(p);
    if (found === null) continue;
    const [where, what] = [p.before.mode, sortOf(p, words)];
    const have = out.get(where + '|' + what);
    if (have) have.worst.presses++;
    else out.set(where + '|' + what, { rule, where, what, found: `press ${p.n}: ${found}`, worst: { presses: 1 } });
  }
  return [...out.values()];
}

/** Rule 11: presses that changed nothing and made no sound (outside a busy stretch, which is rule 3's). */
export function deadPresses(presses: readonly Press[], words: Words = WORDS): Finding[] {
  return bySort(11, presses, words, (p) => (p.before.busy || p.thing.off || answered(p) ? null : 'nothing changed and nothing sounded'));
}

/** Rule 10: presses answered by a sound alone, which a child with the sound off never notices. */
export function soundOnly(presses: readonly Press[], words: Words = WORDS): Finding[] {
  return bySort(10, presses, words, (p) => {
    const a = p.answer;
    if (!a || p.before.busy || a.seen || !(a.tone || a.words.length)) return null;
    return `only ${a.words.length ? 'the line ' + a.words.join(', ') : 'a tone'}; nothing on screen changed`;
  });
}

/** What a press on a square did to it. */
export function did(p: Press): 'lay' | 'lift' | 'turn' | 'set' | undefined {
  if (p.thing.role !== 'square') return undefined;
  const a: Square | undefined = p.before.squares[p.thing.at ?? -1];
  const b: Square | undefined = p.after.squares[p.thing.at ?? -1];
  if (!a || !b) return undefined;
  if (!a.kind && b.kind) return 'lay';
  if (a.kind && !b.kind) return 'lift';
  if (a.kind !== b.kind) return 'lay';
  if (a.to !== b.to) return 'set';
  if (a.rot !== b.rot) return 'turn';
  return undefined;
}

/** Rule 7, asked where she builds as she likes: lay, lift, turn and set sound every time and say words the first time at most. */
export function soundNotSentence(presses: readonly Press[]): Finding[] {
  const out = new Map<string, Finding>();
  const uses = new Map<string, number>();
  for (const p of presses) {
    const act = did(p);
    if (!act || !p.answer || p.before.guided || p.after.guided) continue;
    const n = (uses.get(act) ?? 0) + 1;
    uses.set(act, n);
    if (!p.answer.tone && !out.has(act)) out.set(act, { rule: 7, where: p.before.mode, what: act, found: `press ${p.n}: it made no sound` });
    else if (n > 1 && p.answer.words.length && !out.has(act)) out.set(act, { rule: 7, where: p.before.mode, what: act, found: `press ${p.n}: use ${n} said ${p.answer.words.join(', ')}` });
  }
  return [...out.values()];
}

const heard = (log: readonly Said[]) => log.filter((l) => l.spoken);

/** Rule 6: a line that started more than `most` times within `windowMs`. `sort` puts lines of one sort on one line of the list. */
export function tooOften(log: readonly Said[], windowMs: number, most: number, sort: (id: string) => string = (id) => id): Finding[] {
  const starts = new Map<string, number[]>();
  for (const l of heard(log)) starts.set(l.id, [...(starts.get(l.id) ?? []), l.startedAt]);
  const out = new Map<string, Finding & { worst: { starts: number } }>();
  for (const [id, times] of starts) {
    let worst = 0;
    for (let i = 0; i < times.length; i++) {
      let n = 1;
      while (i + n < times.length && times[i + n] - times[i] < windowMs) n++;
      worst = Math.max(worst, n);
    }
    if (worst <= most) continue;
    const have = out.get(sort(id));
    if (!have || have.worst.starts < worst) out.set(sort(id), { rule: 6, where: EVERYWHERE, what: sort(id), found: `${id} started ${worst} times within ${windowMs / 1000} s`, worst: { starts: worst } });
  }
  return [...out.values()];
}

/** Rule 8: an instruction that was cut short, or started again, the first time it was said. */
export function heardInFull(log: readonly Said[], instructions: readonly string[], sort: (id: string) => string = (id) => id): Finding[] {
  const out = new Map<string, Finding>();
  for (const id of instructions) {
    const first = heard(log).find((l) => l.id === id);
    if (!first?.cutBy || first.endedAt === undefined || out.has(sort(id))) continue;
    out.set(sort(id), { rule: 8, where: EVERYWHERE, what: sort(id), found: `${id} was cut after ${((first.endedAt - first.startedAt) / 1000).toFixed(1)} s by ${first.cutBy === id ? 'itself, said again' : first.cutBy}` });
  }
  return [...out.values()];
}

/** Rule 9: two lines started within `gapMs` of each other with no press between them. */
export function cutsItself(log: readonly Said[], pressTimes: readonly number[], gapMs: number): Finding[] {
  const out = new Map<string, Finding>();
  const said = heard(log);
  for (let i = 1; i < said.length; i++) {
    const [a, b] = [said[i - 1], said[i]];
    if (b.startedAt - a.startedAt >= gapMs) continue;
    if (pressTimes.some((t) => t > a.startedAt && t <= b.startedAt)) continue;
    const what = `${a.id} then ${b.id}`;
    if (!out.has(what)) out.set(what, { rule: 9, where: EVERYWHERE, what, found: `${b.startedAt - a.startedAt} ms apart, no press between` });
  }
  return [...out.values()];
}

/** What the judging needs of a game: its numbers, its words, and which lines are instructions. */
export interface Asks {
  numbers: Numbers;
  words: Words;
  instructions: readonly string[];
  lineSort?(id: string): string;
}

/** Everything one sitting's presses and lines are asked: rules 3 and 6 to 11. */
export function judge(presses: readonly Press[], said: readonly Said[], ask: Asks): Finding[] {
  const N = ask.numbers;
  const sort = ask.lineSort?.bind(ask);
  return [
    ...deadStretch(presses, N.deadMs, ask.words),
    ...deadPresses(presses, ask.words),
    ...soundOnly(presses, ask.words),
    ...soundNotSentence(presses),
    ...tooOften(said, N.speechWindowMs, N.speechMost, sort),
    ...heardInFull(said, ask.instructions, sort),
    ...cutsItself(said, presses.map((p) => p.at), N.cutGapMs),
  ];
}

/** Two tables hold the same pieces, turned and set the same way. */
export function sameSquares(a: readonly Square[], b: readonly Square[]): boolean {
  return a.length === b.length && a.every((q, i) => q.kind === b[i].kind && (!q.kind || (q.rot === b[i].rot && (q.to ?? 0) === (b[i].to ?? 0))));
}
