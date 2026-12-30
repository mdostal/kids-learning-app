// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error a plain script, no types
import { BASE_VOICE as PACKED_BASE, packAll, packVoice } from '../../scripts/pack-voice.mjs';
import { BASE_VOICE } from '../../src/core/voicePack';

type Index = { v: number; packs: string[]; clips: Record<string, [number, number, number]> };

/** A made-up voice folder: clip names are 8 hex digits, bodies are different lengths. */
function fakeVoice(): { root: string; clips: Map<string, Buffer> } {
  const root = mkdtempSync(join(tmpdir(), 'voicepack-'));
  const dir = join(root, 'audio', 'voice', 'leda');
  mkdirSync(dir, { recursive: true });
  const clips = new Map<string, Buffer>();
  ['00aa0001', '00aa0002', '1b000003', 'f0000004', 'ffffffff'].forEach((name, i) => {
    const body = Buffer.from(Array.from({ length: 40 + i * 13 }, (_, k) => (k * 7 + i) % 256));
    clips.set(name, body);
    writeFileSync(join(dir, `${name}.ogg`), body);
  });
  writeFileSync(join(dir, 'notes.txt'), 'not a clip');
  return { root, clips };
}

/** Runs the worker file with stand-ins, and hands back its fetch listener. */
function worker(files: Map<string, Buffer>, network: (url: string) => Response, fetcher: (req: Request, init?: { signal?: AbortSignal }) => Promise<Response> = async (req) => network(req.url)) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const self = {
    registration: { scope: 'https://game.test/app/', active: null },
    location: { origin: 'https://game.test' },
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
  };
  const caches = {
    match: async (url: string) => {
      const body = files.get(new URL(url).pathname.replace('/app/', ''));
      return body ? new Response(new Uint8Array(body)) : undefined;
    },
  };
  const src = readFileSync(new URL('../../public/sw-update.js', import.meta.url), 'utf8');
  new Function('self', 'caches', 'fetch', src)(self, caches, fetcher);
  return async (path: string, headers: Record<string, string> = {}): Promise<Response | null> => {
    let answer: Promise<Response> | null = null;
    listeners.fetch({ request: new Request(`https://game.test/app/${path}`, { headers }), respondWith: (p: Promise<Response>) => (answer = p) });
    return answer;
  };
}

