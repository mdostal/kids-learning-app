import { HOME_NAME_LINES } from '../../src/core/book';
import { SOUND_HINTS } from '../../src/core/soundHints';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildCatalog,
  ClipVoice,
  type ClipAudio,
  LinePlayer,
  linesWithPrefix,
  NativeTtsVoice,
  type NativeSpeaker,
  TtsVoice,
  type Line,
  type SpeakGate,
  type SpeechLike,
  type Voice,
} from '../../src/core/lines';
import { LINES } from '../../src/content';
import { REAL_PLACES } from '../../src/core/geography';
import { CHINA_LINES } from '../../src/core/villages/china';
import { JAPAN_LINES } from '../../src/core/villages/japan';
import { KOREA_LINES } from '../../src/core/villages/korea';
import { DIWALI_LINES } from '../../src/core/villages/diwali';
import { GREECE_LINES } from '../../src/core/villages/greece';
import { FINLAND_LINES } from '../../src/core/villages/finland';
import { ITALY_LINES } from '../../src/core/villages/italy';
import { NORWAY_LINES } from '../../src/core/villages/norway';
import { ERRAND_LINES } from '../../src/core/lantern/errands';
import { WORLDS, worldLines } from '../../src/core/worlds';

const LINES_DIR = 'content/lines';

