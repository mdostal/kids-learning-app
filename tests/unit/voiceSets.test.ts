// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { VOICE_LAYERS } from '../../src/content';
import type { Line } from '../../src/core/lines';
import { Progress } from '../../src/core/progress';
import {
  BASE_VOICE,
  DEFAULT_SET,
  defaultLayers,
  forcedVoiceSet,
  inDefault,
  inInstall,
  isConfirmed,
  layersFor,
  mergeLayers,
  textHash,
  voiceChoices,
  voiceLayers,
  withVoicePacks,
  type VoicePack,
} from '../../src/core/voicePack';
import { existsSync } from 'node:fs';
import { fetchLaterClips, LATER_SUFFIX, laterPacks, markVoiceSaved, OFFLINE_VOICE_DOWNLOAD, savedVoices, saveVoiceOffline, voiceDownloadOn, type WorkerLink } from '../../src/core/voiceDownload';
import { FOUNDER_VOICE, layerTakes, markKey, takeKey, TakeIndex, type TakeRecord } from '../../src/core/voiceStudio';
import * as buildSets from '../../scripts/voice-sets.mjs';

function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

const L = (id: string, text: string, audio?: string): Line => ({ id, text, ...(audio ? { audio } : {}) });
const CATALOG = new Map(
  [
    L('guide.welcome', 'Welcome!'),
    L('guide.bye', 'Bye!'),
    L('guide.only', 'Only Leda has this.'),
    L('guide.name', 'Hi {name}!'),
    // letters.json points some sound lines straight at a Leda clip.
    L('letters.phoneme.t', 'Tuh.', `audio/voice/leda/${textHash('Tuh.')}.ogg`),
    L('guide.own', 'A person recorded this.', 'audio/parent/own.ogg'),
  ].map((l) => [l.id, l]),
);
const pack = (voice: string, texts: string[], flags: Partial<VoicePack> = {}): VoicePack => ({ voice, hashes: texts.map(textHash), ...flags });
const files = (extra: Record<string, VoicePack>) =>
  voiceLayers({
    'x/leda.json': pack('en-US-Chirp3-HD-Leda', ['Welcome!', 'Bye!', 'Only Leda has this.', 'Tuh.', 'A person recorded this.']),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [`x/${k}.json`, v])),
  });
const audioOf = (layers: ReturnType<typeof files>, id: string) => withVoicePacks(CATALOG, layers).get(id)!.audio;

