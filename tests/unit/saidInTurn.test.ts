import { describe, expect, it } from 'vitest';
import { buildCatalog, LinePlayer, type Line } from '../../src/core/lines';
import { SaidInTurn, type TurnVoice } from '../../src/core/saidInTurn';

/*
 * Sight word memory, ruling M10 (backlog t-118): a card's word is never cut by the next card's
 * word. The word of a card that turns while another word is being said waits, and is said right
 * after it; at most one waits; "A match!" is dropped when its word has to wait; a word is not said
 * for a card that has flipped back by the time its turn comes.
 */

/** A voice that says one line at a time, as the panel's chain does: a new chain cuts the one before it. */
function voice(): TurnVoice & { said: string[]; cut: string[]; end(): void; other(id: string): void } {
  let now: string | null = null;
  let chain: { ids: readonly string[]; at: number; then: () => void } | null = null;
  const v = {
    said: [] as string[],
    /** Lines that were cut before they ended. */
    cut: [] as string[],
    speaking: () => now,
    chain(ids: readonly string[], then: () => void): void {
      if (now !== null) v.cut.push(now);
      chain = { ids, at: 0, then };
      now = ids[0] ?? null;
      if (now !== null) v.said.push(now);
    },
    /** The line being said ends. */
    end(): void {
      const c = chain;
      if (!c || now === null) return;
      now = null;
      c.at++;
      if (c.at < c.ids.length) {
        now = c.ids[c.at]!;
        v.said.push(now);
        return;
      }
      chain = null;
      c.then();
    },
    /** Something else speaks (the guide's button): it cuts our chain, whose `then` never runs. */
    other(id: string): void {
      if (now !== null) v.cut.push(now);
      chain = null;
      now = id;
      v.said.push(id);
    },
  };
  return v;
}

describe('words said in turn (sight word memory)', () => {
  it('a word with nothing being said is said at once', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    s.word('said');
    expect(v.said).toEqual(['said']);
    expect(s.busy).toBe(true);
    v.end();
    expect(s.busy).toBe(false);
    s.word('the');
    expect(v.said).toEqual(['said', 'the']);
    expect(v.cut).toEqual([]);
  });

  it('a word asked for while another is being said waits, and is said right after it: nothing is cut', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    s.word('said');
    s.word('the');
    expect(v.said).toEqual(['said']);
    expect(s.waiting).toBe('the');
    v.end();
    expect(v.said).toEqual(['said', 'the']);
    expect(s.waiting).toBeNull();
    expect(v.cut).toEqual([]);
  });

  it('at most one waits: a newer word takes the waiting one\'s place', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    s.word('said');
    s.word('the');
    s.word('was');
    s.word('you');
    expect(s.waiting).toBe('you');
    v.end();
    v.end();
    v.end();
    expect(v.said).toEqual(['said', 'you']);
    expect(v.cut).toEqual([]);
  });

  it('a fast tapper: twelve cards turned while words are being said, and every word that starts is heard to its end', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    for (let i = 0; i < 12; i++) {
      s.word(`w${i}`);
      // A word lasts three taps.
      if (i % 3 === 2) v.end();
    }
    v.end();
    v.end();
    expect(v.cut).toEqual([]);
    expect(v.said[0]).toBe('w0');
    expect(v.said.at(-1)).toBe('w11');
    expect(v.said.length).toBeLessThan(12);
  });

  it('a pair with nothing being said: "A match!" and then its word', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    s.pair('match', 'said');
    expect(v.said).toEqual(['match']);
    v.end();
    expect(v.said).toEqual(['match', 'said']);
    expect(s.busy).toBe(true);
    v.end();
    expect(s.busy).toBe(false);
  });

  it('a pair while a word is being said: "A match!" is dropped, and the pair\'s word is said after the word', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    s.word('said');
    s.pair('match', 'said');
    expect(s.waiting).toBe('said');
    v.end();
    v.end();
    expect(v.said).toEqual(['said', 'said']);
    expect(v.cut).toEqual([]);
  });

  it('a card turned while "A match!" or the pair\'s word is being said waits for both', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    s.pair('match', 'said');
    s.word('the');
    v.end();
    s.word('was');
    expect(v.said).toEqual(['match', 'said']);
    v.end();
    expect(v.said).toEqual(['match', 'said', 'was']);
    expect(v.cut).toEqual([]);
  });

  it('a word is not said for a card that has flipped back by the time its turn comes', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    let up = true;
    s.word('said');
    s.word('the', () => up);
    up = false;
    v.end();
    expect(v.said).toEqual(['said']);
    expect(s.waiting).toBeNull();
    expect(s.busy).toBe(false);
  });

  it('`then` runs after the word was said, also when it had to wait, and also when its card had flipped back', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    const ran: string[] = [];
    s.word('said', undefined, () => ran.push('said'));
    s.word('the', () => true, () => ran.push('the'));
    expect(ran).toEqual([]);
    v.end();
    expect(ran).toEqual(['said']);
    v.end();
    expect(ran).toEqual(['said', 'the']);
    s.word('was');
    s.word('you', () => false, () => ran.push('you'));
    v.end();
    expect(ran).toEqual(['said', 'the', 'you']);
    expect(v.said).toEqual(['said', 'the', 'was']);
  });

  it('something else that speaks cuts as before, and a word after it is said at once: the one that waited is gone', () => {
    const v = voice();
    const s = new SaidInTurn(v);
    s.word('said');
    s.word('the');
    v.other('guide');
    expect(s.busy).toBe(false);
    s.word('was');
    expect(s.waiting).toBeNull();
    expect(v.said).toEqual(['said', 'guide', 'was']);
    v.end();
    expect(v.said).toEqual(['said', 'guide', 'was']);
  });

  it('with the sound off nothing is being said, so nothing waits', () => {
    const thens: (() => void)[] = [];
    const quiet: TurnVoice = { speaking: () => null, chain: (_ids, then) => void thens.push(then) };
    const s = new SaidInTurn(quiet);
    s.word('said');
    s.word('the');
    expect(s.waiting).toBeNull();
    expect(thens.length).toBe(2);
  });
});

