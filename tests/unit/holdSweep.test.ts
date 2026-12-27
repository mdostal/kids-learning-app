/*
 * The held-press sweep (tools/hold, docs/dev.md "The held-press sweep").
 *
 * A finger stays on the glass a moment; a test's tap does not. The first half here holds the list of
 * every lift handler (tools/hold/lifts.json) to the game's code. The second half is the browser
 * sweep's judgement, on made-up results: when a quick press and a held one count as ending the same,
 * and when the differences found are exactly the known list (tools/hold/known.json).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  compareKnown,
  compareTries,
  differenceKey,
  knownProblems,
  openedBy,
  sampleKinds,
  sameSignature,
  SCROLL_TOLERANCE,
  signatureOf,
  VERDICTS,
  type Difference,
  type Known,
  type PageState,
} from '../../tools/hold/compare.mjs';
import { LIFT_KINDS, liftKey, liftProblems, scanLifts, scanSource, type Lift, type Listed } from '../../tools/hold/lifts.mjs';

const ROOT = process.cwd();
const file = <T>(name: string): T => JSON.parse(readFileSync(resolve(ROOT, 'tools/hold', name), 'utf8')) as T;

// ---- the code check ------------------------------------------------------------------------------------------

/** A scene written the way the game's are, with every way a lift is listened for. */
const SCENE = `
import Phaser from 'phaser';
export class Shelf extends Phaser.Scene {
  create(): void {
    const shade = this.add.rectangle(0, 0, 10, 10).setInteractive();
    shade.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.close());
    this.input.on(Phaser.Input.Events.POINTER_UP, () => (this.dragging = false));
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, () => (this.dragging = false));
    this.input.off(Phaser.Input.Events.POINTER_UP, this.gone, this);
    shade.removeAllListeners(Phaser.Input.Events.POINTER_UP);
    shade.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_UP);
  }
  private jar(name: string): void {
    const a = this.add.zone(0, 0, 10, 10);
    a.on('pointerup', () => this.pick(name));
    const b = this.add.zone(0, 0, 10, 10);
    b.setInteractive({ useHandCursor: true }).on('pointerup', () => this.pick(name));
    a.on('pointerup', () => this.pick(name + '!'));
  }
}
export function mount(root: HTMLElement, button: HTMLButtonElement): void {
  for (const type of ['pointerdown', 'pointerup', 'touchend']) root.addEventListener(type, (e) => e.stopPropagation());
  button.addEventListener('pointerup', () => undefined);
  button.onpointerup = () => undefined;
  // 'pointerup' in a comment is not a handler
}
`;

describe('the code check finds every lift handler', () => {
  const found = scanSource('src/scenes/Shelf.ts', SCENE);
  const keys = found.map(liftKey);

  it('on a thing, on the scene, on the page, in a list of events and as a handler property', () => {
    expect(keys).toEqual([
      'src/scenes/Shelf.ts#Shelf.create#shade.GAMEOBJECT_POINTER_UP#1',
      'src/scenes/Shelf.ts#Shelf.create#this.input.POINTER_UP#1',
      'src/scenes/Shelf.ts#Shelf.create#this.input.POINTER_UP_OUTSIDE#1',
      'src/scenes/Shelf.ts#Shelf.jar#a.pointerup#1',
      'src/scenes/Shelf.ts#Shelf.jar#b.setInteractive().pointerup#1',
      'src/scenes/Shelf.ts#Shelf.jar#a.pointerup#2',
      'src/scenes/Shelf.ts#mount#(a list of events).pointerup#1',
      'src/scenes/Shelf.ts#mount#(a list of events).touchend#1',
      'src/scenes/Shelf.ts#mount#button.pointerup#1',
      'src/scenes/Shelf.ts#mount#button.onpointerup#1',
    ]);
  });

  it('taking a listener off, clearing them or sending the event is not a handler', () => {
    expect(keys.some((k) => /gone|removeAll|emit/.test(k))).toBe(false);
    expect(found).toHaveLength(10);
  });

  it('a name survives lines moving: the same code further down the file has the same names', () => {
    const moved = scanSource('src/scenes/Shelf.ts', `\n// a new comment\n\nconst added = 1;\n${SCENE}`);
    expect(moved.map(liftKey)).toEqual(keys);
    expect(moved[0]!.line).toBe(found[0]!.line + 4);
  });
});

