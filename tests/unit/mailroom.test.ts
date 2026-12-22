import { describe, expect, it } from 'vitest';
import {
  CARD, DEEP_GOALS, LIGHT_GOALS, MAIL, Mailroom, friends, initialOf, parseCard, parseMailroom, places, stampChoices,
} from '../../src/core/lantern/mailroom';
import { LINES } from '../../src/content';

/** Play Guided Light through: three stamps, the bag, the shelf, the seal presses, then the mail slot. */
function playLight(m: Mailroom) {
  for (const goal of LIGHT_GOALS) {
    if (goal.kind === 'stamp') expect(m.stamp(goal.place)).toBe('good');
    if (goal.kind === 'bag') expect(m.bag(goal.color)).toBe('good');
    if (goal.kind === 'shelf') expect(m.shelf(goal.size)).toBe('good');
    if (goal.kind === 'seal') for (let i = 0; i < goal.beats; i++) expect(m.seal()).toBe('good');
  }
  expect(m.phase).toBe('send');
  expect(m.send()).toBe('good');
}

function playDeeper(m: Mailroom) {
  for (const goal of DEEP_GOALS) {
    if (goal.kind === 'address') expect(m.deliver(goal.to)).toBe('good');
    else while (m.phase === 'postage') expect(m.pay(goal.stars - m.stars >= 2 ? 2 : 1)).toBe('good');
  }
  expect(m.send()).toBe('good');
}

