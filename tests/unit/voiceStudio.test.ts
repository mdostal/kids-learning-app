import { describe, expect, it } from 'vitest';
import { buildCatalog, type LineCatalog } from '../../src/core/lines';
import { VOICE_LAYERS } from '../../src/content';
import { textHash, voiceLayers, withVoicePack, withVoicePacks, withoutClips } from '../../src/core/voicePack';
import {
  encodeWav,
  groupCounts,
  layerTakes,
  lineFile,
  matchesFilter,
  matchesSearch,
  nextUnrecorded,
  planExport,
  redoMarkdown,
  speechBounds,
  takeKey,
  TakeIndex,
  type LineMark,
  type TakeRecord,
} from '../../src/core/voiceStudio';

const CATALOG: LineCatalog = buildCatalog({
  'content/lines/guide.json': {
    lines: {
      welcome: { text: 'Welcome to Ramble Hollow!' },
      cheer: { text: 'Great job!' },
      name: { text: 'Hello, {name}!' },
      own: { text: 'A line with its own clip.', audio: 'audio/parent/own.ogg' },
    },
  },
  'content/lines/letters.json': {
    lines: {
      'phoneme.b': { text: 'buh' },
      done: { text: 'Great job!' },
      changed: { text: 'The new words.' },
    },
  },
});

let clock = 0;
function take(id: string, text: string, at?: string): TakeRecord {
  const hash = textHash(text);
  return {
    key: takeKey(id, hash),
    id,
    hash,
    text,
    blob: new Blob(['take ' + id]),
    mime: 'audio/wav',
    ext: 'wav',
    durationMs: 1000,
    recordedAt: at ?? new Date(Date.UTC(2026, 11, 19, 9, 0, clock++)).toISOString(),
  };
}

const line = (id: string) => CATALOG.get(id)!;

describe('voice studio: takes keyed by line id and words hash', () => {
  it('a take is keyed by its line id and the hash of its words (the voice packs’ hash)', () => {
    const t = take('guide.welcome', 'Welcome to Ramble Hollow!');
    expect(t.hash).toBe(textHash('Welcome to Ramble Hollow!'));
    expect(t.key).toBe(`guide.welcome#${t.hash}`);
    const idx = new TakeIndex([t]);
    expect(idx.takeFor(line('guide.welcome'))).toBe(t);
    expect(idx.stateOf(line('guide.welcome'))).toBe('recorded');
    expect(idx.stateOf(line('letters.phoneme.b'))).toBe('none');
  });

  it('one take serves every line with the same words', () => {
    const t = take('guide.cheer', 'Great job!');
    const idx = new TakeIndex([t]);
    expect(idx.stateOf(line('guide.cheer'))).toBe('recorded');
    expect(idx.stateOf(line('letters.done'))).toBe('shared');
    expect(idx.takeFor(line('letters.done'))).toBe(t);
  });

  it('a take whose words have changed since it was recorded is stale and is never played', () => {
    const old = take('letters.changed', 'The old words.');
    const idx = new TakeIndex([old]);
    expect(idx.stateOf(line('letters.changed'))).toBe('stale');
    expect(idx.takeFor(line('letters.changed'))).toBeNull();
    // Recording it again makes it fresh.
    idx.remove(old.key);
    idx.put(take('letters.changed', 'The new words.'));
    expect(idx.stateOf(line('letters.changed'))).toBe('recorded');
  });

  it('{slot} lines are spoken by the device and cannot have a take', () => {
    const idx = new TakeIndex([take('guide.name', 'Hello, {name}!')]);
    expect(idx.stateOf(line('guide.name'))).toBe('device');
    expect(idx.takeFor(line('guide.name'))).toBeNull();
  });

  it('the newest take of the same words wins', () => {
    const a = take('guide.cheer', 'Great job!', '2026-12-19T09:00:00.000Z');
    const b = take('letters.done', 'Great job!', '2026-12-19T10:00:00.000Z');
    const idx = new TakeIndex([a, b]);
    expect(idx.takeFor(line('guide.cheer'))).toBe(a); // its own take first
    expect(idx.latestByHash.get(a.hash)).toBe(b);
    expect(idx.bytes).toBe(a.blob.size + b.blob.size);
  });
});