describe('the list of lift handlers is held to the code', () => {
  const found = scanSource('src/scenes/Shelf.ts', SCENE);
  const listed: Listed[] = found.map((f) => ({ file: f.file, in: f.in, on: f.on, event: f.event, n: f.n, kind: 'paired', reason: 'made up for the test, long enough to read' }));

  it('a true list has nothing wrong', () => {
    expect(liftProblems(found, listed)).toEqual([]);
  });

  it('a handler in the code that the list does not hold fails, and says which and where', () => {
    const problems = liftProblems(found, listed.slice(1));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('not on tools/hold/lifts.json');
    expect(problems[0]).toContain('Shelf.create#shade.GAMEOBJECT_POINTER_UP#1');
    expect(problems[0]).toContain('line 6');
  });

  it('a listed handler the code no longer has fails', () => {
    const problems = liftProblems(found.slice(1), listed);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('not in the code any more');
  });

  it('a handler that acts on any lift must name its triage entry', () => {
    const anyLift = listed.map((l, i) => (i === 0 ? { ...l, kind: 'any-lift' } : l));
    expect(liftProblems(found, anyLift).join('\n')).toContain('names no triage entry');
    expect(liftProblems(found, anyLift.map((l, i) => (i === 0 ? { ...l, triage: 'soon' } : l))).join('\n')).toContain('names no triage entry');
    expect(liftProblems(found, anyLift.map((l, i) => (i === 0 ? { ...l, triage: 't-105' } : l)))).toEqual([]);
  });

  it('a kind nobody knows, a missing reason and a line listed twice fail', () => {
    expect(liftProblems(found, listed.map((l, i) => (i === 0 ? { ...l, kind: 'fine' } : l))).join('\n')).toContain('no kind');
    expect(liftProblems(found, listed.map((l, i) => (i === 0 ? { ...l, reason: 'ok' } : l))).join('\n')).toContain('no reason');
    expect(liftProblems(found, [...listed, listed[0]!]).join('\n')).toContain('listed twice');
  });
});

describe('tools/hold/lifts.json is true to src today', () => {
  const found: Lift[] = scanLifts(ROOT);
  const listed = file<{ kinds: Record<string, string>; lifts: Listed[] }>('lifts.json');

  it('every lift handler in src is on the list with a kind and a reason, and the list holds no other', () => {
    expect(liftProblems(found, listed.lifts)).toEqual([]);
    expect(found.length).toBeGreaterThan(100);
  });

  it('says what each kind means', () => {
    expect(Object.keys(listed.kinds).sort()).toEqual([...LIFT_KINDS].sort());
  });

  // The rule for new handlers (docs/decisions.md, 2026-12-27): a lift counts only on the thing the press
  // began on. The ones that act on any lift were found on that day; the number only goes down.
  it('no new handler acts on any lift: 32 did when the list was made', () => {
    expect(listed.lifts.filter((l) => l.kind === 'any-lift').length).toBeLessThanOrEqual(32);
  });
});

// ---- the comparison --------------------------------------------------------------------------------------------

/** What the sweep reads off the page after a press; a room with nothing open unless told otherwise. */
const page = (data: Record<string, string> = {}, more: Partial<PageState> = {}): PageState => ({
  scenes: ['world', 'ui'],
  data: { scene: 'world:writing', activity: 'none', gameCard: 'none', card: 'none', camX: '0', camY: '0', ...data },
  book: null,
  ...more,
});
const sig = (data: Record<string, string> = {}, more: Partial<PageState> = {}) => signatureOf(page(data, more));
/** A try that ended the same way 1 s and 3 s after the lift. */
const ended = (data: Record<string, string> = {}, more: Partial<PageState> = {}) => ({ s1: sig(data, more), s3: sig(data, more) });