describe('voice sets: who speaks, in order', () => {
  const layers = files({
    founder: pack('founder', ['Tuh.'], { confirmed: true, default: true }),
    kore: pack('kore', ['Welcome!', 'Tuh.'], { confirmed: true, label: 'Kore' }),
    draft: pack('draft', ['Welcome!', 'Bye!'], {}),
  });

  it('the default voice is the confirmed default sets over Leda; choices and drafts are not in it', () => {
    expect(defaultLayers(layers).map((l) => l.voice)).toEqual(['founder', 'leda']);
    const leda = layers.find((l) => l.voice === BASE_VOICE)!;
    expect(isConfirmed(leda) && inDefault(leda) && inInstall(leda)).toBe(true);
    expect(inDefault(files({ x: pack('x', [], { default: true }) })[0]!)).toBe(false); // default but not confirmed
  });

  it('a child on the usual voice: the founder’s default sound over Leda’s own clip, Leda for the rest, the device for the name', () => {
    const usual = layersFor(undefined, layers);
    expect(audioOf(usual, 'letters.phoneme.t')).toBe(`audio/voice/founder/${textHash('Tuh.')}.ogg`);
    expect(audioOf(usual, 'guide.welcome')).toBe(`audio/voice/leda/${textHash('Welcome!')}.ogg`);
    expect(audioOf(usual, 'guide.name')).toBeUndefined();
    expect(audioOf(usual, 'guide.own')).toBe('audio/parent/own.ogg'); // a person's own recording always wins
  });

  it('a child on a confirmed choice: that set first, then the default voice, then the device', () => {
    const kore = layersFor('kore', layers);
    expect(kore.map((l) => l.voice)).toEqual(['kore', 'founder', 'leda']);
    expect(audioOf(kore, 'guide.welcome')).toBe(`audio/voice/kore/${textHash('Welcome!')}.ogg`);
    expect(audioOf(kore, 'letters.phoneme.t')).toBe(`audio/voice/kore/${textHash('Tuh.')}.ogg`);
    expect(audioOf(kore, 'guide.bye')).toBe(`audio/voice/leda/${textHash('Bye!')}.ogg`); // missing in kore: the default
    expect(audioOf(kore, 'guide.name')).toBeUndefined(); // then the device
  });

  it('an unconfirmed, unknown or default-set choice is the usual voice; ?voice=<set> on a dev host may audition a draft', () => {
    for (const c of ['draft', 'nobody', 'founder', 'leda', DEFAULT_SET, undefined]) expect(layersFor(c, layers).map((l) => l.voice), String(c)).toEqual(['founder', 'leda']);
    expect(layersFor('draft', layers, { force: true }).map((l) => l.voice)).toEqual(['draft', 'founder', 'leda']);
    expect(forcedVoiceSet('?voice=draft', layers)).toBe('draft');
    expect(forcedVoiceSet('?voice=leda', layers)).toBeNull();
    expect(forcedVoiceSet('?voice=device', layers)).toBeNull();
    expect(forcedVoiceSet('?voice=nope', layers)).toBeNull();
  });

  it('takes from the studio still go over a Leda clip in a line’s own audio', () => {
    const t: TakeRecord = { key: 'k', id: 'letters.phoneme.t', hash: textHash('Tuh.'), text: 'Tuh.', blob: new Blob(['x']), mime: 'audio/wav', ext: 'wav', durationMs: 1, recordedAt: 'x' };
    const game = layerTakes(withVoicePacks(CATALOG, layersFor(undefined, files({}))), CATALOG, new TakeIndex([t]), () => 'blob:mine');
    expect(game.get('letters.phoneme.t')!.audio).toBe('blob:mine');
    expect(game.get('guide.own')!.audio).toBe('audio/parent/own.ogg');
  });
});

describe('the grown-ups’ Voice setting lists only what a child can hear', () => {
  const layers = files({
    founder: pack('founder', ['Tuh.'], { confirmed: true, default: true }),
    kore: pack('kore', ['Welcome!'], { confirmed: true, label: 'Kore' }),
    dad: pack('dad', ['Welcome!'], { confirmed: true, install: true }),
    draft: pack('draft', ['Welcome!'], {}),
  });

  it('the usual voice, then confirmed sets that are installed or saved here; never drafts or default sets', () => {
    expect(voiceChoices(layers).map((c) => `${c.id}:${c.label}`)).toEqual([`${DEFAULT_SET}:Usual voice`, 'dad:Dad']);
    expect(voiceChoices(layers, { saved: new Set(['kore']) }).map((c) => c.id)).toEqual([DEFAULT_SET, 'dad', 'kore']);
  });

  it('with the offline download switched on, a confirmed set outside the install is offered to save (not to pick)', () => {
    const c = voiceChoices(layers, { download: true });
    expect(c.find((x) => x.id === 'kore')).toMatchObject({ ready: false, canSave: true });
    expect(c.find((x) => x.id === 'dad')).toMatchObject({ ready: true, canSave: false });
    expect(c.some((x) => x.id === 'draft')).toBe(false);
  });

  it('with only Leda and drafts shipped today there is nothing to pick, so the setting stays hidden', () => {
    expect(voiceChoices(VOICE_LAYERS).filter((c) => c.ready)).toHaveLength(1);
  });

  it('test sets merge over the real ones by name, Leda still last', () => {
    const merged = mergeLayers(layers, voiceLayers({ 't/kore.json': pack('kore', [], { confirmed: true, install: true }), 't/abe.json': pack('abe', []) }));
    expect(merged.map((l) => l.voice)).toEqual(['abe', 'dad', 'draft', 'founder', 'kore', 'leda']);
    expect(merged.find((l) => l.voice === 'kore')!.pack.install).toBe(true);
  });
});