describe('voice studio: what the game plays, in order', () => {
  const LEDA = { voice: 'leda', hashes: [textHash('Welcome to Ramble Hollow!'), textHash('buh'), textHash('A line with its own clip.')] };
  const FOUNDER = { voice: 'founder', hashes: [textHash('buh')] };

  it('its own audio > my takes > the voice packs (his imported pack over Leda) > device speech', () => {
    const layers = voiceLayers({ '../content/voice/leda.json': LEDA, '../content/voice/founder.json': FOUNDER });
    expect(layers.map((l) => l.voice)).toEqual(['founder', 'leda']);
    const voiced = withVoicePacks(CATALOG, layers);
    expect(voiced.get('letters.phoneme.b')!.audio).toBe(`audio/voice/founder/${textHash('buh')}.ogg`);
    expect(voiced.get('guide.welcome')!.audio).toBe(`audio/voice/leda/${textHash('Welcome to Ramble Hollow!')}.ogg`);
    expect(voiced.get('guide.own')!.audio).toBe('audio/parent/own.ogg');
    expect(voiced.get('guide.cheer')!.audio).toBeUndefined();

    const takes = new TakeIndex([take('guide.welcome', 'Welcome to Ramble Hollow!'), take('guide.own', 'A line with its own clip.'), take('letters.changed', 'The old words.')]);
    const game = layerTakes(voiced, CATALOG, takes, (t) => `blob:${t.key}`);
    expect(game.get('guide.welcome')!.audio).toBe(`blob:${takeKey('guide.welcome', textHash('Welcome to Ramble Hollow!'))}`); // take over Leda
    expect(game.get('guide.own')!.audio).toBe('audio/parent/own.ogg'); // its own audio wins
    expect(game.get('letters.phoneme.b')!.audio).toBe(`audio/voice/founder/${textHash('buh')}.ogg`); // no take: the packs
    expect(game.get('letters.changed')!.audio).toBeUndefined(); // stale take: device speech
    expect(game.get('guide.name')!.audio).toBeUndefined(); // {slot}: device speech
    expect(game.get('guide.cheer')!.text).toBe('Great job!');
  });

  it('takes still play when the device voice was chosen (?voice=device), but a line’s own audio still wins', () => {
    const takes = new TakeIndex([take('guide.welcome', 'Welcome to Ramble Hollow!')]);
    const game = layerTakes(withoutClips(withVoicePack(CATALOG, LEDA, 'audio/voice/leda/')), CATALOG, takes, () => 'blob:x');
    expect(game.get('guide.welcome')!.audio).toBe('blob:x');
    expect(game.get('letters.phoneme.b')!.audio).toBeUndefined();
  });

  it('the game reads every content/voice/*.json, with Leda last', () => {
    expect(VOICE_LAYERS.at(-1)!.voice).toBe('leda');
    expect(VOICE_LAYERS.at(-1)!.dir).toBe('audio/voice/leda/');
    expect(VOICE_LAYERS.at(-1)!.pack.hashes.length).toBeGreaterThan(1000);
  });

  it('Leda is always the last layer, whatever the other voices are called', () => {
    const files = { 'x/leda.json': LEDA, 'x/zed.json': { voice: 'zed', hashes: [] }, 'x/amy.json': { voice: 'amy', hashes: [] } };
    expect(voiceLayers(files).map((l) => `${l.voice}:${l.dir}`)).toEqual(['amy:audio/voice/amy/', 'zed:audio/voice/zed/', 'leda:audio/voice/leda/']);
  });
});

describe('voice studio: the list', () => {
  it('counts recordable lines per lines file', () => {
    const idx = new TakeIndex([take('guide.cheer', 'Great job!')]);
    expect(groupCounts(CATALOG, idx)).toEqual([
      { file: 'guide', total: 3, recorded: 1, device: 1 },
      { file: 'letters', total: 3, recorded: 1, device: 0 },
    ]);
    expect(lineFile('letters.phoneme.b')).toBe('letters');
  });

  it('filters: all, not recorded, recorded, marked redo, changed since recorded', () => {
    const idx = new TakeIndex([take('guide.cheer', 'Great job!'), take('letters.changed', 'The old words.')]);
    const marks = new Map<string, LineMark>([['letters.phoneme.b', { id: 'letters.phoneme.b', verdict: 'redo' }]]);
    const ids = (f: Parameters<typeof matchesFilter>[0]) =>
      [...CATALOG.values()].filter((l) => matchesFilter(f, idx.stateOf(l), marks.get(l.id))).map((l) => l.id);
    expect(ids('all')).toHaveLength(CATALOG.size);
    expect(ids('unrecorded')).toEqual(['guide.welcome', 'guide.own', 'letters.phoneme.b', 'letters.changed']);
    expect(ids('recorded')).toEqual(['guide.cheer', 'letters.done']);
    expect(ids('redo')).toEqual(['letters.phoneme.b']);
    expect(ids('stale')).toEqual(['letters.changed']);
  });

  it('search matches every word against the id and the words', () => {
    expect(matchesSearch('', line('guide.welcome'))).toBe(true);
    expect(matchesSearch('ramble WELCOME', line('guide.welcome'))).toBe(true);
    expect(matchesSearch('phoneme.b', line('letters.phoneme.b'))).toBe(true);
    expect(matchesSearch('ramble cheer', line('guide.welcome'))).toBe(false);
  });

  it('Enter goes to the next line that still needs a take, wrapping round', () => {
    const order = [...CATALOG.values()];
    const idx = new TakeIndex([take('guide.welcome', 'Welcome to Ramble Hollow!'), take('guide.cheer', 'Great job!')]);
    expect(nextUnrecorded(order, null, idx)!.id).toBe('guide.own');
    expect(nextUnrecorded(order, 'guide.own', idx)!.id).toBe('letters.phoneme.b');
    expect(nextUnrecorded(order, 'letters.changed', idx)!.id).toBe('guide.own');
    const allDone = new TakeIndex(order.filter((l) => !l.text.includes('{')).map((l) => take(l.id, l.text)));
    expect(nextUnrecorded(order, null, allDone)).toBeNull();
  });
});