describe('the mailroom rules', () => {
  it('every friend has a different first letter, and every cue has a spoken line', () => {
    expect(new Set(Object.values(initialOf)).size).toBe(friends.length);
    for (const f of friends) expect(initialOf[f]).toBe(f[0].toUpperCase());
    const m = new Mailroom();
    const cues = new Set<string>();
    const note = () => cues.add(m.cue);
    note();
    for (const goal of LIGHT_GOALS) {
      if (goal.kind === 'stamp') m.stamp(goal.place);
      if (goal.kind === 'bag') m.bag(goal.color);
      if (goal.kind === 'shelf') m.shelf(goal.size);
      if (goal.kind === 'seal') for (let i = 0; i < goal.beats; i++) { m.seal(); note(); }
      note();
    }
    m.send();
    m.next();
    note();
    for (const goal of DEEP_GOALS) {
      if (goal.kind === 'address') m.deliver(goal.to);
      else while (m.phase === 'postage') m.pay(1);
      note();
    }
    m.send();
    m.next();
    note();
    for (const c of [...cues, 'light', 'deeper', 'over', 'sent', 'squish', 'delivered', 'help', 'empty', 'full', 'fresh']) {
      expect(LINES.has('mailroom.' + c), c).toBe(true);
    }
  });

  it('offers three different stamps with the asked one moving around', () => {
    const at = new Set<number>();
    LIGHT_GOALS.forEach((goal, step) => {
      if (goal.kind !== 'stamp') return;
      const list = stampChoices(goal.place, step);
      expect(new Set(list).size).toBe(3);
      expect(list.filter((p) => p === goal.place)).toHaveLength(1);
      at.add(list.indexOf(goal.place));
    });
    expect(at.size).toBeGreaterThan(1);
  });

  it('Guided Light: a wrong stamp, bag or shelf just repeats the cue, then the mail words are learned', () => {
    const m = new Mailroom();
    expect(m.cue).toBe('stamp-pond');
    expect(m.stamp('pier')).toBe('wrong');
    expect(m.bag('blue')).toBe('wrong');
    expect(m.deliver('pipkin')).toBe('wrong');
    expect(m.wash('rose')).toBe('wrong');
    expect(m.stamp('pond')).toBe('good');
    expect(m.card.stamp).toBe('pond');
    m.stamp('bridge');
    m.stamp('garden');
    expect(m.cue).toBe('bag-blue');
    expect(m.bag('red')).toBe('wrong');
    expect(m.bag('blue')).toBe('good');
    expect(m.shelf('small')).toBe('wrong');
    expect(m.shelf('big')).toBe('good');
    expect(m.cue).toBe('seal');
    expect(m.send()).toBe('wrong');
    m.seal();
    expect(m.cue).toBe('press');
    m.seal();
    m.seal();
    expect(m.card.seal).toBe('brass');
    expect(m.cue).toBe('send');
    expect(m.send()).toBe('good');
    expect(m.finished).toBe(true);
    m.next();
    expect(m.done).toBe(1);
    expect(m.level).toBe(1);
    expect(m.cue).toBe('to-pipkin');
  });

  it('Guided Deeper: addresses by first letter and pays exact postage, then opens free play', () => {
    const m = new Mailroom({ done: 1, mail: [] });
    expect(m.card.stamp).toBeDefined();
    expect(m.deliver('luma')).toBe('wrong');
    expect(m.deliver('pipkin')).toBe('good');
    expect(m.mail.map((l) => l.to)).toEqual(['pipkin']);
    expect(m.deliver('luma')).toBe('good');
    expect(m.cue).toBe('postage-3');
    expect(m.pay(2)).toBe('good');
    expect(m.stars).toBe(2);
    // Two more would make four: too many, refused.
    expect(m.pay(2)).toBe('wrong');
    expect(m.pay(3)).toBe('wrong');
    expect(m.pay(1)).toBe('good');
    expect(m.stars).toBe(0);
    expect(m.cue).toBe('to-fern');
    expect(m.deliver('fern')).toBe('good');
    expect(m.cue).toBe('postage-5');
    m.pay(2);
    m.pay(2);
    m.pay(1);
    expect(m.phase).toBe('send');
    m.send();
    m.next();
    expect(m.done).toBe(2);
    expect(m.free).toBe(true);
    expect(m.cue).toBe('free');
  });

  it('free play decorates any card and delivers it to any cubby', () => {
    const m = new Mailroom({ done: 2, mail: [] });
    expect(m.deliver('wick')).toBe('wrong');
    expect(m.wash('meadow')).toBe('changed');
    for (let i = 0; i < CARD; i++) expect(m.sticker('star')).toBe('changed');
    expect(m.sticker('moon')).toBe('wrong');
    expect(m.peel(0)).toBe('changed');
    expect(m.peel(CARD)).toBe('wrong');
    expect(m.stamp('pier')).toBe('changed');
    expect(m.stamp('pier')).toBe('changed');
    expect(m.card.stamp).toBeUndefined();
    m.stamp('tree');
    expect(m.seal('red')).toBe('changed');
    expect(m.deliver('wick')).toBe('good');
    expect(m.delivered?.to).toBe('wick');
    expect(m.delivered?.card).toMatchObject({ wash: 'meadow', stamp: 'tree', seal: 'red' });
    expect(m.card.stickers).toHaveLength(0);
    for (let i = 0; i < MAIL + 3; i++) {
      m.sticker('heart');
      m.deliver(friends[i % friends.length]);
    }
    expect(m.mail).toHaveLength(MAIL);
    m.sticker('gift');
    expect(m.fresh()).toBe(true);
    expect(m.card.stickers).toHaveLength(0);
  });

  it('switches modes without losing finished lessons, and a lesson never empties the card', () => {
    const m = new Mailroom();
    expect(m.fresh()).toBe(false);
    m.switchMode();
    expect(m.free).toBe(true);
    m.switchMode();
    expect(m.free).toBe(false);
    expect(m.cue).toBe('stamp-pond');
    playLight(m);
    m.next();
    playDeeper(m);
    m.next();
    expect(m.save().done).toBe(2);
    m.switchMode();
    expect(m.level).toBe(0);
    expect(m.cue).toBe('stamp-pond');
  });

  it('parses saves defensively', () => {
    expect(parseMailroom(undefined)).toBeUndefined();
    expect(parseMailroom({ done: 0, mail: [] })).toBeUndefined();
    expect(parseMailroom({ done: 7, mail: 'x' })).toBeUndefined();
    const save = parseMailroom({
      done: 2,
      mail: [
        { to: 'luma', card: { wash: 'sun', stickers: ['moon', 'robot', 'star'], stamp: 'pond', seal: 'blue' } },
        { to: 'nobody', card: {} },
        { to: 'fern', card: null },
        { to: 'wick', card: { wash: 'plaid', stamp: 'moon', seal: 'green' } },
      ],
    });
    expect(save).toEqual({
      done: 2,
      mail: [
        { to: 'luma', card: { wash: 'sun', stickers: ['moon', 'star'], stamp: 'pond', seal: 'blue' } },
        { to: 'wick', card: { wash: 'sky', stickers: [] } },
      ],
    });
    expect(parseCard({ stickers: Array(20).fill('heart') })?.stickers).toHaveLength(CARD);
    const many = Array.from({ length: MAIL + 5 }, (_, i) => ({ to: friends[i % friends.length], card: { stamp: places[0] } }));
    expect(parseMailroom({ done: 1, mail: many })?.mail).toHaveLength(MAIL);
  });

  it('a saved game picks up where it left off', () => {
    const m = new Mailroom({ done: 2, mail: [] });
    m.sticker('bird');
    m.deliver('mallow');
    const again = new Mailroom(parseMailroom(m.save()));
    expect(again.free).toBe(true);
    expect(again.mail).toEqual([{ to: 'mallow', card: { wash: 'sky', stickers: ['bird'] } }]);
  });
});