function fakeGate(unlocked = true, muted = false) {
  const listeners = new Set<(m: boolean) => void>();
  const gate = {
    unlocked,
    muted,
    onMuteChange: (fn: (m: boolean) => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setMuted(m: boolean) {
      gate.muted = m;
      listeners.forEach((fn) => fn(m));
    },
  };
  return gate satisfies SpeakGate;
}

function fakeVoice() {
  const voice = {
    spoken: [] as string[],
    cancels: 0,
    pending: [] as (() => void)[],
    speak: vi.fn((line: Line, onEnd: () => void) => {
      voice.spoken.push(line.id);
      voice.pending.push(onEnd);
    }),
    cancel: vi.fn(() => void voice.cancels++),
    finishAll() {
      voice.pending.splice(0).forEach((fn) => fn());
    },
  };
  return voice satisfies Voice;
}

const catalog = buildCatalog({
  '/content/lines/guide.json': { lines: { hi: { text: 'Hi!' }, 'hello.1': { text: 'One' }, 'hello.2': { text: 'Two' } } },
  '/content/lines/worlds.json': { lines: { 'stub.arrive': { text: 'Sunny!', audio: 'voice/stub-arrive.mp3' } } },
});

describe('LinePlayer listeners', () => {
  it('a listener added while a line\'s end is being told does not hear that end; one removed meanwhile is not called', () => {
    const voice = fakeVoice();
    const player = new LinePlayer(catalog, voice, fakeGate());
    const late: string[] = [];
    const removed: string[] = [];
    const offRemoved: { off?: () => void } = {};
    let again = false;
    player.onSpeak((l, speaking) => {
      if (speaking || l.id !== 'guide.hi') return;
      // As a chain does: on the end of a line, say the next (here the same line again) and listen for its end.
      offRemoved.off?.();
      if (again) return;
      again = true;
      player.say('guide.hi');
      player.onSpeak((l2, sp) => void (!sp && late.push(l2.id)));
    });
    offRemoved.off = player.onSpeak((l) => void removed.push(l.id));
    player.say('guide.hi');
    removed.length = 0;
    voice.pending.shift()!();
    // The first saying ended: the late listener was added during that end and did not hear it.
    expect(late).toEqual([]);
    expect(removed).toEqual([]);
    expect(player.speaking?.id).toBe('guide.hi');
    // The second saying ends: now it hears it.
    voice.pending.shift()!();
    expect(late).toEqual(['guide.hi']);
    expect(player.speaking).toBeNull();
  });
});

describe('buildCatalog', () => {
  it('names lines "<file>.<key>" and keeps text and audio', () => {
    expect([...catalog.keys()].sort()).toEqual(['guide.hello.1', 'guide.hello.2', 'guide.hi', 'worlds.stub.arrive']);
    expect(catalog.get('guide.hi')).toEqual({ id: 'guide.hi', text: 'Hi!' });
    expect(catalog.get('worlds.stub.arrive')?.audio).toBe('voice/stub-arrive.mp3');
  });

  it('rejects empty text, bad keys, bad audio and missing "lines", listing every problem', () => {
    let message = '';
    try {
      buildCatalog({
        'a.json': { lines: { ok: { text: 'fine' }, empty: { text: '  ' }, 'Bad Key': { text: 'x' }, clip: { text: 'x', audio: 3 } } },
        'b.json': { nope: {} },
        'Weird File.json': { lines: {} },
      });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('a.empty: needs non-empty "text"');
    expect(message).toContain('a.Bad Key: keys are lowercase');
    expect(message).toContain('a.clip: "audio" must be a path');
    expect(message).toContain('b.json: needs a "lines" object');
    expect(message).toContain('Weird File.json');
  });

  it('linesWithPrefix finds a group of variants', () => {
    expect(linesWithPrefix(catalog, 'guide.hello.')).toEqual(['guide.hello.1', 'guide.hello.2']);
  });
});

describe('LinePlayer', () => {
  it('fills a {name} slot from memory, and an unset slot says nothing', () => {
    const texts: string[] = [];
    const audio: (string | undefined)[] = [];
    const voice = {
      speak: (l: { text: string; audio?: string }, end: () => void) => {
        texts.push(l.text);
        audio.push(l.audio);
        end();
      },
      cancel: () => undefined,
    };
    const slotted = buildCatalog({ '/content/lines/a.json': { lines: { 'name.say': { text: '{name}! This is your name.', audio: 'x.mp3' } } } });
    const player = new LinePlayer(slotted, voice, fakeGate());
    player.say('a.name.say');
    player.setSlot('name', 'Mia');
    player.say('a.name.say');
    player.setSlot('name', '');
    player.say('a.name.say');
    expect(texts).toEqual(['! This is your name.', 'Mia! This is your name.', '! This is your name.']);
    // A slotted line is never a recording (the clip could not say the name).
    expect(audio).toEqual([undefined, undefined, undefined]);
  });

  it('stays silent before the first tap', () => {
    const voice = fakeVoice();
    const player = new LinePlayer(catalog, voice, fakeGate(false));
    expect(player.say('guide.hi')).toBe(false);
    expect(voice.speak).not.toHaveBeenCalled();
  });

  it('stays silent while muted, and muting stops the line being spoken', () => {
    const voice = fakeVoice();
    const gate = fakeGate();
    const player = new LinePlayer(catalog, voice, gate);
    expect(player.say('guide.hi')).toBe(true);
    expect(player.speaking?.id).toBe('guide.hi');
    gate.setMuted(true);
    expect(voice.cancels).toBe(1);
    expect(player.speaking).toBeNull();
    expect(player.say('guide.hi')).toBe(false);
    expect(voice.spoken).toEqual(['guide.hi']);
  });

  it('speaks through the voice and tells listeners when it starts and ends', () => {
    const voice = fakeVoice();
    const player = new LinePlayer(catalog, voice, fakeGate());
    const events: string[] = [];
    player.onSpeak((line, on) => events.push(`${line.id}:${on ? 'start' : 'end'}`));
    player.say('guide.hi');
    voice.finishAll();
    expect(events).toEqual(['guide.hi:start', 'guide.hi:end']);
    expect(player.speaking).toBeNull();
  });

  it('a new line interrupts the old one; the old one ending late changes nothing', () => {
    const voice = fakeVoice();
    const player = new LinePlayer(catalog, voice, fakeGate());
    player.say('guide.hi');
    player.say('guide.hello.1');
    expect(voice.cancels).toBe(1);
    voice.pending[0](); // the interrupted line's late "end"
    expect(player.speaking?.id).toBe('guide.hello.1');
  });

  it('throws on an unknown line id, even before the first tap', () => {
    const player = new LinePlayer(catalog, fakeVoice(), fakeGate(false));
    expect(() => player.say('guide.nope')).toThrow(/Unknown line id "guide.nope"/);
  });

  it('sayOneOf picks a variant', () => {
    const voice = fakeVoice();
    const player = new LinePlayer(catalog, voice, fakeGate());
    player.sayOneOf(['guide.hello.1', 'guide.hello.2'], () => 1);
    expect(voice.spoken).toEqual(['guide.hello.2']);
    expect(player.sayOneOf([])).toBe(false);
  });

  it('the voice can be swapped without changing callers', () => {
    const a = fakeVoice();
    const b = fakeVoice();
    const player = new LinePlayer(catalog, a, fakeGate());
    player.say('guide.hi');
    player.setVoice(b);
    expect(a.cancels).toBe(1);
    player.say('guide.hi');
    expect(b.spoken).toEqual(['guide.hi']);
  });
});

describe('TtsVoice (placeholder)', () => {
  function fakeSynth() {
    const synth = { spoken: [] as SpeechSynthesisUtterance[], speak: vi.fn((u) => void synth.spoken.push(u)), cancel: vi.fn() };
    return synth satisfies SpeechLike;
  }
  const utter = (text: string) => ({ text }) as unknown as SpeechSynthesisUtterance;

  it('speaks the line text with a gentle rate and calls onEnd once', () => {
    const synth = fakeSynth();
    const onEnd = vi.fn();
    new TtsVoice(synth, utter).speak({ id: 'x', text: 'Hello' }, onEnd);
    const u = synth.spoken[0];
    expect(u.text).toBe('Hello');
    expect(u.rate).toBeLessThan(1);
    u.onend?.({} as SpeechSynthesisEvent);
    u.onerror?.({} as SpeechSynthesisErrorEvent);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('without speech support it just ends', () => {
    const onEnd = vi.fn();
    new TtsVoice(null, utter).speak({ id: 'x', text: 'Hello' }, onEnd);
    expect(onEnd).toHaveBeenCalled();
  });
});

describe('NativeTtsVoice (tablet apps)', () => {
  function fakeSpeaker() {
    const calls: { text: string; resolve: () => void; reject: (e: unknown) => void }[] = [];
    const speaker: NativeSpeaker & { stop: ReturnType<typeof vi.fn> } = {
      speak: (o) => new Promise<void>((resolve, reject) => calls.push({ text: o.text, resolve, reject })),
      stop: vi.fn(() => Promise.resolve()),
    };
    return { speaker, calls };
  }

  it('speaks the line on the device and ends when the plugin says it is done', async () => {
    const { speaker, calls } = fakeSpeaker();
    const onEnd = vi.fn();
    new NativeTtsVoice(speaker).speak({ id: 'x', text: 'Hello' }, onEnd);
    expect(calls.map((c) => c.text)).toEqual(['Hello']);
    expect(onEnd).not.toHaveBeenCalled();
    calls[0].resolve();
    await Promise.resolve();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('a plugin error still ends the line, so play never waits on speech', async () => {
    const { speaker, calls } = fakeSpeaker();
    const onEnd = vi.fn();
    new NativeTtsVoice(speaker).speak({ id: 'x', text: 'Hello' }, onEnd);
    calls[0].reject(new Error('no engine'));
    await Promise.resolve();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('cancel stops the device voice and ends the line once', async () => {
    const { speaker, calls } = fakeSpeaker();
    const onEnd = vi.fn();
    const voice = new NativeTtsVoice(speaker);
    voice.speak({ id: 'x', text: 'Hello' }, onEnd);
    voice.cancel();
    expect(speaker.stop).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    calls[0].resolve(); // the plugin settles late
    await Promise.resolve();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe('ClipVoice (recorded voice, later)', () => {
  function fakeAudio(fail = false) {
    const made: (ClipAudio & { src: string; paused: boolean })[] = [];
    const make = (src: string) => {
      const a = {
        src,
        paused: false,
        onended: null as ClipAudio['onended'],
        onerror: null as ClipAudio['onerror'],
        play: () => (fail ? Promise.reject(new Error('missing')) : Promise.resolve()),
        pause: () => void (a.paused = true),
      };
      made.push(a);
      return a;
    };
    return { made, make };
  }

  it('plays the recorded clip when the line has one', () => {
    const tts = fakeVoice();
    const audio = fakeAudio();
    const onEnd = vi.fn();
    new ClipVoice(tts, audio.make).speak({ id: 'x', text: 'Hi', audio: 'voice/x.mp3' }, onEnd);
    expect(audio.made[0].src).toBe('voice/x.mp3');
    expect(tts.speak).not.toHaveBeenCalled();
    audio.made[0].onended?.({} as Event);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('falls back to TTS for unrecorded lines and for broken clips', async () => {
    const tts = fakeVoice();
    const audio = fakeAudio(true);
    const voice = new ClipVoice(tts, audio.make);
    voice.speak({ id: 'a', text: 'A' }, () => {});
    voice.speak({ id: 'b', text: 'B', audio: 'voice/b.mp3' }, () => {});
    await Promise.resolve();
    await Promise.resolve();
    expect(tts.spoken).toEqual(['a', 'b']);
  });

  it('cancel stops the clip and does not fall back to TTS', async () => {
    const tts = fakeVoice();
    const audio = fakeAudio(true);
    const voice = new ClipVoice(tts, audio.make);
    voice.speak({ id: 'b', text: 'B', audio: 'voice/b.mp3' }, () => {});
    voice.cancel();
    await Promise.resolve();
    await Promise.resolve();
    expect(audio.made[0].paused).toBe(true);
    expect(tts.spoken).toEqual([]);
  });
});

describe('the real lines files', () => {
  it('every content/lines file loads into the catalog', () => {
    const files = readdirSync(LINES_DIR).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(0);
    const parsed = Object.fromEntries(files.map((f) => [f, JSON.parse(readFileSync(join(LINES_DIR, f), 'utf8'))]));
    expect(buildCatalog(parsed).size).toBe(LINES.size);
  });

  it('every line id the app says exists, and every line is used', () => {
    const used = new Set<string>();
    const prefixes: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (p.endsWith('.ts')) {
          const src = readFileSync(p, 'utf8');
          for (const m of src.matchAll(/\bline\(\s*'([a-z0-9][a-z0-9.-]*)'\s*\)/g)) used.add(m[1]);
          for (const m of src.matchAll(/\blineGroup\(\s*'([a-z0-9][a-z0-9.-]*)'\s*\)/g)) prefixes.push(m[1]);
          // Studios speak through studioVoice(lines, 'prefix.'), which calls lineGroup for them.
          for (const m of src.matchAll(/\bstudioVoice\(\s*\w+,\s*'([a-z0-9][a-z0-9.-]*)'/g)) prefixes.push(m[1]);
        }
      }
    };
    walk('src');
    // Worlds name their lines as data (arriveLine, starLine, ...).
    for (const w of WORLDS) worldLines(w).forEach((id) => used.add(id));
    used.add('guide.geo.open');
    for (const p of REAL_PLACES) used.add(p.line);
    for (const id of DIWALI_LINES) used.add(id);
    for (const id of GREECE_LINES) used.add(id);
    for (const id of ITALY_LINES) used.add(id);
    for (const id of NORWAY_LINES) used.add(id);
    for (const id of FINLAND_LINES) used.add(id);
    for (const id of CHINA_LINES) used.add(id);
    for (const id of JAPAN_LINES) used.add(id);
    for (const id of KOREA_LINES) used.add(id);
    // Errands name their step lines as data (PANT-2651).
    for (const id of ERRAND_LINES) used.add(id);
    // The sticker book names home's stickers from data (src/core/book.ts).
    for (const id of Object.values(HOME_NAME_LINES)) used.add(id);
    // The sound hints are recorded ahead in the Voice Studio; the hint card that says them comes later (src/core/soundHints.ts).
    for (const h of SOUND_HINTS) used.add(h.lineId).add(h.threeId);
    for (const id of used) expect(LINES.has(id), `line "${id}" is used in src but missing from content/lines`).toBe(true);
    for (const p of prefixes) expect(linesWithPrefix(LINES, p).length, `no lines start with "${p}"`).toBeGreaterThan(0);
    for (const id of LINES.keys()) {
      const covered = used.has(id) || prefixes.some((p) => id.startsWith(p));
      expect(covered, `line "${id}" is in content/lines but never spoken`).toBe(true);
    }
  });

  it('lines are short enough for little kids (20 words max)', () => {
    for (const line of LINES.values()) expect(line.text.split(/\s+/).length, line.id).toBeLessThanOrEqual(20);
  });
});