describe('voice packs', () => {
  it('every clip can be cut back out of its pack, byte for byte', () => {
    const { root, clips } = fakeVoice();
    try {
      const done = packAll(root);
      expect(done).toEqual([{ voice: 'leda', clips: 5, packs: 3, bytes: [...clips.values()].reduce((n, b) => n + b.length, 0) }]);
      const out = join(root, 'audio', 'voice', 'leda.packs');
      const index = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')) as Index;
      expect(Object.keys(index.clips).sort()).toEqual([...clips.keys()].sort());
      expect(readdirSync(out).sort()).toEqual([...index.packs, 'index.json'].sort());
      for (const [name, body] of clips) {
        const [pack, offset, length] = index.clips[name];
        expect(index.packs[pack][0]).toBe(name[0]);
        expect(readFileSync(join(out, index.packs[pack])).subarray(offset, offset + length).equals(body)).toBe(true);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('a changed clip renames only its own pack, and running twice gives the same files', () => {
    const { root } = fakeVoice();
    try {
      const dir = join(root, 'audio', 'voice', 'leda');
      const out = join(root, 'out');
      const first = (packVoice(dir, out) as Index).packs;
      expect((packVoice(dir, out) as Index).packs).toEqual(first);
      writeFileSync(join(dir, 'f0000004.ogg'), Buffer.from('changed'));
      const second = (packVoice(dir, out) as Index).packs;
      expect(second.slice(0, 2)).toEqual(first.slice(0, 2));
      expect(second[2]).not.toBe(first[2]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('the worker serves clips out of packs', () => {
  function setUp() {
    const { root, clips } = fakeVoice();
    packAll(root);
    const out = join(root, 'audio', 'voice', 'leda.packs');
    const files = new Map<string, Buffer>();
    for (const f of readdirSync(out)) files.set(`audio/voice/leda.packs/${f}`, readFileSync(join(out, f)));
    rmSync(root, { recursive: true, force: true });
    return { files, clips };
  }
  const bytes = async (r: Response) => Buffer.from(await r.arrayBuffer());

  it('a whole clip', async () => {
    const { files, clips } = setUp();
    const ask = worker(files, () => new Response('network', { status: 200 }));
    for (const [name, body] of clips) {
      const res = (await ask(`audio/voice/leda/${name}.ogg`))!;
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('audio/ogg');
      expect((await bytes(res)).equals(body)).toBe(true);
    }
  });

  it('a part of a clip, the way a media element asks', async () => {
    const { files, clips } = setUp();
    const ask = worker(files, () => new Response('network'));
    const body = clips.get('1b000003')!;
    const cases: [string, number, number][] = [
      ['bytes=0-', 0, body.length - 1],
      ['bytes=10-19', 10, 19],
      ['bytes=60-9999', 60, body.length - 1],
      ['bytes=-5', body.length - 5, body.length - 1],
    ];
    for (const [range, first, last] of cases) {
      const res = (await ask('audio/voice/leda/1b000003.ogg', { range }))!;
      expect(res.status, range).toBe(206);
      expect(res.headers.get('content-range'), range).toBe(`bytes ${first}-${last}/${body.length}`);
      expect((await bytes(res)).equals(body.subarray(first, last + 1)), range).toBe(true);
    }
    expect((await ask('audio/voice/leda/1b000003.ogg', { range: 'bytes=9999-' }))!.status).toBe(416);
  });

  it('goes to the server for a clip it does not hold, when packs are not saved, and leaves other files alone', async () => {
    const { files } = setUp();
    const asked: string[] = [];
    const net = (url: string) => (asked.push(url), new Response('network'));
    const ask = worker(files, net);
    expect(await (await ask('audio/voice/leda/12345678.ogg'))!.text()).toBe('network');
    expect(await ask('audio/music/home.ogg')).toBeNull();
    expect(await ask('audio/voice/leda.packs/index.json')).toBeNull();

    const none = worker(new Map(), net);
    expect(await (await none('audio/voice/leda/00aa0001.ogg'))!.text()).toBe('network');

    // The index is saved but its pack is gone (an update in between): the server answers.
    const onlyIndex = worker(new Map([...files].filter(([k]) => k.endsWith('index.json'))), net);
    expect(await (await onlyIndex('audio/voice/leda/00aa0001.ogg'))!.text()).toBe('network');
    expect(asked).toHaveLength(3);
  });
});

describe('a second recorded voice (the founder’s, tools/voice/import-takes.mjs)', () => {
  it('is packed next to Leda, and the worker serves each voice’s clips from its own packs (a confirmed default set)', async () => {
    const { root, clips } = fakeVoice();
    try {
      const founder = join(root, 'audio', 'voice', 'founder');
      mkdirSync(founder, { recursive: true });
      const mine = new Map([
        ['00aa0001', Buffer.from('founder says the same words, differently')],
        ['abcdef01', Buffer.from('a line only the founder has')],
      ]);
      for (const [name, body] of mine) writeFileSync(join(founder, `${name}.ogg`), body);

      const done = packAll(root, [{ voice: 'founder', pack: { confirmed: true, default: true } }]) as { voice: string; clips: number }[];
      // Leda's clip for the line the founder recorded never plays, so it is left out of the install packs.
      expect(done.map((d) => `${d.voice}:${d.clips}`).sort()).toEqual(['founder:2', 'leda:4']);

      const files = new Map<string, Buffer>();
      for (const voice of ['leda', 'founder']) {
        const out = join(root, 'audio', 'voice', `${voice}.packs`);
        for (const f of readdirSync(out)) files.set(`audio/voice/${voice}.packs/${f}`, readFileSync(join(out, f)));
      }
      const ask = worker(files, () => new Response('network'));
      const body = async (path: string) => Buffer.from(await (await ask(path))!.arrayBuffer());
      // The same clip name in two voices: each voice gives its own bytes.
      expect((await body('audio/voice/founder/00aa0001.ogg')).equals(mine.get('00aa0001')!)).toBe(true);
      // Leda's shadowed clip is not in her packs: the server still has it.
      expect(await (await ask('audio/voice/leda/00aa0001.ogg'))!.text()).toBe('network');
      expect(clips.has('00aa0001')).toBe(true);
      expect((await body('audio/voice/founder/abcdef01.ogg')).equals(mine.get('abcdef01')!)).toBe(true);
      // A clip only Leda has is not in the founder's packs: the server is asked.
      expect(await (await ask('audio/voice/founder/ffffffff.ogg'))!.text()).toBe('network');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('a voice set a grown-up picks instead (a choice, not the default)', () => {
  it('is packed for its own download, and Leda keeps every clip (children on the usual voice still hear them)', () => {
    const { root, clips } = fakeVoice();
    try {
      const kore = join(root, 'audio', 'voice', 'kore');
      mkdirSync(kore, { recursive: true });
      writeFileSync(join(kore, '00aa0001.ogg'), Buffer.from('kore says it'));
      for (const sets of [[], [{ voice: 'kore', pack: { confirmed: true } }], [{ voice: 'kore', pack: { default: true } }]]) {
        const done = packAll(root, sets) as { voice: string; clips: number }[];
        expect(done.map((d) => `${d.voice}:${d.clips}`).sort(), JSON.stringify(sets)).toEqual(['kore:1', `leda:${clips.size}`]);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('clips that arrive after the install (content/voice-later.json)', () => {
  const LATER = new Map([['leda', new Set(['1b000003', 'ffffffff'])]]);
  const packsOf = (root: string, name: string) => {
    const out = join(root, 'audio', 'voice', `${name}.packs`);
    return new Map(readdirSync(out).map((f) => [`audio/voice/${name}.packs/${f}`, readFileSync(join(out, f))] as const));
  };

  it('are packed apart from the install packs, and a voice with none has no later packs', () => {
    const { root, clips } = fakeVoice();
    try {
      const done = packAll(root, [], LATER) as { voice: string; clips: number; bytes: number }[];
      expect(done.map((d) => `${d.voice}:${d.clips}`)).toEqual(['leda:3', 'leda-later:2']);
      expect(done[1].bytes).toBe(clips.get('1b000003')!.length + clips.get('ffffffff')!.length);
      const install = JSON.parse(packsOf(root, 'leda').get('audio/voice/leda.packs/index.json')!.toString()) as Index;
      const later = JSON.parse(packsOf(root, 'leda-later').get('audio/voice/leda-later.packs/index.json')!.toString()) as Index;
      expect(Object.keys(install.clips).sort()).toEqual(['00aa0001', '00aa0002', 'f0000004']);
      expect(Object.keys(later.clips).sort()).toEqual(['1b000003', 'ffffffff']);
      // Listed clips that are gone, and the list taken away: the later packs go too.
      packAll(root, [], new Map([['leda', new Set(['12121212'])]]));
      expect(readdirSync(join(root, 'audio', 'voice')).sort()).toEqual(['leda', 'leda.packs']);
      // A clip a default set recorded never plays: it is in neither.
      mkdirSync(join(root, 'audio', 'voice', 'founder'));
      writeFileSync(join(root, 'audio', 'voice', 'founder', '1b000003.ogg'), Buffer.from('his'));
      const shadowed = packAll(root, [{ voice: 'founder', pack: { confirmed: true, default: true } }], LATER) as { voice: string; clips: number }[];
      expect(shadowed.map((d) => `${d.voice}:${d.clips}`)).toEqual(['founder:1', 'leda:3', 'leda-later:1']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('a voice folder may not be named like later packs', () => {
    const { root } = fakeVoice();
    try {
      mkdirSync(join(root, 'audio', 'voice', 'dad-later'));
      expect(() => packAll(root, [])).toThrow(/later packs/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('the worker cuts a later clip out of its pack once that has arrived', async () => {
    const { root, clips } = fakeVoice();
    try {
      packAll(root, [], LATER);
      const asked: string[] = [];
      const ask = worker(new Map([...packsOf(root, 'leda'), ...packsOf(root, 'leda-later')]), (url) => (asked.push(url), new Response('network')));
      for (const name of ['1b000003', 'ffffffff', '00aa0001']) {
        const res = (await ask(`audio/voice/leda/${name}.ogg`))!;
        expect(Buffer.from(await res.arrayBuffer()).equals(clips.get(name)!), name).toBe(true);
      }
      const part = (await ask('audio/voice/leda/ffffffff.ogg', { range: 'bytes=2-5' }))!;
      expect(part.status).toBe(206);
      expect(Buffer.from(await part.arrayBuffer()).equals(clips.get('ffffffff')!.subarray(2, 6))).toBe(true);
      expect(asked).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('before it has arrived the server is asked, but only waited for a moment: then the device speaks', async () => {
    const { root } = fakeVoice();
    vi.useFakeTimers();
    try {
      packAll(root, [], LATER);
      // The server answers in time: its clip plays.
      const quick = worker(packsOf(root, 'leda'), () => new Response('network'));
      expect(await (await quick('audio/voice/leda/1b000003.ogg'))!.text()).toBe('network');

      // The server never answers: the request fails after the wait (src/core/lines.ts ClipVoice then speaks the line).
      const signals: (AbortSignal | undefined)[] = [];
      const never = (_req: Request, init?: { signal?: AbortSignal }) =>
        new Promise<Response>((_, reject) => {
          signals.push(init?.signal);
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        });
      const slow = worker(packsOf(root, 'leda'), () => new Response('unused'), never);
      let failed: unknown = null;
      const settled = slow('audio/voice/leda/1b000003.ogg').then(
        () => undefined,
        (err: unknown) => (failed = err),
      );
      await vi.advanceTimersByTimeAsync(1400);
      expect(failed).toBeNull();
      await vi.advanceTimersByTimeAsync(200);
      await settled;
      expect(String(failed)).toContain('aborted');

      // A voice that is not in the install (only on the server) is asked with no limit, as before.
      signals.length = 0;
      const outside = worker(new Map(), () => new Response('unused'), never);
      void outside('audio/voice/kore/1b000003.ogg');
      await vi.advanceTimersByTimeAsync(10);
      expect(signals).toEqual([undefined]);
    } finally {
      vi.useRealTimers();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('the base voice', () => {
  it('is the same voice for the game and for the pack builder', () => {
    expect(PACKED_BASE).toBe(BASE_VOICE);
  });
});
