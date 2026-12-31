// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ARRIVAL, arrivalPath, clampCentre, clipStuck, landingCapture, LITE_LAYERS, liteLayerAt, panPath, tapAction } from '../../src/core/lantern/arrival';
import { playClip, releaseClip, type ClipClock, type ClipVideo } from '../../src/scenes/lantern/arrivalClip';

const VIEW = { width: 1180, height: 820 };
const WORLD = { x: 0, y: 0, width: 6000, height: 4000 };

/** A `<video>` stand-in: `play()` resolves or rejects as told, events fire on `emit`. */
function fakeVideo(play: 'ok' | 'reject' = 'ok') {
  const on = new Map<string, () => void>();
  const log: string[] = [];
  const video: ClipVideo & { emit(type: string): void; log: string[] } = {
    currentTime: 0,
    duration: 2.4,
    playbackRate: 1,
    play: () => (play === 'ok' ? Promise.resolve() : Promise.reject(new Error('NotAllowedError'))),
    pause: () => log.push('pause'),
    load: () => log.push('load'),
    removeAttribute: (name) => log.push(`remove:${name}`),
    addEventListener: (type, fn) => on.set(type, fn),
    emit: (type) => on.get(type)?.(),
    log,
  };
  return video;
}

/** A clock the test moves by hand. */
function fakeClock() {
  let now = 0;
  let next = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: ClipClock & { advance(ms: number): void } = {
    now: () => now,
    setTimeout: (fn, ms) => {
      timers.set(next, { at: now + ms, fn });
      return next++;
    },
    clearTimeout: (id) => void timers.delete(id),
    advance: (ms) => {
      now += ms;
      for (const [id, t] of [...timers]) {
        if (t.at <= now) {
          timers.delete(id);
          t.fn();
        }
      }
    },
  };
  return clock;
}

function run(video: ClipVideo, clock = fakeClock()) {
  const seen: string[] = [];
  const ctl = playClip(video, { onCut: () => seen.push('cut'), onStuck: () => seen.push('stuck') }, clock);
  return { ctl, seen, clock };
}

describe('arrival path', () => {
  it('rich plays the clip, lite the layers, and reduced motion wins over both', () => {
    expect(arrivalPath('rich', false)).toBe('3d');
    expect(arrivalPath('lite', false)).toBe('lite');
    expect(arrivalPath('rich', true)).toBe('reduced');
    expect(arrivalPath('lite', true)).toBe('reduced');
  });

  it('the first tap speeds up and every later tap cuts', () => {
    expect(tapAction(0)).toBe('speed');
    expect(tapAction(1)).toBe('cut');
    expect(tapAction(5)).toBe('cut');
  });
});

describe('a clip that cannot play falls back to Lite', () => {
  it('after "Who is playing?" the clip has longer to its first frame, and still falls back if none comes (t-129)', () => {
    const start = (): { video: ReturnType<typeof fakeVideo>; clock: ReturnType<typeof fakeClock>; seen: string[] } => {
      const [video, clock, seen] = [fakeVideo(), fakeClock(), [] as string[]];
      playClip(video, { onCut: () => seen.push('cut'), onStuck: () => seen.push('stuck') }, clock, ARRIVAL.coveredStallMs);
      return { video, clock, seen };
    };
    const slow = start();
    slow.clock.advance(ARRIVAL.stallMs + 100);
    expect(slow.seen).toEqual([]);
    slow.video.currentTime = 0.04;
    slow.clock.advance(ARRIVAL.coveredStallMs);
    expect(slow.seen).toEqual([]);
    const never = start();
    never.clock.advance(ARRIVAL.coveredStallMs);
    expect(never.seen).toEqual(['stuck']);
  });

  it('stuck when it has not moved 300 ms after play(), or on any failure signal', () => {
    expect(clipStuck({ sinceMs: 299, currentTime: 0 })).toBe(false);
    expect(clipStuck({ sinceMs: ARRIVAL.stallMs, currentTime: 0 })).toBe(true);
    expect(clipStuck({ sinceMs: 300, currentTime: 0.04 })).toBe(false);
    expect(clipStuck({ sinceMs: 10, currentTime: 0, playRejected: true })).toBe(true);
    expect(clipStuck({ sinceMs: 10, currentTime: 0, errored: true })).toBe(true);
    expect(clipStuck({ sinceMs: 10, currentTime: 0, stalledEarly: true })).toBe(true);
  });

  it('Low Power Mode: play() resolves but the clip never moves, so Lite takes over at 300 ms', () => {
    const { seen, clock } = run(fakeVideo());
    clock.advance(299);
    expect(seen).toEqual([]);
    clock.advance(1);
    expect(seen).toEqual(['stuck']);
    clock.advance(5000);
    expect(seen).toEqual(['stuck']);
  });

  it('a playing clip is left alone and cuts when it ends', () => {
    const video = fakeVideo();
    const { seen, clock } = run(video);
    video.currentTime = 0.1;
    clock.advance(300);
    expect(seen).toEqual([]);
    video.emit('ended');
    expect(seen).toEqual(['cut']);
  });

  it('a rejected play() or a decode error falls back at once', async () => {
    const rejected = run(fakeVideo('reject'));
    await Promise.resolve();
    await Promise.resolve();
    expect(rejected.seen).toEqual(['stuck']);

    const video = fakeVideo();
    const errored = run(video);
    video.emit('error');
    expect(errored.seen).toEqual(['stuck']);
  });

  it('a clip that stops partway still gives way to the map', () => {
    const video = fakeVideo();
    const { seen, clock } = run(video);
    video.currentTime = 0.5;
    clock.advance(ARRIVAL.clipMaxMs);
    expect(seen).toEqual(['cut']);
  });

  it('releasing the clip frees the decoder', () => {
    const video = fakeVideo();
    releaseClip(video);
    expect(video.log).toEqual(['pause', 'remove:src', 'load']);
  });
});

