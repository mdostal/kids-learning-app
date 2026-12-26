/*
 * What a sitting is judged by (rules.ts): each function reads the presses of one sitting, or the
 * lines said in it, and says what broke a rule. None knows a game.
 */
import type { Press, Said, Square, TableState, Thing } from './types';

/** One thing found against a rule; the caller adds who met it and where. */
export interface Finding {
  rule: number | string;
  /**
   * Where it holds, when that is not the state the screen was opened in: a press is judged by the
   * mode she was in when she pressed ('free play', 'a lesson'), a line said by no state at all.
   */
  where?: string;
  what?: string;
  found: string;
}

const modeOf = (p: Press): string => (p.before.mode === 'free' ? 'free play' : 'a lesson');
const EVERYWHERE = 'every state';

/** Play one child at a seat: she presses, time passes, until she is done or `until` says so. */
export function sit(
  seat: { things(): Thing[]; read(): TableState; press(id: string): Press['answer']; wait?(ms: number): void; now?(): number },
  next: (things: readonly Thing[], state: TableState) => string | null,
  opts: { everyMs: number; until?: (state: TableState) => boolean; onThings?: (things: readonly Thing[]) => void },
): Press[] {
  const presses: Press[] = [];
  let before = seat.read();
  while (before.open && !opts.until?.(before)) {
    const things = seat.things();
    opts.onThings?.(things);
    const id = next(things, before);
    const thing = things.find((t) => t.id === id);
    if (!thing) break;
    const at = seat.now?.() ?? presses.length * opts.everyMs;
    const answer = seat.press(thing.id);
    const after = seat.read();
    presses.push({ n: presses.length + 1, thing, hand: things.find((t) => t.id === before.tool), at, before, after, answer });
    seat.wait?.(opts.everyMs);
    // What a wait changed (a ride ending, a celebration over) is what she sees before her next press.
    before = seat.wait ? seat.read() : after;
  }
  return presses;
}

const pieces = (s: TableState) => s.squares.filter((q) => q.kind !== '').length;
export const pieceCount = pieces;
const answered = (p: Press) => !p.answer || p.answer.seen || p.answer.tone || p.answer.words.length > 0;

/** What a press was on, in a few words: the same words for every press of that sort. */
export function sortOf(p: Press): string {
  const { thing, before } = p;
  if (thing.role === 'tool' && thing.id === before.tool) return 'the rack item already in her hand';
  if (thing.role !== 'square') return thing.name || thing.id;
  const square = before.squares[thing.at ?? -1];
  const hand = !before.tool ? 'nothing in hand' : p.hand?.tags.includes('eraser') ? 'the rubber in hand' : 'a piece in hand';
  return `${square?.kind ? 'a square with a piece' : 'an empty square'}, ${hand}`;
}

/** Rule 3: presses that got no answer a second or more into a busy stretch, on things that did not look switched off. */
export function deadStretch(presses: readonly Press[], deadMs: number): Finding[] {
  let since: number | undefined;
  for (const p of presses) {
    if (!p.before.busy) since = undefined;
    else since ??= p.at;
    if (p.before.busy && since !== undefined && p.at - since >= deadMs && !answered(p) && !p.thing.off) {
      return [{ rule: 3, where: modeOf(p), found: `press ${p.n} (${sortOf(p)}) came ${((p.at - since) / 1000).toFixed(0)} s into a wait and got no answer; nothing looked switched off` }];
    }
    if (!p.before.busy && p.after.busy) since = p.at;
  }
  return [];
}

/** Rule 11: presses that changed nothing and made no sound (outside a busy stretch, which is rule 3's). */
export function deadPresses(presses: readonly Press[]): Finding[] {
  const out = new Map<string, Finding>();
  for (const p of presses) {
    if (p.before.busy || p.thing.off || answered(p)) continue;
    const [where, what] = [modeOf(p), sortOf(p)];
    if (!out.has(where + what)) out.set(where + what, { rule: 11, where, what, found: `press ${p.n}: nothing changed and nothing sounded` });
  }
  return [...out.values()];
}