describe('where the game ended: a signature of kinds', () => {
  it('holds the scene, whether a game is playing, what is open, whether a round was judged, whether the game ended', () => {
    const room = sig();
    expect(room.scene).toBe('world:writing ui+world');
    expect(room.playing).toBe(false);
    expect(room.judged).toBe(false);
    expect(room.ended).toBe(false);
    expect(room.open).toEqual({});

    const card = sig({ gameCard: 'writing/warm-up-lines' });
    expect(card.open).toEqual({ gameCard: 'writing/warm-up-lines' });

    const playing = signatureOf(page({ activity: 'count-tap:play' }, { scenes: ['hub', 'activity', 'ui'], book: { rounds: 0, answered: false, tries: 0 } }));
    expect(playing.playing).toBe(true);
    expect(playing.judged).toBe(false);

    const over = signatureOf(page({ activity: 'count-tap:done', allDone: 'count-tap' }, { book: { rounds: 3, answered: false, tries: 0 } }));
    expect(over.playing).toBe(false);
    expect(over.ended).toBe(true);
  });

  it('a round was judged when the round count or the try count moved: right and wrong are the same kind', () => {
    const right = signatureOf(page({ activity: 'count-tap:play' }, { book: { rounds: 1, answered: false, tries: 0 } }));
    const wrong = signatureOf(page({ activity: 'count-tap:play', hint: 'fewer' }, { book: { rounds: 0, answered: true, tries: 1 } }));
    expect(right.judged).toBe(true);
    expect(wrong.judged).toBe(true);
    expect(sameSignature(right, wrong)).toBe(true);
  });

  it('kinds, not values: another word, another question and another answer spot are the same ending', () => {
    const a = signatureOf(page({ activity: 'letter-tiles:play', word: 'cat', target: '300,400', askCard: 'more', guideRing: '' }));
    const b = signatureOf(page({ activity: 'letter-tiles:play', word: 'dog', target: '520,410', askCard: 'less', guideRing: '10,10' }));
    expect(sameSignature(a, b)).toBe(true);
  });

  it('closed is closed, however the marker says it', () => {
    expect(sameSignature(sig({ gameCard: 'none', map: '0', book: 'closed', walkerTray: 'closed' }), sig({ gameCard: '' }))).toBe(true);
  });

  it(`a scroll offset within ${SCROLL_TOLERANCE} px is the same; further is not`, () => {
    expect(SCROLL_TOLERANCE).toBe(2);
    expect(sameSignature(sig({ camX: '100' }), sig({ camX: '102' }))).toBe(true);
    expect(sameSignature(sig({ camX: '100', camY: '-1' }), sig({ camX: '98', camY: '1' }))).toBe(true);
    expect(sameSignature(sig({ camX: '100' }), sig({ camX: '103' }))).toBe(false);
    expect(sameSignature(sig({ playTrayScroll: '0' }), sig({ playTrayScroll: '240' }))).toBe(false);
  });

  it('two fresh opens do not rest at one offset: a scroll that went the same way from where it was is the same', () => {
    const after = (start: string, end: string) => signatureOf(page({ camX: end }), sig({ camX: start }));
    // Neither press moved the map; it was 46 px further along on the second open.
    expect(sameSignature(after('-1442', '-1442'), after('-1396', '-1396'))).toBe(true);
    // Both walked the guide the same 300 px.
    expect(sameSignature(after('-1442', '-1142'), after('-1396', '-1097'))).toBe(true);
    // One press scrolled and the other did not.
    expect(sameSignature(after('-1442', '-1442'), after('-1396', '-1096'))).toBe(false);
    expect(compareTries({ s1: after('0', '0'), s3: after('0', '0') }, { s1: after('40', '340'), s3: after('40', '340') })).toEqual([
      '3 s after the lift: camX is 0 (it moved 0) after the quick press, 340 (it moved 300) after the held one',
    ]);
  });

  it('a scroll is compared where it comes to rest, 3 s after the lift: at 1 s the map can still be easing', () => {
    const at = (one: string, three: string) => ({ s1: signatureOf(page({ camX: one }), sig({ camX: '83' })), s3: signatureOf(page({ camX: three }), sig({ camX: '83' })) });
    expect(compareTries(at('439', '460'), at('452', '460'))).toEqual([]);
    expect(compareTries(at('439', '460'), at('452', '520'))).toHaveLength(1);
  });

  it('the "again" try starts where the quick one left the guide: its scroll is not compared, what is open still is', () => {
    const quick = { s1: sig({ card: 'christmas', camX: '297' }), s3: sig({ card: 'christmas', camX: '297' }) };
    const again = { s1: sig({ card: 'christmas', camX: '-226' }), s3: sig({ card: 'christmas', camX: '-226' }) };
    expect(compareTries(quick, again)).toHaveLength(1);
    expect(compareTries(quick, again, undefined, { scroll: false })).toEqual([]);
    const shut = { s1: sig({ camX: '-226' }), s3: sig({ camX: '-226' }) };
    expect(compareTries(quick, shut, undefined, { scroll: false })).toEqual(['1 s and 3 s after the lift: card is christmas after the quick press, closed after the held one']);
  });
});

