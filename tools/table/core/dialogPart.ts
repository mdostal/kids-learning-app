/*
 * The dialog part of the table check: clicks on the real dialog in a bare page, on a clock that
 * moves only when told (docs/dev.md "The table check"). It asks what is said and how often,
 * whether every press is answered, whether she can leave, and what a button shows.
 *
 * Two sorts of players sit down. The fixed probes press the same things every run, so what they
 * find is a line of the list: each thing in turn, one thing over and over, one piece and then go,
 * a child who does just what the screen asks, and the button that leaves pressed in a wait and
 * while something is moving. The made-up children (children.ts) press by chance. What a child
 * meets press by press (rules 3 and 6 to 11) is shown as a figure and is never a line, because
 * another run makes up other children; what is asked of her whole sitting (can she leave, is her
 * table kept, the game's own rules) is a line whoever she is.
 *
 * Every sitting is played twice, with the game's reduced setting off and on, and rule 25 lists
 * what the same child, pressing the same things, fails only with it on.
 */
import type { DialogTable, Start, TableAdapter } from './adapter';
import { CHILDREN, coverers, makeChild, type ChildKind } from './children';
import { judge, lockOf, pieceCount, pressOn, sameSquares, sit } from './judge';
import { mixSeed, seeded } from './rng';
import { pressText, Tally, type PartOpts, type PartResult } from './rulesPart';
import type { Failure, Finding, Press, Said, Thing } from './types';

/** How long a five-minute blind sitting is, in presses, at one press a second (rule 26). */
const FIVE_MINUTES = 300;
/** Where the game asks for one thing at a time the table tapper needs many presses; this lets most of them see what comes after. */
const GUIDED_PRESSES = 160;
/** The child who does what is asked gives up after this many presses, and waits this long at most for a line to end. */
const FOLLOW_PRESSES = 80;
const LISTEN_MS = 15_000;
/**
 * What a made-up child meets only by chance, press by press: a figure, never a line. These rules
 * are asked for the list by the fixed probes, which press the same things every run.
 */
const BY_CHANCE = new Set<number | string>([3, 6, 7, 8, 9, 10, 11]);

/** One sitting: who plays, and how. `sure`: she presses the same things every run, so all she finds is a line. */
interface Play {
  who: string;
  child?: number;
  sure: boolean;
  /** Which of a probe's openings this is, in words. */
  label?: string;
  /** Rule 3 is measured by the play itself, not read off its presses. */
  measured?: true;
  /** A probe of leaving asks rule 2 alone: its presses and lines are not judged again. */
  leaving?: true;
  run(table: DialogTable): { presses: Press[]; extra: Finding[] };
}

interface Sat {
  presses: Press[];
  said: Said[];
  findings: Finding[];
  /** What the play found after her presses (leaving, what was kept): left out when two sittings are compared part way. */
  extra: Finding[];
  /** What was asked of her and she passed (Finding.passed). Kept apart: it is not a failure, and is never compared as one. */
  passed: Finding[];
}

const sameFinding = (f: Finding): string => [f.rule, f.where ?? '', f.what ?? ''].join(' | ');