/** Rule 10: presses answered by a sound alone, which a child with the sound off never notices. */
export function soundOnly(presses: readonly Press[]): Finding[] {
  const out = new Map<string, Finding>();
  for (const p of presses) {
    const a = p.answer;
    if (!a || p.before.busy || a.seen || !(a.tone || a.words.length)) continue;
    const [where, what] = [modeOf(p), sortOf(p)];
    if (!out.has(where + what)) out.set(where + what, { rule: 10, where, what, found: `press ${p.n}: only ${a.words.length ? 'the line ' + a.words.join(', ') : 'a tone'}; nothing on screen changed` });
  }
  return [...out.values()];
}

/** What a press on a square did to it. */
export function did(p: Press): 'lay' | 'lift' | 'turn' | 'switch' | undefined {
  if (p.thing.role !== 'square') return undefined;
  const a: Square | undefined = p.before.squares[p.thing.at ?? -1];
  const b: Square | undefined = p.after.squares[p.thing.at ?? -1];
  if (!a || !b) return undefined;
  if (!a.kind && b.kind) return 'lay';
  if (a.kind && !b.kind) return 'lift';
  if (a.kind !== b.kind) return 'lay';
  if (a.to !== b.to) return 'switch';
  if (a.rot !== b.rot) return 'turn';
  return undefined;
}

/** Rule 7, asked in free play: lay, lift, turn and switch sound every time and say words the first time at most. */
export function soundNotSentence(presses: readonly Press[]): Finding[] {
  const out = new Map<string, Finding>();
  const uses = new Map<string, number>();
  for (const p of presses) {
    const act = did(p);
    if (!act || !p.answer || p.before.mode !== 'free' || p.after.mode !== 'free') continue;
    const n = (uses.get(act) ?? 0) + 1;
    uses.set(act, n);
    if (!p.answer.tone && !out.has(act)) out.set(act, { rule: 7, where: modeOf(p), what: act, found: `press ${p.n}: it made no sound` });
    else if (n > 1 && p.answer.words.length && !out.has(act)) out.set(act, { rule: 7, where: modeOf(p), what: act, found: `press ${p.n}: use ${n} said ${p.answer.words.join(', ')}` });
  }
  return [...out.values()];
}

const heard = (log: readonly Said[]) => log.filter((l) => l.spoken);

/** Rule 6: a line that started more than `most` times within `windowMs`. `sort` puts lines of one sort on one line of the list. */
export function tooOften(log: readonly Said[], windowMs: number, most: number, sort: (id: string) => string = (id) => id): Finding[] {
  const starts = new Map<string, number[]>();
  for (const l of heard(log)) starts.set(l.id, [...(starts.get(l.id) ?? []), l.startedAt]);
  const out = new Map<string, Finding>();
  for (const [id, times] of starts) {
    let worst = 0;
    for (let i = 0; i < times.length; i++) {
      let n = 1;
      while (i + n < times.length && times[i + n] - times[i] < windowMs) n++;
      worst = Math.max(worst, n);
    }
    if (worst > most && !out.has(sort(id))) out.set(sort(id), { rule: 6, where: EVERYWHERE, what: sort(id), found: `${id} started ${worst} times within ${windowMs / 1000} s` });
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

/** Two tables hold the same pieces, turned and set the same way. */
export function sameSquares(a: readonly Square[], b: readonly Square[]): boolean {
  return a.length === b.length && a.every((q, i) => q.kind === b[i].kind && (!q.kind || (q.rot === b[i].rot && (q.to ?? 0) === (b[i].to ?? 0))));
}

/** How many different squares a ride passes. */
export const rideLength = (path: readonly number[] | undefined): number => new Set(path ?? []).size;