describe('a quick press against a held one', () => {
  it('ends the same: nothing to report', () => {
    expect(compareTries(ended({ gameCard: 'writing/warm-up-lines' }), ended({ gameCard: 'writing/warm-up-lines' }))).toEqual([]);
  });

  it('the name card of 1.1.2: the quick press leaves the card open, the held one finds it closed by the lift', () => {
    const quick = ended({ gameCard: 'writing/warm-up-lines' });
    const again = ended({ gameCard: 'none' });
    const d = compareTries(quick, again);
    expect(d).toEqual(['1 s and 3 s after the lift: gameCard is writing/warm-up-lines after the quick press, closed after the held one']);
  });

  it('answered by the lift: nothing is judged after a quick press, a round is after a held one', () => {
    const playing = { activity: 'more-or-less:play' };
    const quick = ended(playing, { book: { rounds: 0, answered: false, tries: 0 } });
    const held = ended(playing, { book: { rounds: 0, answered: true, tries: 1 } });
    expect(compareTries(quick, held)).toEqual(['1 s and 3 s after the lift: a round was not judged after the quick press, judged after the held one']);
  });

  it('says when: a card that is only slower to close differs at 1 s and not at 3 s', () => {
    const quick = { s1: sig({ book: 'open' }), s3: sig({ book: 'closed' }) };
    const held = { s1: sig({ book: 'closed' }), s3: sig({ book: 'closed' }) };
    expect(compareTries(quick, held)).toEqual(['1 s after the lift: book is open after the quick press, closed after the held one']);
  });

  it('the game left, ended, or went to another screen', () => {
    const quick = ended({ activity: 'count-tap:play' }, { scenes: ['hub', 'activity', 'ui'] });
    const held = ended({ activity: 'none' }, { scenes: ['hub', 'ui'] });
    const d = compareTries(quick, held).join('; ');
    expect(d).toContain('a game is playing after the quick press, not playing after the held one');
    expect(d).toContain('the scene is');
  });

  it('names the two sides as they are told: the 400 ms pass compares with the 150 ms press', () => {
    const d = compareTries(ended({ shop: 'closed' }), ended({ shop: 'open:1' }), { a: 'the 150 ms press', b: 'the 400 ms one' });
    expect(d).toEqual(['1 s and 3 s after the lift: shop is closed after the 150 ms press, open:1 after the 400 ms one']);
  });
});

describe('what a quick press opened, for the "again" try', () => {
  it('a card, a sheet, a panel or a page that has a marker', () => {
    expect(openedBy(sig(), sig({ gameCard: 'writing/warm-up-lines' }))).toEqual(['gameCard']);
    expect(openedBy(sig({ book: 'closed' }), sig({ book: 'open', bookPage: 'play' }))).toEqual(['book', 'bookPage']);
    expect(openedBy(sig({ book: 'open', bookPage: 'play' }), sig({ book: 'open', bookPage: 'stickers' }))).toEqual(['bookPage']);
  });

  it('an answer tile opens nothing: there is no "again" try for it', () => {
    const before = signatureOf(page({ activity: 'count-tap:play' }, { book: { rounds: 0, answered: false, tries: 0 } }));
    const after = signatureOf(page({ activity: 'count-tap:play' }, { book: { rounds: 1, answered: false, tries: 0 } }));
    expect(openedBy(before, after)).toEqual([]);
  });

  it('something that closed is not something opened', () => {
    expect(openedBy(sig({ map: '1' }), sig({ map: '0' }))).toEqual([]);
  });
});

describe('in a game every kind of thing is pressed, not every thing', () => {
  const tile = (letter: string, x: number) => ({ scene: 'activity', type: 'Container', name: `tile-${letter}`, texture: '', label: '', hit: { x, y: 600, w: 96, h: 96 } });
  const things = [
    ...'abcdefghijkl'.split('').map((l, i) => tile(l, 100 + i * 80)),
    { scene: 'activity', type: 'Image', name: 'bee', texture: 'bee-badge', label: '', hit: { x: 900, y: 200, w: 120, h: 120 } },
    { scene: 'activity', type: 'Zone', name: 'activity-close', texture: '', label: '', hit: { x: 1040, y: 150, w: 72, h: 72 } },
  ];

  it('twelve letter tiles are one kind: the first and the last are pressed', () => {
    const picks = sampleKinds(things);
    expect(picks.map((p) => [p.thing.name, p.of])).toEqual([
      ['tile-a', 12],
      ['tile-l', 12],
      ['bee', 1],
      ['activity-close', 1],
    ]);
    expect(picks[0]!.kind).toBe(picks[1]!.kind);
    expect(picks[0]!.nth).toBe(1);
    expect(picks[1]!.nth).toBe(12);
  });

  it('things with one name stem and another size are another kind', () => {
    const picks = sampleKinds([tile('a', 100), tile('b', 200), { ...tile('c', 300), hit: { x: 300, y: 600, w: 240, h: 96 } }]);
    expect(picks.map((p) => p.thing.name)).toEqual(['tile-a', 'tile-b', 'tile-c']);
  });
});