describe('the build scripts follow the same rules (scripts/voice-sets.mjs)', () => {
  it('confirmed / default / install match src/core/voicePack.ts for every combination', () => {
    for (const voice of ['leda', 'founder']) {
      for (const confirmed of [undefined, true]) {
        for (const dflt of [undefined, true]) {
          for (const install of [undefined, true]) {
            const p = pack(voice, [], { confirmed, default: dflt, install });
            const layer = files({ [voice]: p }).find((l) => l.voice === voice)!;
            const set = { voice, pack: p };
            expect([buildSets.isConfirmed(set), buildSets.inDefault(set), buildSets.inInstall(set)]).toEqual([isConfirmed(layer), inDefault(layer), inInstall(layer)]);
          }
        }
      }
    }
    expect(buildSets.BASE_VOICE).toBe(BASE_VOICE);
  });

  it('the made Kore sample is in the repo as a draft, outside the install', () => {
    const sets = buildSets.readVoiceSets('.');
    const kore = sets.find((s) => s.voice === 'kore');
    expect(kore, 'content/voice/kore.json').toBeDefined();
    expect(buildSets.isConfirmed(kore!)).toBe(false);
    expect(buildSets.installs('kore', sets)).toBe(false);
    expect(buildSets.installs('leda', sets)).toBe(true);
    expect(buildSets.installs('nobody', sets)).toBe(false);
  });
});

describe('each child’s Voice setting', () => {
  it('is saved per child, read back, and cleared by the usual voice', () => {
    const store = memoryStore();
    const p = new Progress(store);
    const first = p.child.id;
    p.updateChild(first, { voice: 'kore' });
    expect(p.child.voice).toBe('kore');
    const second = p.addChild('owl')!;
    expect(p.children.find((c) => c.id === second)!.voice).toBeUndefined();
    expect(new Progress(store).children.find((c) => c.id === first)!.voice).toBe('kore');
    p.updateChild(first, { voice: DEFAULT_SET });
    expect(p.children.find((c) => c.id === first)!.voice).toBeUndefined();
    p.updateChild(first, { voice: 'Not A Name!' });
    expect(p.children.find((c) => c.id === first)!.voice).toBeUndefined();
  });
});

describe('per-voice takes and marks in the studio', () => {
  it('the founder keeps his old keys; any other set has its own', () => {
    expect(takeKey('guide.a', 'abc')).toBe('guide.a#abc');
    expect(takeKey('guide.a', 'abc', FOUNDER_VOICE)).toBe('guide.a#abc');
    expect(takeKey('guide.a', 'abc', 'grandma')).toBe('grandma:guide.a#abc');
    expect(markKey('guide.a')).toBe('guide.a');
    expect(markKey('guide.a', 'grandma')).toBe('grandma:guide.a');
  });

  it('one set’s takes never speak for another (old takes with no voice are the founder’s)', () => {
    const mk = (voice: string | undefined, at: string): TakeRecord => ({
      key: `${voice}:${at}`,
      ...(voice ? { voice } : {}),
      id: 'guide.welcome',
      hash: textHash('Welcome!'),
      text: 'Welcome!',
      blob: new Blob([voice ?? 'old']),
      mime: 'audio/wav',
      ext: 'wav',
      durationMs: 1,
      recordedAt: at,
    });
    const all = [mk(undefined, '2026-12-18'), mk('grandma', '2026-12-20')];
    const line = { id: 'guide.welcome', text: 'Welcome!' };
    expect(TakeIndex.forVoice(all, 'founder').takeFor(line)!.recordedAt).toBe('2026-12-18');
    expect(TakeIndex.forVoice(all, 'grandma').takeFor(line)!.recordedAt).toBe('2026-12-20');
    expect(TakeIndex.forVoice(all, 'reader2').stateOf(line)).toBe('none');
  });
});