describe('words said in turn, over the game\'s own line player', () => {
  const catalog = buildCatalog({
    '/content/lines/words.json': { lines: { 'sight.make': { text: 'Make.' }, 'sight.where': { text: 'Where.' }, match: { text: 'A match!' } } },
  });
  const MAKE = 'words.sight.make';
  const WHERE = 'words.sight.where';

  /** The real line player, a voice whose lines end when the test says, and the panel's chain (ActivityScene.runChain). */
  function panel(): { said: SaidInTurn; spoken: string[]; cut: string[]; end(): void } {
    const spoken: string[] = [];
    const cut: string[] = [];
    let live: { id: string; onEnd: () => void } | null = null;
    const voice = {
      speak(line: Line, onEnd: () => void): void {
        spoken.push(line.id);
        live = { id: line.id, onEnd };
      },
      cancel(): void {
        if (live) cut.push(live.id);
        live = null;
      },
    };
    const lines = new LinePlayer(catalog, voice, { unlocked: true, muted: false, onMuteChange: () => () => undefined });
    let chain = 0;
    const runChain = (ids: readonly string[], then: () => void): void => {
      const token = ++chain;
      const next = (i: number): void => {
        if (token !== chain) return;
        if (i >= ids.length) return then();
        const id = ids[i]!;
        lines.say(id);
        const off = lines.onSpeak((l, speaking) => {
          if (l.id !== id || speaking) return;
          off();
          next(i + 1);
        });
      };
      next(0);
    };
    return {
      said: new SaidInTurn({ speaking: () => lines.speaking?.id ?? null, chain: runChain }),
      spoken,
      cut,
      end(): void {
        const was = live;
        live = null;
        was?.onEnd();
      },
    };
  }

  it('the same word twice in a row (a card, then its pair): the second saying is heard out, and the next card\'s word waits for it', () => {
    const p = panel();
    p.said.word(MAKE);
    // Its pair is found while the word is being said: "A match!" is dropped and the word waits.
    p.said.pair('words.match', MAKE);
    p.end();
    expect(p.spoken).toEqual([MAKE, MAKE]);
    // The word is being said the second time. It was taken as ended at once before the line player
    // was fixed (a listener added while a line's end was announced heard that end too).
    expect(p.said.busy).toBe(true);
    p.said.word(WHERE);
    expect(p.said.waiting).toBe(WHERE);
    expect(p.cut).toEqual([]);
    p.end();
    expect(p.spoken).toEqual([MAKE, MAKE, WHERE]);
    p.end();
    expect(p.cut).toEqual([]);
    expect(p.said.busy).toBe(false);
  });

  it('a fast tapper over the line player: whatever she turns, no word is cut', () => {
    const p = panel();
    const words = [MAKE, WHERE, MAKE, MAKE, WHERE, WHERE, MAKE];
    words.forEach((w, k) => {
      if (k % 2) p.said.pair('words.match', w);
      else p.said.word(w);
      if (k % 3 === 2) p.end();
    });
    for (let k = 0; k < 6; k++) p.end();
    expect(p.cut).toEqual([]);
    expect(p.said.busy).toBe(false);
  });
});