// ---- the known list --------------------------------------------------------------------------------------------

const diff = (where: string, thing: string, tryName: Difference['try'] = 'held', view: Difference['view'] = 'touch'): Difference => ({ where, thing, try: tryName, view, found: 'made up' });
const known = (d: Difference, verdict: Known['verdict'], more: Partial<Known> = {}): Known => ({ ...d, verdict, ...more });
const RAN = { wheres: ['place:writing', 'game:count-tap'], view: 'touch' as const, tries: ['held', 'again', 'long'] as const };

describe('the known list is exact, both ways', () => {
  const sign = diff('place:writing', 'spot-warm-up-lines', 'again');
  const tile = diff('game:count-tap', 'tile', 'held');

  it('the differences found are exactly the list: nothing new, nothing gone', () => {
    const list = [known(sign, 'fault', { triage: 't-102' }), known(tile, 'drag')];
    expect(compareKnown([sign, tile], list, RAN)).toEqual({ fresh: [], gone: [] });
  });

  it('a difference that is not listed is new', () => {
    expect(compareKnown([sign, tile], [known(tile, 'drag')], RAN)).toEqual({ fresh: [sign], gone: [] });
  });

  it('a listed difference that was not found is gone', () => {
    const list = [known(sign, 'fault', { triage: 't-102' }), known(tile, 'drag')];
    expect(compareKnown([tile], list, RAN).gone).toEqual([list[0]]);
  });

  it('the same thing on another try, or with the mouse, is another line', () => {
    expect(differenceKey(sign)).not.toBe(differenceKey({ ...sign, try: 'held' }));
    expect(differenceKey(sign)).not.toBe(differenceKey({ ...sign, view: 'mouse' }));
    expect(compareKnown([{ ...sign, view: 'mouse' }], [known(sign, 'fault', { triage: 't-102' })], { ...RAN, view: 'mouse' }).fresh).toHaveLength(1);
  });

  it('a run of some screens says nothing about the lines of the others, of the other view, or of a try it did not make', () => {
    const elsewhere = known(diff('book:play', 'book-close'), 'harmless', { reason: 'the page turn is still running at 1 s' });
    const mouse = known(diff('place:writing', 'spot-warm-up-lines', 'again', 'mouse'), 'fault', { triage: 't-102' });
    const long = known(diff('place:writing', 'guide', 'long'), 'drag');
    expect(compareKnown([], [elsewhere, mouse], RAN).gone).toEqual([]);
    expect(compareKnown([], [long], { ...RAN, tries: ['held', 'again'] }).gone).toEqual([]);
    expect(compareKnown([], [long], RAN).gone).toEqual([long]);
  });

  it('a thing the run could not compare is not called gone', () => {
    const list = [known(tile, 'drag')];
    expect(compareKnown([], list, { ...RAN, notCompared: [differenceKey(tile)] }).gone).toEqual([]);
  });
});

describe('every line of the known list has a verdict a reader can check', () => {
  const d = diff('place:writing', 'spot-warm-up-lines', 'again');

  it('fault with its triage entry, drag, or harmless with a reason', () => {
    expect(VERDICTS).toEqual(['fault', 'drag', 'harmless']);
    expect(knownProblems([known(d, 'fault', { triage: 't-102' }), known(diff('game:count-tap', 'tile'), 'drag'), known(diff('book:play', 'x'), 'harmless', { reason: 'a press animation still running at 1 s' })])).toEqual([]);
  });

  it('a fault with no triage entry, a harmless line with no reason, no verdict and a line listed twice fail', () => {
    expect(knownProblems([known(d, 'fault')]).join('\n')).toContain('triage');
    expect(knownProblems([known(d, 'harmless')]).join('\n')).toContain('reason');
    expect(knownProblems([{ ...d } as Known]).join('\n')).toContain('verdict');
    expect(knownProblems([known(d, 'drag'), known(d, 'drag')]).join('\n')).toContain('twice');
  });

  it('tools/hold/known.json has nothing wrong', () => {
    const list = file<{ differences: Known[] }>('known.json').differences;
    expect(knownProblems(list)).toEqual([]);
  });
});