export function runDialogPart(adapter: TableAdapter, opts: PartOpts = {}): PartResult {
  // The real clock, kept before any made-up one stands in for it.
  const clock = Date.now.bind(Date);
  const started = clock();
  const run = opts.seed ?? 1;
  const N = adapter.numbers;
  const words = adapter.words;
  const own = adapter.own;
  const many = opts.children ?? N.dialogChildren;
  const tally = new Tally();
  const counts = new Map<string, number>();
  const fixed: Failure[] = [];
  let sittings = 0;

  /** What every thing on screen is called and shows, over every sitting, with the reduced setting off and on. */
  const shown = [false, true].map(() => ({ pictures: new Map<string, Map<string, string>>(), nameless: new Map<string, string>(), doubles: new Map<string, string>() }));
  const look = (where: string, reduced: boolean) => (things: readonly Thing[]) => {
    const { pictures, nameless, doubles } = shown[Number(reduced)];
    const names = new Map<string, string>();
    for (const t of things) {
      if (!t.name) nameless.set(t.id, where);
      else if (names.has(t.name) && !doubles.has(t.name)) doubles.set(t.name, `${where}: ${names.get(t.name)} and ${t.id} are both called "${t.name}"`);
      names.set(t.name, t.id);
      if (t.picture) pictures.set(t.picture, (pictures.get(t.picture) ?? new Map<string, string>()).set(t.id, t.name));
    }
  };

  /** Where the things on screen are written down, for the sitting being played (only a probe's: what a child sees is chance). */
  let looking: (things: readonly Thing[]) => void = () => {};
  /** The lines said up to the moment she left: leaving stops a line, and that is no fault. */
  let saidBeforeLeaving: Said[] | undefined;
  /** One press, then a second passes. */
  const press = (t: DialogTable, id: string, presses: Press[]) => {
    const p = pressOn(t, id, presses);
    if (!p) return p;
    t.wait(N.everyMs);
    if (t.read().open) looking(t.things());
    return p;
  };
  const speaking = (t: DialogTable) => {
    const last = t.speech().at(-1);
    return !!last && last.spoken && last.endedAt === undefined;
  };
  /**
   * She does what the screen asks, listening to each line first. It ends in a wait ('busy'), or
   * with nothing more asked ('done'), or she gives up ('stuck').
   */
  const follow = (t: DialogTable, presses: Press[]): 'busy' | 'done' | 'stuck' => {
    for (let k = 0; k < FOLLOW_PRESSES; k++) {
      if (!t.read().open) return 'done';
      if (t.read().busy) return 'busy';
      for (let ms = 0; ms < LISTEN_MS && speaking(t); ms += 250) t.wait(250);
      const things = t.things();
      const hand = t.read().tool;
      const next = things.find((x) => x.asked && x.role === 'tool' && x.id !== hand) ?? things.find((x) => x.asked && x.role === 'square') ?? things.find((x) => x.asked && x.id !== hand);
      if (!next) return 'done';
      if (!press(t, next.id, presses)) return 'stuck';
    }
    return t.read().busy ? 'busy' : 'stuck';
  };
  /** Rule 2: one press of the button that leaves. */
  const leave = (t: DialogTable, when: string): Finding[] => {
    const button = t.things().find((x) => x.role === 'leave');
    if (!button) return [{ rule: 2, found: `${when}: there is no button that leaves` }];
    saidBeforeLeaving = t.speech();
    t.press(button.id);
    t.wait(N.leaveWithinMs);
    return t.read().open ? [{ rule: 2, found: `${when}, one press of ${button.name} did not close it within ${N.leaveWithinMs / 1000} s` }] : [];
  };

  for (const start of adapter.starts) {
    const where = start.id;
    if (opts.only && opts.only.state !== where) continue;

    /** The screen as it opens, to know what there is to press. */
    const opening = (() => {
      const t = adapter.screen(where, { reduced: false });
      try {
        t.wait(N.everyMs);
        return { things: t.things(), state: t.read() };
      } finally {
        t.dispose();
      }
    })();
    const squares = opening.things.filter((x) => x.role === 'square');
    const buttons = opening.things.filter((x) => (x.role === 'tool' || x.role === 'control') && !x.off);
    const tagged = (tag: string) => opening.things.find((x) => x.tags.includes(tag) && !x.off);
    const building = !start.guided && start.empty;

    const plays: Play[] = [];

    // The made-up children.
    for (const kind of CHILDREN) {
      if ((kind === 'row-layer' || kind === 'coverer') && !building) continue;
      const n = kind === 'coverer' ? coverers(opening.things) : many;
      counts.set(`${kind}s in ${where}`, n);
      for (let child = 1; child <= n; child++) plays.push(childPlay(kind, child, start));
    }

    // Each thing in turn: every button once, each on a fresh screen; then every square, twice over, with each sort of thing in hand.
    for (const b of buttons) plays.push({ who: 'each-in-turn', sure: true, label: b.id, run: (t) => once(t, [b.id]) });
    const inHand = [...new Set(['', tagged('line')?.id ?? '', tagged('eraser')?.id ?? ''])];
    for (const hand of inHand) {
      const ids = [...(hand ? [hand] : []), ...squares.map((s) => s.id), ...squares.map((s) => s.id)];
      plays.push({ who: 'each-in-turn', sure: true, label: `every square, twice, ${hand ? 'after ' + hand : 'as it opens'}`, run: (t) => once(t, ids) });
    }
    // One thing over and over.
    const empty = squares.find((s) => !opening.state.squares[s.at ?? -1]?.kind);
    const laid = squares.find((s) => opening.state.squares[s.at ?? -1]?.kind);
    for (const b of [...buttons, ...(empty ? [empty] : []), ...(laid ? [laid] : [])]) {
      plays.push({ who: 'over-and-over', sure: true, label: b.id, run: (t) => once(t, Array.from({ length: N.insists }, () => b.id)) });
    }
    // One piece, then go: the shortest thing a child can build and set going.
    const [line, go] = [tagged('line'), opening.things.find((x) => x.tags.includes('go'))];
    if (building && line && go && squares.length) {
      const middle = squares[Math.floor(squares.length / 2)].id;
      plays.push({
        who: 'one-piece-then-go',
        sure: true,
        run(t) {
          const out = once(t, [line.id, middle, go.id]);
          t.wait(6 * N.everyMs);
          return out;
        },
      });
    }
    if (start.guided) {
      // She does just what the screen asks; then the wait that follows is measured (rule 3).
      plays.push({
        who: 'follower',
        sure: true,
        measured: true,
        run(t) {
          const presses: Press[] = [];
          const end = follow(t, presses);
          if (end === 'stuck') return { presses, extra: [{ rule: 3, found: `doing what the screen asks never came to an end (${presses.length} presses), so the wait after it could not be measured` }] };
          if (end === 'done') return { presses, extra: [] };
          // The wait began with her last press.
          const began = presses.at(-1)?.at ?? t.now();
          const square = t.things().find((x) => x.role === 'square');
          while (square && t.read().open && t.read().busy && t.now() - began < N.lockCapMs) press(t, square.id, presses);
          const endless = t.read().open && t.read().busy;
          const lock = lockOf(presses, N.deadMs, t.now());
          if (!lock.unanswered && !endless) return { presses, extra: [] };
          const found = `after what was asked was done the screen waited ${endless ? `more than ${lock.seconds} s (it was still waiting when the check stopped looking)` : lock.seconds + ' s'}; ${lock.unanswered} presses in the wait got no answer, and nothing looked switched off`;
          return { presses, extra: [{ rule: 3, found, worst: { 'wait s': lock.seconds, 'unanswered presses': lock.unanswered } }] };
        },
      });
      plays.push({
        who: 'leave-in-a-wait',
        sure: true,
        leaving: true,
        run(t) {
          const presses: Press[] = [];
          const end = follow(t, presses);
          if (end === 'stuck') return { presses, extra: [{ rule: 2, found: `doing what the screen asks never came to an end (${presses.length} presses), so leaving in the wait after it could not be tried` }] };
          if (end === 'done') return { presses, extra: [{ rule: 2, unasked: true, found: 'not asked: no wait followed what was asked' }] };
          return { presses, extra: leave(t, 'a second into the wait after what was asked was done') };
        },
      });
    }
    if (go) {
      plays.push({
        who: 'leave-while-moving',
        sure: true,
        leaving: true,
        run(t) {
          const presses: Press[] = [];
          pressOn(t, go.id, presses);
          t.wait(N.everyMs / 2);
          if (!t.read().moving) return { presses, extra: [{ rule: 2, unasked: true, found: `not asked: nothing was moving half a second after ${go.name} was pressed` }] };
          return { presses, extra: leave(t, `half a second after ${go.name}, while it was still moving`) };
        },
      });
    }

    function once(t: DialogTable, ids: readonly string[]): { presses: Press[]; extra: Finding[] } {
      const presses: Press[] = [];
      for (const id of ids) {
        if (!t.read().open) break;
        press(t, id, presses);
      }
      return { presses, extra: [] };
    }

    function childPlay(kind: ChildKind, child: number, start: Start): Play {
      return {
        who: kind,
        child,
        sure: false,
        run(t) {
          // The first blind child in each state plays five minutes (rule 26); the rest play rule 2's sixty presses.
          const count = kind === 'blind' ? (child === 1 ? FIVE_MINUTES : N.leaveAfter) : start.guided ? GUIDED_PRESSES : N.leaveAfter;
          // The same seed as on the rules alone: the same child.
          const she = makeChild(kind, seeded(mixSeed(run, adapter.name, where, kind, child)), count, child);
          const presses = sit(t, (things, state) => she.next(things, state), { everyMs: N.everyMs });
          const extra = own?.onDialog?.({ kind, start, table: t, played: presses, chose: she.chose, how: she.how }) ?? [];
          const state = t.read();
          const kept = state.open ? t.kept() : null;
          if (kept && !sameSquares(kept, state.squares)) extra.push({ rule: 27, found: 'the table opened again does not hold the same pieces' });
          extra.push(...leave(t, `after ${presses.length} presses`));
          const errors = t.errors();
          if (errors.length) extra.push({ rule: 26, found: `${errors.length} page errors in ${Math.round(t.now() / 1000)} s of play; the first: ${errors[0]}` });
          return { presses, extra };
        },
      };
    }

    /** Play one sitting on a fresh screen. */
    const seat = (play: Play, reduced: boolean): Sat => {
      const t = adapter.screen(where, { reduced });
      try {
        // She looks at the table for a moment before her first press.
        t.wait(N.everyMs);
        looking = play.sure ? look(where, reduced) : () => {};
        saidBeforeLeaving = undefined;
        looking(t.things());
        const ran = play.run(t);
        const presses = ran.presses;
        const extra = ran.extra.filter((f) => !f.passed);
        sittings++;
        const said = saidBeforeLeaving ?? t.speech();
        const read = play.leaving ? [] : judge(presses, said, adapter).filter((f) => !(play.measured && f.rule === 3));
        return { presses, said, extra, findings: [...read, ...extra], passed: ran.extra.filter((f) => f.passed) };
      } finally {
        t.dispose();
      }
    };

    let nth = 0;
    let was = '';
    for (const play of plays) {
      nth = play.who === was ? nth + 1 : 1;
      was = play.who;
      if (opts.only && (opts.only.who !== play.who || (opts.only.child && opts.only.child !== (play.child ?? nth)))) continue;
      const plain = seat(play, false);
      const reduced = seat(play, true);

      const group = play.child === undefined ? play.who : `${play.who}s in ${where}`;
      /** `of`: the rule the finding is about, when the finding is that it fails only with the reduced setting on. */
      const add = (f: Finding, of = f.rule) =>
        tally.add(
          group,
          { part: 'dialog', rule: f.rule, who: play.who, where: f.where ?? where, what: f.what, seed: play.child, found: f.where && play.child !== undefined ? `began in ${where}; ${f.found}` : f.found, worst: f.worst, slack: f.slack },
          { sure: play.sure || !BY_CHANCE.has(of), unasked: f.unasked, passed: f.passed },
        );
      for (const f of plain.findings) add(f);
      for (const f of plain.passed) add(f);

      // Rule 25: the same child, the same presses. Where the two sittings part ways, only what came before is compared.
      const same = plain.presses.findIndex((p, i) => p.thing.id !== reduced.presses[i]?.thing.id);
      const whole = same < 0 && plain.presses.length === reduced.presses.length;
      const upTo = same < 0 ? Math.min(plain.presses.length, reduced.presses.length) : same;
      const part = (s: Sat): Finding[] => {
        if (whole) return s.findings;
        const end = s.presses[upTo]?.at ?? Infinity;
        const said = s.said.filter((l) => l.startedAt < end).map((l) => (l.endedAt !== undefined && l.endedAt >= end ? { ...l, endedAt: undefined, cutBy: undefined } : l));
        return play.leaving ? [] : judge(s.presses.slice(0, upTo), said, adapter).filter((f) => !(play.measured && f.rule === 3));
      };
      const passes = new Set(part(plain).map(sameFinding));
      for (const f of part(reduced)) {
        if (f.unasked || passes.has(sameFinding(f))) continue;
        add({ rule: 25, where: f.where, what: `rule ${f.rule}${f.what ? ': ' + f.what : ''}`, found: `only with ${words.reduced} on: ${f.found}` }, f.rule);
      }

      if (opts.trace) {
        const shown = opts.only?.reduced ? reduced : plain;
        opts.trace(`${play.who}${play.child === undefined ? ` ${nth}` : `, child ${play.child}`}${play.label ? ` (${play.label})` : ''}, on the dialog, opened in ${where}${opts.only?.reduced ? `, with ${words.reduced} on` : ''}`);
        for (const p of shown.presses) opts.trace('  ' + pressText(p, words));
        for (const l of shown.said) opts.trace(`  said ${(l.startedAt / 1000).toFixed(1).padStart(6)} s  ${l.id}${l.spoken ? '' : ' (not heard)'}${l.cutBy ? `, cut after ${(((l.endedAt ?? l.startedAt) - l.startedAt) / 1000).toFixed(1)} s by ${l.cutBy}` : ''}`);
        for (const f of shown.findings) opts.trace(`  ${f.unasked ? 'not asked' : 'FAILS'} rule ${f.rule}${f.where ? ', ' + f.where : ''}${f.what ? ', ' + f.what : ''}: ${f.found}`);
        for (const f of shown.passed) opts.trace(`  passes rule ${f.rule}${f.what ? ', ' + f.what : ''}: ${f.found}`);
        if (!shown.findings.length) opts.trace('  fails nothing');
      }
    }
    if (opts.only) continue;

    // The fixed gestures: one each, asked in the states where it means something, with the reduced setting off and on.
    const gestures = (reduced: boolean): (Finding & { who: string })[] => {
      const out: (Finding & { who: string })[] = [];
      // One screen is open at a time: opening the next puts the last away.
      let opened: DialogTable | undefined;
      const open = () => {
        opened?.dispose();
        return (opened = adapter.screen(where, { reduced }));
      };
      try {
        const reach = open().arrowReach();
        if (reach.reached < reach.of) out.push({ who: 'arrow-keys', rule: 'keys', found: `the arrow keys reach ${reach.reached} of ${reach.of} squares`, worst: { 'squares not reached': reach.of - reach.reached } });

        if (building) {
          // Rule 15: two taps on an empty square against one.
          const middle = (t: DialogTable) => {
            const all = t.things().filter((x) => x.role === 'square');
            return all[Math.floor(all.length / 2)].id;
          };
          const one = open();
          one.wait(N.everyMs);
          one.press(middle(one));
          one.wait(N.everyMs);
          const single = one.read().squares;
          for (const gap of N.doubleTapMs) {
            const two = open();
            two.wait(N.everyMs);
            two.press(middle(two));
            two.wait(gap);
            two.press(middle(two));
            two.wait(N.everyMs);
            if (!sameSquares(single, two.read().squares)) out.push({ who: 'double-tap', rule: 15, what: `${gap} ms apart`, found: 'the second tap changed the table' });
          }
        }
        if (!start.guided && !start.empty) {
          // Rule 20: the press that sweeps the table, then one press to take it back.
          const t = open();
          t.wait(N.everyMs);
          const before = t.read();
          const sweep = t.things().find((x) => x.tags.includes('sweep'));
          if (sweep) {
            t.press(sweep.id);
            t.wait(N.everyMs);
            const lost = pieceCount(before) - pieceCount(t.read());
            if (lost > 1) {
              const undo = t.things().find((x) => x.tags.includes('undo'));
              if (undo) {
                t.press(undo.id);
                t.wait(N.everyMs);
              }
              if (!sameSquares(before.squares, t.read().squares)) out.push({ who: 'stray-press', rule: 20, found: `one press of ${sweep.name} took ${lost} pieces, and ${undo ? `one press of ${undo.name} did not bring them back` : 'nothing takes it back'}` });
            }
          }
        }
      } finally {
        opened?.dispose();
      }
      return out;
    };
    const plain = gestures(false);
    for (const { who, ...f } of plain) fixed.push({ part: 'dialog', who, where, ...f });
    const passes = new Set(plain.map((f) => f.who + sameFinding(f)));
    for (const { who, ...f } of gestures(true)) {
      if (!passes.has(who + sameFinding(f))) fixed.push({ part: 'dialog', rule: 25, who, where, what: `rule ${f.rule}${f.what ? ': ' + f.what : ''}`, found: `only with ${words.reduced} on: ${f.found}` });
    }
  }

  if (!opts.only) {
    // Rule 23: each thing she can do, and what shows it.
    const actions = (reduced: boolean): Failure[] => {
      const out: Failure[] = [];
      let opened: DialogTable | undefined;
      try {
        for (const action of adapter.actions) {
          const shows = action.shown((where) => {
            opened?.dispose();
            return (opened = adapter.screen(where, { reduced }));
          });
          if (shows === null) out.push({ part: 'dialog', rule: 23, who: 'actions', where: 'every state', what: action.id, found: `${action.how}: nothing on screen shows it` });
        }
      } finally {
        opened?.dispose();
      }
      return out;
    };
    // Rule 22 and the names, over every button seen in every sitting.
    const seen = (reduced: boolean): Failure[] => {
      const { pictures, nameless, doubles } = shown[Number(reduced)];
      const out: Failure[] = [];
      for (const [picture, buttons] of pictures) {
        if (buttons.size < 2) continue;
        const by = [...buttons].map(([id, name]) => `${name} (${id})`).sort();
        out.push({ part: 'dialog', rule: 22, who: 'every button', where: 'every state', what: picture, found: `shown by ${by.join(' and ')}`, worst: { buttons: buttons.size }, slack: 0 });
      }
      for (const [id, where] of nameless) out.push({ part: 'dialog', rule: 'names', who: 'every button', where, what: id, found: 'it has no name a screen reader says' });
      for (const [name, found] of doubles) out.push({ part: 'dialog', rule: 'names', who: 'every button', where: 'every state', what: name, found });
      return out;
    };
    for (const ask of [actions, seen]) {
      const plain = ask(false);
      fixed.push(...plain);
      const passes = new Set(plain.map((f) => sameFinding(f)));
      for (const f of ask(true)) {
        if (!passes.has(sameFinding(f))) fixed.push({ part: 'dialog', rule: 25, who: f.who, where: f.where, what: `rule ${f.rule}${f.what ? ': ' + f.what : ''}`, found: `only with ${words.reduced} on: ${f.found}` });
      }
    }
  }

  const { failures, unasked } = tally.lines((group) => counts.get(group) ?? 1);
  return { failures: [...failures, ...fixed], unasked, notes: [], sittings, ms: clock() - started };
}