describe('saving a second voice for offline (switched off; a proposal)', () => {
  it('is off unless the founder turns it on, or ?voiceDownload=1 on a dev host', () => {
    expect(OFFLINE_VOICE_DOWNLOAD).toBe(false);
    expect(voiceDownloadOn('', true)).toBe(false);
    expect(voiceDownloadOn('?voiceDownload=1', false)).toBe(false);
    expect(voiceDownloadOn('?voiceDownload=1', true)).toBe(true);
  });

  it('asks the service worker, reports progress, and remembers the set once every pack is saved', async () => {
    const store = memoryStore();
    const sent: unknown[] = [];
    const link: WorkerLink = {
      controller: {
        postMessage: (msg: unknown, transfer: Transferable[]) => {
          sent.push(msg);
          const port = transfer[0] as MessagePort;
          port.postMessage({ type: 'progress', done: 0, total: 2 });
          port.postMessage({ type: 'progress', done: 2, total: 2 });
          port.postMessage({ type: 'done', ok: true });
        },
      },
    };
    const progress = vi.fn();
    expect(await saveVoiceOffline(link, 'kore', progress, store)).toBe(true);
    expect(sent).toEqual([{ type: 'KLA_SAVE_VOICE', voice: 'kore' }]);
    expect(progress).toHaveBeenLastCalledWith(2, 2);
    expect([...savedVoices(store)]).toEqual(['kore']);
    expect(await saveVoiceOffline({ controller: null }, 'kore', progress, store)).toBe(false);
    expect(await saveVoiceOffline(link, '../evil', progress, store)).toBe(false);
    markVoiceSaved(store, 'dad');
    expect([...savedVoices(store)].sort()).toEqual(['dad', 'kore']);
  });

  it('the service worker saves the packs into its own cache, index last, and serves clips from them', async () => {
    const net = new Map<string, Uint8Array>([
      ['https://game.test/app/audio/voice/kore.packs/index.json', new TextEncoder().encode(JSON.stringify({ v: 1, packs: ['0-a.pack'], clips: { '00aa0001': [0, 2, 3] } }))],
      ['https://game.test/app/audio/voice/kore.packs/0-a.pack', new Uint8Array([9, 9, 1, 2, 3, 9])],
    ]);
    const caches = new Map<string, Map<string, Response>>();
    const cacheApi = {
      open: async (name: string) => {
        const c = caches.get(name) ?? new Map<string, Response>();
        caches.set(name, c);
        return { match: async (u: string) => c.get(u)?.clone(), put: async (u: string, r: Response) => void c.set(u, r), keys: async () => [...c.keys()].map((url) => ({ url })), delete: async (k: { url: string }) => c.delete(k.url) };
      },
      match: async (u: string) => {
        for (const c of caches.values()) if (c.has(u)) return c.get(u)!.clone();
        return undefined;
      },
    };
    const listeners: Record<string, (e: unknown) => void> = {};
    const self = { registration: { scope: 'https://game.test/app/', active: null }, location: { origin: 'https://game.test' }, addEventListener: (t: string, fn: (e: unknown) => void) => (listeners[t] = fn) };
    const fetcher = async (u: string | Request) => {
      const url = typeof u === 'string' ? u : u.url;
      const body = net.get(url);
      return body ? new Response(body.slice()) : new Response('nope', { status: 404 });
    };
    // The worker file runs as it would in the browser, with stand-ins for its globals.
    runInNewContext(readFileSync('public/sw-update.js', 'utf8'), { self, caches: cacheApi, fetch: fetcher, URL, Response, Request, MessageChannel, setTimeout, clearTimeout });

    const told: unknown[] = [];
    let waiting: Promise<unknown> = Promise.resolve();
    listeners.message!({ data: { type: 'KLA_SAVE_VOICE', voice: 'kore' }, ports: [{ postMessage: (m: unknown) => told.push(m) }], waitUntil: (p: Promise<unknown>) => (waiting = p) });
    await waiting;
    expect(told.at(-1)).toEqual({ type: 'done', ok: true });
    expect(told).toContainEqual({ type: 'progress', done: 1, total: 1 });
    expect([...caches.get('kla-v2-voice-kore')!.keys()]).toEqual(['https://game.test/app/audio/voice/kore.packs/0-a.pack', 'https://game.test/app/audio/voice/kore.packs/index.json']);

    let answer: Promise<Response> | null = null;
    listeners.fetch!({ request: new Request('https://game.test/app/audio/voice/kore/00aa0001.ogg'), respondWith: (p: Promise<Response>) => (answer = p) });
    expect([...new Uint8Array(await (await answer!).arrayBuffer())]).toEqual([1, 2, 3]);

    // An update renamed the pack: the new one is fetched, and the one the index no longer names is dropped.
    net.set('https://game.test/app/audio/voice/kore.packs/index.json', new TextEncoder().encode(JSON.stringify({ v: 1, packs: ['0-b.pack'], clips: { '00aa0001': [0, 0, 2] } })));
    net.set('https://game.test/app/audio/voice/kore.packs/0-b.pack', new Uint8Array([7, 8]));
    listeners.message!({ data: { type: 'KLA_SAVE_VOICE', voice: 'kore' }, ports: [], waitUntil: (p: Promise<unknown>) => (waiting = p) });
    await waiting;
    expect([...caches.get('kla-v2-voice-kore')!.keys()].sort()).toEqual(['https://game.test/app/audio/voice/kore.packs/0-b.pack', 'https://game.test/app/audio/voice/kore.packs/index.json']);
    listeners.fetch!({ request: new Request('https://game.test/app/audio/voice/kore/00aa0001.ogg'), respondWith: (p: Promise<Response>) => (answer = p) });
    expect([...new Uint8Array(await (await answer!).arrayBuffer())]).toEqual([7, 8]);

    // A bad name is ignored; a failed download says so and saves no index.
    told.length = 0;
    listeners.message!({ data: { type: 'KLA_SAVE_VOICE', voice: '../x' }, ports: [{ postMessage: (m: unknown) => told.push(m) }], waitUntil: () => undefined });
    expect(told).toEqual([]);
    listeners.message!({ data: { type: 'KLA_SAVE_VOICE', voice: 'gone' }, ports: [{ postMessage: (m: unknown) => told.push(m) }], waitUntil: (p: Promise<unknown>) => (waiting = p) });
    await waiting;
    expect(told.at(-1)).toMatchObject({ type: 'done', ok: false });
    expect([...(caches.get('kla-v2-voice-gone')?.keys() ?? [])]).toEqual([]);
  });
});

