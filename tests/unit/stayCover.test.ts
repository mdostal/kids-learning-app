import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StayLock, STAY_KEY, type PinState, type ScreenPinner } from '../../src/core/stayLock';
import { STAY_PINNED_TICKS, STAY_TICK_MS, StayCover } from '../../src/ui/stayCover';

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

function setup(saved: boolean, mode: PinState = 'none', ready = true) {
  const host = document.createElement('div');
  host.id = 'game';
  document.body.replaceChildren(host);
  const t = tablet(mode);
  const stay = new StayLock(memoryStore(saved ? { [STAY_KEY]: '1' } : {}), t);
  const ticks: (() => void)[] = [];
  const openGrownUps = vi.fn();
  const shown: boolean[] = [];
  const state = { ready };
  const cover = new StayCover(host, {
    stay,
    padlockUrl: 'padlock.png',
    openGrownUps,
    ready: () => state.ready,
    onShowing: (showing) => shown.push(showing),
    setInterval: (fn, ms) => (expect(ms).toBe(STAY_TICK_MS), ticks.push(fn)),
  });
  return { host, t, stay, cover, ticks, openGrownUps, shown, state, q: (sel: string) => host.querySelector<HTMLElement>(`#stay-cover ${sel}`)! };
}

describe('StayCover: the wait until the tablet is pinned', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('with the switch off there is no cover and the tablet is never asked', async () => {
    const s = setup(false);
    await settle();
    expect(s.cover.showing).toBe(false);
    expect(s.host.dataset.stay).toBe('off');
    for (let i = 0; i < STAY_PINNED_TICKS * 2; i++) s.ticks[0]!();
    expect(s.t.state).not.toHaveBeenCalled();
    expect(s.shown).toEqual([]);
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
    // The game is told each time the cover comes and goes, so its presses are held under it.
    expect(s.shown).toEqual([true, false]);
  });

  it('the tablet answers a moment after the tap: while the game waits it is asked on every beat, so the cover goes soon after "Got it"', async () => {
    const s = setup(true);
    s.t.answer = 'no'; // the question is still on screen when start() returns
    s.q('[data-stay-pin]').click();
    await settle();
    expect(s.cover.showing).toBe(true);
    s.t.mode = 'pinned';
    s.ticks[0]!();
    await settle();
    expect(s.cover.showing).toBe(false);
    expect(s.host.dataset.stay).toBe('pinned');
  });

  it('a tablet that will not pin: the cover stays, says so, and names the way out', async () => {
    const s = setup(true);
    await settle();
    expect(s.q('.s-help').textContent).toContain('tap Grown-ups');
    s.t.start.mockRejectedValueOnce(new Error('not allowed'));
    s.q('[data-stay-pin]').click();
    await settle();
    expect(s.cover.showing).toBe(true);
    expect(s.stay.wanted).toBe(true);
    expect(s.q('.s-help').textContent).toContain('would not pin');
    expect(s.q('.s-help').textContent).toContain('Grown-ups');
    s.q('[data-stay-pin]').click();
    await settle();
    expect(s.cover.showing).toBe(false);
  });

  it('the Grown-ups button waits for the game to be there', () => {
    const s = setup(true, 'none', false);
    s.q('[data-stay-grown-ups]').click();
    expect(s.openGrownUps).not.toHaveBeenCalled();
    s.state.ready = true;
    s.q('[data-stay-grown-ups]').click();
    expect(s.openGrownUps).toHaveBeenCalledTimes(1);
  });

  it('presses on the cover never reach the game, which listens on the whole page', () => {
    const s = setup(true);
    const heard: string[] = [];
    const types = ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove'];
    const listen = (e: Event) => heard.push(e.type);
    types.forEach((type) => window.addEventListener(type, listen));
    for (const target of [s.q('[data-stay-pin]'), s.q('.s-help'), s.host.querySelector<HTMLElement>('#stay-cover')!]) {
      types.forEach((type) => target.dispatchEvent(new Event(type, { bubbles: true })));
    }
    types.forEach((type) => window.removeEventListener(type, listen));
    expect(heard).toEqual([]);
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
    const asked = s.t.state.mock.calls.length;
    // Pinned, the tablet is asked every few beats, not on each.
    for (let i = 0; i < STAY_PINNED_TICKS - 1; i++) s.ticks[0]!();
    expect(s.t.state.mock.calls.length).toBe(asked);
    s.ticks[0]!();
    await settle();
    expect(s.t.state.mock.calls.length).toBe(asked + 1);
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
