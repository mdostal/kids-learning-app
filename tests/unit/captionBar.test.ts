import { describe, expect, it } from 'vitest';
import { ACTIVITY_NAME } from '../../src/core/layout';
import { CAPTION, holdMs, minMs } from '../../src/core/captions';
import { buildCatalog, LinePlayer, type Line, type SpeakGate, type Voice } from '../../src/core/lines';
import { freeSpot, nudgeSpot } from '../../src/core/stickerPlay';
import { CaptionBar } from '../../src/ui/captionBar';

const catalog = buildCatalog({
  'content/lines/guide.json': {
    lines: {
      hello: { text: 'Hello there!' },
      book: { text: 'Here are your stickers.' },
      name: { text: '{name}, look!' },
    },
  },
});

function gate(over: Partial<SpeakGate> = {}): SpeakGate & { muted: boolean; unlocked: boolean } {
  return { unlocked: true, muted: false, onMuteChange: () => () => {}, ...over } as SpeakGate & { muted: boolean; unlocked: boolean };
}

/** A voice that finishes only when the test says so. */
function heldVoice(): Voice & { end(): void } {
  let done: (() => void) | null = null;
  return {
    speak: (_l: Line, onEnd: () => void) => {
      done = onEnd;
    },
    cancel: () => {},
    end: () => done?.(),
  };
}

describe('LinePlayer captions: every line asked for, spoken or not', () => {
  it('hears a spoken line, and a line asked for while muted or before the first tap (said() is false then)', () => {
    const g = gate();
    const lines = new LinePlayer(catalog, heldVoice(), g);
    const heard: string[] = [];
    lines.onCaption((l, spoken) => heard.push(`${l.text}|${spoken}`));
    expect(lines.say('guide.hello')).toBe(true);
    g.muted = true;
    expect(lines.say('guide.book')).toBe(false);
    g.muted = false;
    g.unlocked = false;
    expect(lines.say('guide.hello')).toBe(false);
    expect(heard).toEqual(['Hello there!|true', 'Here are your stickers.|false', 'Hello there!|false']);
  });

  it('gives the caption the words with the child’s name filled in, and stops hearing once unsubscribed', () => {
    const lines = new LinePlayer(catalog, heldVoice(), gate());
    lines.setSlot('name', 'Mia');
    const heard: string[] = [];
    const off = lines.onCaption((l) => heard.push(l.text));
    lines.say('guide.name');
    off();
    lines.say('guide.hello');
    expect(heard).toEqual(['Mia, look!']);
  });
});

