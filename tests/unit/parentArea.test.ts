import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS } from '../../src/core/gate';
import { Progress, PROGRESS_KEY } from '../../src/core/progress';
import { ParentArea } from '../../src/parent/parentArea';
import { memoryBackend, Pictures } from '../../src/core/pictures';

function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

function setup(pictures?: Pictures) {
  document.body.innerHTML = '<div id="game"></div>';
  const host = document.getElementById('game')!;
  const store = memoryStore();
  const progress = new Progress(store);
  const sound = { muted: false, setMuted: vi.fn((m: boolean) => void (sound.muted = m)) };
  const clock = { t: 0 };
  const onClose = vi.fn();
  const area = new ParentArea(host, { progress, sound, now: () => clock.t, rng: () => 0.3, onClose, pictures });
  return { host, store, progress, sound, clock, onClose, area };
}

const q = (sel: string) => document.querySelector<HTMLElement>(`#parent ${sel}`);
const button = (text: string | RegExp) =>
  [...document.querySelectorAll<HTMLButtonElement>('#parent button')].find((b) =>
    typeof text === 'string' ? b.textContent === text : text.test(b.textContent ?? ''),
  )!;
const fire = (node: Element, type: string) => node.dispatchEvent(new Event(type, { bubbles: true }));

/** Hold for `ms`, then lift the finger. */
function hold(s: ReturnType<typeof setup>, ms: number) {
  const b = q('.p-hold')!;
  fire(b, 'pointerdown');
  s.clock.t += ms;
  fire(b, 'pointerup');
}

function answerSum(right: boolean) {
  const [, a, b] = /What is (\d+) \+ (\d+)\?/.exec(q('.p-sum')!.textContent!)!;
  const answer = Number(a) + Number(b);
  const pick = [...document.querySelectorAll<HTMLButtonElement>('#parent .p-choice')].find((x) =>
    right ? Number(x.textContent) === answer : Number(x.textContent) !== answer,
  )!;
  pick.click();
}

function unlock(s: ReturnType<typeof setup>) {
  s.area.open();
  hold(s, HOLD_MS);
  answerSum(true);
}

describe('ParentArea: the grown-up gate', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => (s = setup()));

  it('is hidden until opened, then shows only the hold button (no settings)', () => {
    expect(s.area.isOpen).toBe(false);
    s.area.open();
    expect(s.area.isOpen).toBe(true);
    expect(s.host.dataset.parent).toBe('gate');
    expect(q('.p-hold')).not.toBeNull();
    expect(q('.p-settings')).toBeNull();
  });

  it('a short press does not get past the gate', () => {
    s.area.open();
    hold(s, HOLD_MS - 500);
    expect(q('.p-hold')).not.toBeNull();
    expect(q('.p-sum')).toBeNull();
  });

  it('hold 3 seconds, then a wrong answer keeps it locked with a new sum', () => {
    s.area.open();
    hold(s, HOLD_MS);
    expect(q('.p-sum')!.textContent).toMatch(/What is \d+ \+ \d+\?/);
    answerSum(false);
    expect(q('.p-settings')).toBeNull();
    expect(q('.p-wrong')!.hidden).toBe(false);
  });

  it('three wrong answers go back to the hold step', () => {
    s.area.open();
    hold(s, HOLD_MS);
    answerSum(false);
    answerSum(false);
    answerSum(false);
    expect(q('.p-hold')).not.toBeNull();
  });

  it('the right answer opens the settings', () => {
    unlock(s);
    expect(s.area.unlocked).toBe(true);
    expect(s.host.dataset.parent).toBe('settings');
    expect(q('.p-settings')).not.toBeNull();
  });

  it('closing locks it again: the next open starts at the gate', () => {
    unlock(s);
    button('Back to play').click();
    expect(s.area.isOpen).toBe(false);
    expect(s.onClose).toHaveBeenCalledWith({ reset: false });
    s.area.open();
    expect(q('.p-settings')).toBeNull();
    expect(q('.p-hold')).not.toBeNull();
  });
});

describe('ParentArea: settings', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
    unlock(s);
  });

  it('mode switch: Easy is on by default; Hard switches and is saved on the device', () => {
    expect(button('Easy').getAttribute('aria-pressed')).toBe('true');
    expect(button('Hard').getAttribute('aria-pressed')).toBe('false');
    button('Hard').click();
    expect(s.progress.mode).toBe('hard');
    expect(button('Hard').getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(s.store.data.get(PROGRESS_KEY)!).children[0].mode).toBe('hard');
    expect(new Progress(s.store).mode).toBe('hard');
    button('Easy').click();
    expect(s.progress.mode).toBe('easy');
  });

  it('sound on and off', () => {
    expect(button('On').getAttribute('aria-pressed')).toBe('true');
    button('Off').click();
    expect(s.sound.setMuted).toHaveBeenLastCalledWith(true);
    expect(button('Off').getAttribute('aria-pressed')).toBe('true');
    button('On').click();
    expect(s.sound.muted).toBe(false);
  });

  it('reset progress needs a second tap, then erases stars and tells the game', () => {
    s.progress.complete('stub', 'star-1');
    s.progress.complete('stub', 'star-2');
    button('Reset progress').click();
    expect(s.progress.totalStars).toBe(2); // not yet
    button(/Tap again/).click();
    expect(s.progress.totalStars).toBe(0);
    expect(q('.p-stars')!.textContent).toBe('0 stars earned so far.');
    button('Back to play').click();
    expect(s.onClose).toHaveBeenCalledWith({ reset: true });
  });

  it('the reset confirmation runs out if the grown-up waits', () => {
    s.progress.complete('stub', 'star-1');
    button('Reset progress').click();
    s.clock.t += 5000;
    button(/Tap again/).click(); // too late: asks again instead of erasing
    expect(s.progress.totalStars).toBe(1);
    expect(button(/Tap again/)).toBeTruthy();
  });

  it('taps inside never reach the game underneath', () => {
    const reached = vi.fn();
    s.host.addEventListener('pointerdown', reached);
    fire(button('Hard'), 'pointerdown');
    expect(reached).not.toHaveBeenCalled();
  });
});

describe('ParentArea: My pictures', () => {
  it('lists saved pictures and removes one', async () => {
    let t = 1;
    const pictures = new Pictures(memoryBackend(), () => t++);
    await pictures.save('christmas/trim-the-tree', {}, []);
    await pictures.save('kwanzaa/table', {}, []);
    const s = setup(pictures);
    unlock(s);
    await vi.waitFor(() => expect(document.querySelectorAll('#parent .p-pictures li')).toHaveLength(2));
    expect(q('.p-picture-count')!.textContent).toContain('2 of 30');
    expect(q('.p-pictures')!.textContent).toContain('Kwanzaa table');
    document.querySelector<HTMLButtonElement>('#parent .p-remove')!.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#parent .p-pictures li')).toHaveLength(1));
    expect(await pictures.count()).toBe(1);
  });

  it('hides the section without a picture store', () => {
    const s = setup();
    unlock(s);
    expect(q('.p-picture-count')!.closest('section')!.hidden).toBe(true);
  });
});
