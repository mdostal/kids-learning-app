import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StayLock, STAY_KEY, type PinState, type ScreenPinner } from '../../src/core/stayLock';
import { STAY_CHECK_MS, StayCover } from '../../src/ui/stayCover';

function memoryStore(init: Record<string, string> = {}) {
  const data = { ...init };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
}

function tablet(mode: PinState = 'none') {
  const t = {
    mode,
    answer: 'yes' as 'yes' | 'no',
    state: vi.fn(async () => t.mode),
    start: vi.fn(async () => {
      if (t.answer === 'yes') t.mode = 'pinned';
    }),
    stop: vi.fn(async () => {
      t.mode = 'none';
    }),
  };
  return t satisfies ScreenPinner;
}

const settle = () => new Promise((r) => setTimeout(r, 0));

function setup(saved: boolean, mode: PinState = 'none') {
  const host = document.createElement('div');
  host.id = 'game';
  document.body.replaceChildren(host);
  const t = tablet(mode);
  const stay = new StayLock(memoryStore(saved ? { [STAY_KEY]: '1' } : {}), t);
  const ticks: (() => void)[] = [];
  const openGrownUps = vi.fn();
  const cover = new StayCover(host, { stay, padlockUrl: 'padlock.png', openGrownUps, setInterval: (fn, ms) => (expect(ms).toBe(STAY_CHECK_MS), ticks.push(fn)) });
  return { host, t, stay, cover, ticks, openGrownUps, q: (sel: string) => host.querySelector<HTMLElement>(`#stay-cover ${sel}`)! };
}

describe('StayCover: the wait until the tablet is pinned', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('with the switch off there is no cover and the tablet is never asked', async () => {
    const s = setup(false);
    await settle();
    expect(s.cover.showing).toBe(false);
    expect(s.host.dataset.stay).toBe('off');
    s.ticks[0]!();
    expect(s.t.state).not.toHaveBeenCalled();
  });

  it('with the switch on and the tablet not pinned the game is covered from the first moment; the big button pins and the cover goes', async () => {
    const s = setup(true);
    expect(s.cover.showing).toBe(true); // before the tablet has answered
    expect(s.host.dataset.stay).toBe('waiting');
    await settle();
    expect(s.cover.showing).toBe(true);

    s.q('[data-stay-pin]').click();
    await settle();
    expect(s.t.start).toHaveBeenCalledTimes(1);
    expect(s.cover.showing).toBe(false);
    expect(s.host.dataset.stay).toBe('pinned');
  });

  it('"no thanks" on the tablet keeps the cover up; the small padlock opens the grown-ups gate', async () => {
    const s = setup(true);
    s.t.answer = 'no';
    s.q('[data-stay-pin]').click();
    await settle();
    expect(s.cover.showing).toBe(true);
    s.q('[data-stay-grown-ups]').click();
    expect(s.openGrownUps).toHaveBeenCalledTimes(1);
  });

  it('an app that opens still pinned shows no cover once the tablet has answered', async () => {
    const s = setup(true, 'pinned');
    await settle();
    expect(s.cover.showing).toBe(false);
    expect(s.host.dataset.stay).toBe('pinned');
  });

  it('a child who unpins with the tablet buttons is covered again at the next check, and when the app comes back to the front', async () => {
    const s = setup(true, 'pinned');
    await settle();
    s.t.mode = 'none';
    s.ticks[0]!();
    await settle();
    expect(s.cover.showing).toBe(true);

    s.q('[data-stay-pin]').click();
    await settle();
    expect(s.cover.showing).toBe(false);
    s.t.mode = 'none';
    window.dispatchEvent(new Event('focus'));
    await settle();
    expect(s.cover.showing).toBe(true);
  });

  it('a second tap while the tablet is still asking does not ask twice', async () => {
    const s = setup(true);
    await settle();
    let done!: () => void;
    s.t.start.mockImplementationOnce(() => new Promise<void>((r) => (done = r)));
    s.q('[data-stay-pin]').click();
    s.q('[data-stay-pin]').click();
    expect(s.t.start).toHaveBeenCalledTimes(1);
    done();
    await settle();
  });
});