/** A caption bar on a fake clock. */
function bar(opts: { captions?: boolean; muted?: boolean; plate?: boolean } = {}) {
  const g = gate({ muted: opts.muted ?? false });
  const voice = heldVoice();
  const lines = new LinePlayer(catalog, voice, g);
  const state: Record<string, string> = {};
  let now = 0;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let next = 1;
  const settings = { captions: opts.captions ?? false, plate: opts.plate ?? false };
  const host = document.createElement('div');
  const captions = new CaptionBar(host, {
    onCaption: (fn) => lines.onCaption(fn),
    onSpeak: (fn) => lines.onSpeak(fn),
    captions: () => settings.captions,
    muted: () => g.muted,
    plate: () => settings.plate,
    mark: (k, v) => {
      state[k] = v;
    },
    now: () => now,
    setTimer: (fn, ms) => {
      const id = next++;
      timers.push({ at: now + ms, fn, id });
      return id;
    },
    clearTimer: (id) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  const advance = (ms: number) => {
    now += ms;
    for (;;) {
      const due = timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers.splice(timers.indexOf(due), 1);
      due.fn();
    }
  };
  const bubble = host.querySelector<HTMLElement>('.cap-bubble')!;
  return { lines, voice, g, state, advance, bubble, host, settings, captions };
}

describe('the caption bubble', () => {
  it('shows nothing by default with the sound on', () => {
    const b = bar();
    b.lines.say('guide.hello');
    expect(b.state.caption).toBe('none');
    expect(b.bubble.hidden).toBe(true);
  });

  it('shows the words while muted, with its sound-wave mark, then goes after the hold time', () => {
    const b = bar({ muted: true });
    b.lines.say('guide.book');
    expect(b.state.caption).toBe('Here are your stickers.');
    expect(b.state.captionPlace).toBe('bar');
    expect(b.bubble.hidden).toBe(false);
    expect(b.bubble.querySelector('.cap-wave svg')).not.toBeNull();
    expect(b.host.querySelector('#a11y-captions')?.getAttribute('aria-hidden')).toBe('true');
    b.advance(holdMs('Here are your stickers.') - 1);
    expect(b.state.caption).toBe('Here are your stickers.');
    b.advance(2);
    expect(b.state.caption).toBe('none');
    expect(b.bubble.hidden).toBe(true);
  });

  it('with the grown-ups’ switch on, follows the voice: up while it talks, gone a moment after', () => {
    const b = bar({ captions: true });
    b.lines.say('guide.book');
    expect(b.state.caption).toBe('Here are your stickers.');
    b.advance(7000); // a slow voice still talking: the words stay
    expect(b.state.caption).toBe('Here are your stickers.');
    b.voice.end();
    b.advance(599);
    expect(b.state.caption).toBe('Here are your stickers.');
    b.advance(2);
    expect(b.state.caption).toBe('none');
  });

  it('a quick voice still leaves the words up long enough to read', () => {
    const b = bar({ captions: true });
    b.lines.say('guide.hello');
    b.advance(100);
    b.voice.end();
    b.advance(minMs('Hello there!') - 101);
    expect(b.state.caption).toBe('Hello there!');
    b.advance(2);
    expect(b.state.caption).toBe('none');
  });

  it('a new line takes over at once', () => {
    const b = bar({ muted: true });
    b.lines.say('guide.hello');
    b.advance(500);
    b.lines.say('guide.book');
    expect(b.state.caption).toBe('Here are your stickers.');
    b.advance(holdMs('Hello there!'));
    expect(b.state.caption).toBe('Here are your stickers.');
  });

  it('moves down under an open game’s name plate, never over it, and back up when the plate goes', () => {
    const b = bar({ muted: true, plate: true });
    b.lines.say('guide.book');
    expect(b.state.caption).toBe('Here are your stickers.');
    expect(b.state.captionPlace).toBe('under-plate');
    expect(b.bubble.hidden).toBe(false);
    expect(parseFloat(b.bubble.style.top)).toBeGreaterThanOrEqual(ACTIVITY_NAME.y + ACTIVITY_NAME.height / 2);
    b.settings.plate = false;
    b.captions.place();
    expect(b.state.captionPlace).toBe('bar');
    expect(b.bubble.hidden).toBe(false);
    expect(parseFloat(b.bubble.style.top)).toBe(CAPTION.box.top);
  });
});

describe('putting a sticker on the page without dragging', () => {
  it('starts near the middle of an empty page, and goes to the emptiest spot after that', () => {
    const first = freeSpot([]);
    expect(Math.abs(first.x - 0.5)).toBeLessThan(0.01);
    expect(Math.abs(first.y - 0.5)).toBeLessThan(0.15);
    const second = freeSpot([first]);
    expect(Math.hypot((second.x - first.x) * 1.6, second.y - first.y)).toBeGreaterThan(0.5);
    // Never on top of one already there, and always inside the page's edges.
    const placed = [first, second];
    for (let i = 0; i < 20; i++) {
      const s = freeSpot(placed);
      expect(placed.some((p) => p.x === s.x && p.y === s.y) && placed.length < 28).toBe(false);
      expect(s.x).toBeGreaterThan(0.05);
      expect(s.x).toBeLessThan(0.95);
      expect(s.y).toBeGreaterThan(0.1);
      expect(s.y).toBeLessThan(0.9);
      placed.push(s);
    }
  });

  it('moves a placed sticker a step with the arrow keys, and never off the page', () => {
    expect(nudgeSpot({ x: 0.5, y: 0.5 }, 1, 0)).toEqual({ x: 0.55, y: 0.5 });
    expect(nudgeSpot({ x: 0.5, y: 0.5 }, 0, -1)).toEqual({ x: 0.5, y: 0.45 });
    expect(nudgeSpot({ x: 0.93, y: 0.91 }, 1, 1)).toEqual({ x: 0.94, y: 0.92 });
    expect(nudgeSpot({ x: 0.07, y: 0.09 }, -1, -1)).toEqual({ x: 0.06, y: 0.08 });
  });
});