describe('tap to fast-forward', () => {
  it('tap 1 plays at 2.5x, tap 2 jumps to the held landing frame and cuts', () => {
    const video = fakeVideo();
    const { ctl, seen } = run(video);
    ctl.tap();
    expect(video.playbackRate).toBe(2.5);
    expect(seen).toEqual([]);
    ctl.tap();
    expect(video.currentTime).toBeCloseTo(2.4 - ARRIVAL.holdS);
    expect(seen).toEqual(['cut']);
    ctl.tap();
    video.emit('ended');
    expect(seen).toEqual(['cut']);
  });

  it('nothing fires after cancel', () => {
    const video = fakeVideo();
    const { ctl, seen, clock } = run(video);
    ctl.cancel();
    clock.advance(10_000);
    video.emit('ended');
    ctl.tap();
    expect(seen).toEqual([]);
  });
});

describe('pan from the landing frame to the saved spot', () => {
  const landing = clampCentre({ x: 2000, y: 1500 }, VIEW, WORLD);

  it('starts on the landing frame and ends exactly on the saved spot', () => {
    const to = clampCentre({ x: 2600, y: 1300 }, VIEW, WORLD);
    const path = panPath(landing, to, VIEW.height, WORLD, VIEW)!;
    expect(path(0)).toEqual(landing);
    expect(path(1)).toEqual(to);
    expect(path(0.999).x).toBeCloseTo(to.x, 0);
    expect(path(0.999).y).toBeCloseTo(to.y, 0);
  });

  it('bows toward the top of the screen on the way', () => {
    const to = { x: 2800, y: 1500 };
    const path = panPath(landing, to, VIEW.height, WORLD, VIEW)!;
    expect(path(0.5).y).toBeCloseTo(1500 - VIEW.height * ARRIVAL.panLift, 0);
    for (let t = 0; t <= 1; t += 0.05) expect(path(t).y).toBeLessThanOrEqual(1500 + 1e-9);
  });

  it('no pan when the guide is already within 24 px of the landing centre', () => {
    expect(panPath(landing, { x: landing.x + 20, y: landing.y + 10 }, VIEW.height, WORLD, VIEW)).toBeNull();
    expect(panPath(landing, { x: landing.x + 30, y: landing.y }, VIEW.height, WORLD, VIEW)).not.toBeNull();
  });

  it('clamps at the world edges like normal camera follow', () => {
    expect(clampCentre({ x: 10, y: 3990 }, VIEW, WORLD)).toEqual({ x: VIEW.width / 2, y: WORLD.height - VIEW.height / 2 });
    expect(clampCentre({ x: 5990, y: -50 }, VIEW, WORLD)).toEqual({ x: WORLD.width - VIEW.width / 2, y: VIEW.height / 2 });
    // A world narrower than the view stays centred.
    expect(clampCentre({ x: 0, y: 0 }, VIEW, { x: 100, y: 0, width: 800, height: 4000 }).x).toBe(500);
    // A pan to a spot in the corner never shows past the edge, even with the lift.
    const to = clampCentre({ x: 0, y: 0 }, VIEW, WORLD);
    const path = panPath(clampCentre({ x: 900, y: 500 }, VIEW, WORLD), to, VIEW.height, WORLD, VIEW)!;
    for (let t = 0; t <= 1; t += 0.05) {
      const p = path(t);
      expect(p.x).toBeGreaterThanOrEqual(VIEW.width / 2);
      expect(p.y).toBeGreaterThanOrEqual(VIEW.height / 2);
    }
    expect(path(1)).toEqual(to);
  });
});