describe('voice studio: export', () => {
  it('one file per words hash, a manifest line per line it speaks, stale takes left out', () => {
    const a = take('guide.cheer', 'Great job!');
    const idx = new TakeIndex([a, take('guide.welcome', 'Welcome to Ramble Hollow!'), take('letters.changed', 'The old words.')]);
    const marks = new Map<string, LineMark>([['guide.cheer', { id: 'guide.cheer', verdict: 'keep', note: '  warmer  ' }]]);
    const plan = planExport(CATALOG, idx, marks, 'founder', new Date('2026-12-19T12:00:00Z'));
    expect(plan.files.map((f) => f.name).sort()).toEqual([`${a.hash}.wav`, `${textHash('Welcome to Ramble Hollow!')}.wav`].sort());
    expect(plan.manifest.voice).toBe('founder');
    expect(plan.manifest.exportedAt).toBe('2026-12-19T12:00:00.000Z');
    expect(plan.manifest.lines.map((l) => l.id)).toEqual(['guide.welcome', 'guide.cheer', 'letters.done']);
    expect(plan.manifest.lines[1]).toEqual({ id: 'guide.cheer', hash: a.hash, text: 'Great job!', file: `${a.hash}.wav`, recordedAt: a.recordedAt, verdict: 'keep', note: 'warmer' });
    expect(plan.manifest.lines[2]!.file).toBe(`${a.hash}.wav`);
  });

  it('the redo list as markdown, grouped by lines file', () => {
    const marks = new Map<string, LineMark>([
      ['letters.phoneme.b', { id: 'letters.phoneme.b', verdict: 'redo', note: 'no "uh" at the end' }],
      ['guide.welcome', { id: 'guide.welcome', verdict: 'redo' }],
      ['guide.cheer', { id: 'guide.cheer', verdict: 'keep' }],
    ]);
    const md = redoMarkdown(CATALOG, marks, new Date('2026-12-19T12:00:00Z'));
    expect(md).toContain('2 lines, exported 2026-12-19T12:00:00.000Z.');
    expect(md).toContain('## guide (1)');
    expect(md).toContain('- [ ] `letters.phoneme.b`: "buh"\n  - note: no "uh" at the end');
    expect(md).not.toContain('guide.cheer');
    expect(redoMarkdown(CATALOG, new Map(), new Date())).toContain('Nothing is marked redo');
  });
});

describe('voice studio: trimming and WAV', () => {
  const RATE = 8000;
  const tone = (silenceA: number, sound: number, silenceB: number, noise = 0.001) => {
    const out = new Float32Array(Math.round((silenceA + sound + silenceB) * RATE));
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      out[i] = t >= silenceA && t < silenceA + sound ? 0.5 * Math.sin(2 * Math.PI * 440 * t) : noise * Math.sin(i * 12.9898);
    }
    return out;
  };

  it('cuts the silence at the start and end, keeping a little either side', () => {
    const s = tone(1, 0.5, 0.8);
    const [a, b] = speechBounds(s, RATE, { padMs: 100 });
    expect(a / RATE).toBeCloseTo(0.9, 1);
    expect(b / RATE).toBeCloseTo(1.6, 1);
  });

  it('keeps the whole recording when it is all quiet', () => {
    const s = new Float32Array(RATE);
    expect(speechBounds(s, RATE)).toEqual([0, RATE]);
  });

  it('writes a mono 16-bit WAV', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 0.5]), 32000);
    const v = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(wav.subarray(8, 12))).toBe('WAVE');
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(32000);
    expect(v.getUint32(40, true)).toBe(8);
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([0, 32767, -32768]);
  });
});