describe('later clips of the default voice (content/voice-later.json)', () => {
  it('the page asks the service worker for them once it is in charge, by the name the build packs them under', async () => {
    expect(LATER_SUFFIX).toBe(buildSets.LATER_SUFFIX);
    expect(laterPacks(BASE_VOICE)).toBe(buildSets.laterName(BASE_VOICE));
    const sent: unknown[] = [];
    const active = { postMessage: (m: unknown) => void sent.push(m) };
    expect(await fetchLaterClips({ ready: Promise.resolve({ active }) })).toBe(true);
    expect(sent).toEqual([{ type: 'KLA_SAVE_VOICE', voice: 'leda-later' }]);
    // No service worker (a dev server, the tablet apps), none in charge, or it never comes: nothing is asked.
    expect(await fetchLaterClips(null)).toBe(false);
    expect(await fetchLaterClips({ ready: Promise.resolve({ active: null }) })).toBe(false);
    expect(await fetchLaterClips({ ready: Promise.reject(new Error('no worker')) })).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it('the list names only clips its voice has, each with its file, and no voice set is named like later packs', () => {
    const later = buildSets.readLater('.');
    const sets = buildSets.readVoiceSets('.') as { voice: string; pack: VoicePack }[];
    for (const s of sets) expect(s.voice.endsWith(LATER_SUFFIX), s.voice).toBe(false);
    for (const [voice, hashes] of later) {
      const set = sets.find((s) => s.voice === voice);
      expect(set, voice).toBeDefined();
      const have = new Set(set!.pack.hashes);
      const stray = [...hashes].filter((h) => !have.has(h) || !existsSync(`public/audio/voice/${voice}/${h}.ogg`));
      expect(stray, voice).toEqual([]);
    }
  });

  it('every clip a voice set lists is a file', () => {
    for (const s of buildSets.readVoiceSets('.') as { voice: string; pack: VoicePack }[]) {
      const missing = s.pack.hashes.filter((h) => !existsSync(`public/audio/voice/${s.voice}/${h}.ogg`));
      expect(missing, s.voice).toEqual([]);
    }
  });
});