describe('Lite layered parallax zoom', () => {
  it('4 layers, nearer ones moving more', () => {
    expect(LITE_LAYERS.map((l) => l.k)).toEqual([0.06, 0.1, 0.16, 0.34]);
  });

  it('every layer starts zoomed and shifted and ends at rest on the landing frame', () => {
    for (const l of LITE_LAYERS) {
      const start = liteLayerAt(l.k, 0, false);
      expect(start.scale).toBeCloseTo(1 + l.k);
      expect(start.dy).toBeCloseTo(l.k * ARRIVAL.liteShiftPx);
      expect(liteLayerAt(l.k, 1, false)).toEqual({ scale: 1, dy: 0, alpha: 1 });
    }
  });

  it('the bokeh layer fades out over the last 0.3 s only', () => {
    const fadeFrom = 1 - ARRIVAL.liteBokehFadeMs / ARRIVAL.liteMs;
    expect(liteLayerAt(0.34, fadeFrom - 0.01, true).alpha).toBe(1);
    expect(liteLayerAt(0.34, (fadeFrom + 1) / 2, true).alpha).toBeCloseTo(0.5);
    expect(liteLayerAt(0.34, 1, true).alpha).toBe(0);
  });
});

/** Runs the worker file with stand-ins (as in voicePacks.test.ts), and hands back its fetch listener. */
function worker(files: Map<string, Uint8Array>) {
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
  new Function('self', 'caches', 'fetch', src)(self, caches, async () => new Response('from the server'));
  return async (path: string, headers: Record<string, string> = {}): Promise<Response | null> => {
    let answer: Promise<Response> | null = null;
    listeners.fetch({ request: new Request(`https://game.test/app/${path}`, { headers }), respondWith: (p: Promise<Response>) => (answer = p) });
    return answer;
  };
}

describe('the service worker serves the precached clip in byte ranges', () => {
  const clip = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
  const get = worker(new Map([['assets/lantern/arrival/lantern-hollow.mp4', clip]]));

  it('answers a Range request with 206 and exactly those bytes', async () => {
    const res = (await get('assets/lantern/arrival/lantern-hollow.mp4', { range: 'bytes=0-1' }))!;
    expect(res.status).toBe(206);
    expect(res.headers.get('content-type')).toBe('video/mp4');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(res.headers.get('content-range')).toBe('bytes 0-1/1000');
    expect(res.headers.get('content-length')).toBe('2');
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([0, 1]);

    const tail = (await get('assets/lantern/arrival/lantern-hollow.mp4', { range: 'bytes=990-' }))!;
    expect(tail.headers.get('content-range')).toBe('bytes 990-999/1000');
    expect([...new Uint8Array(await tail.arrayBuffer())]).toEqual([...clip.slice(990)]);
  });

  it('a plain request gets the whole clip with 200; a range past the end gets 416', async () => {
    const whole = (await get('assets/lantern/arrival/lantern-hollow.mp4'))!;
    expect(whole.status).toBe(200);
    expect((await whole.arrayBuffer()).byteLength).toBe(1000);
    const bad = (await get('assets/lantern/arrival/lantern-hollow.mp4', { range: 'bytes=2000-' }))!;
    expect(bad.status).toBe(416);
    expect(bad.headers.get('content-range')).toBe('bytes */1000');
  });

  it('a clip that is not saved goes to the server; other files are left to the precache', async () => {
    expect(await (await get('assets/lantern/arrival/other-hub.mp4'))!.text()).toBe('from the server');
    expect(await get('assets/lantern/arrival/landing.webp')).toBeNull();
  });
});

describe('landingCapture', () => {
  it('is on only for ?arrival=landing', () => {
    expect(landingCapture('?arrival=landing')).toBe(true);
    expect(landingCapture('?tiles=1&arrival=landing')).toBe(true);
    expect(landingCapture('')).toBe(false);
    expect(landingCapture('?arrival=1')).toBe(false);
    expect(landingCapture('?swoop=1')).toBe(false);
  });
});
