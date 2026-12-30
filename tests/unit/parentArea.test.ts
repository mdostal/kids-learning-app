import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, REST_MS } from '../../src/core/gate';
import { PinStore, PIN_KEY } from '../../src/core/pin';
import { AreaLockStore } from '../../src/core/areaLock';
import { Progress, PROGRESS_KEY } from '../../src/core/progress';
import { gameName } from '../../src/core/gameList';
import { isOpen, PLACES } from '../../src/core/places';
import { findStudio, openStudios, studioRoom } from '../../src/core/lantern/studioList';
import { allActivities, findWorld } from '../../src/core/worlds';
import { ParentArea, walletText } from '../../src/parent/parentArea';
import { memoryBackend, Pictures, type SavedPicture } from '../../src/core/pictures';

function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

function setup(pictures?: Pictures, cardImage?: (p: SavedPicture) => Promise<string>, pinStore?: PinStore) {
  document.body.innerHTML = '<div id="game"></div>';
  const host = document.getElementById('game')!;
  const store = memoryStore();
  const progress = new Progress(store);
  const sound = {
    muted: false,
    locked: false,
    setMuted: vi.fn((m: boolean) => void (sound.muted = m)),
    setLocked: vi.fn((l: boolean) => void (sound.locked = l)),
  };
  const clock = { t: 0 };
  const onClose = vi.fn();
  const phonics = { forget: vi.fn() };
  const area = new ParentArea(host, { progress, sound, now: () => clock.t, rng: () => 0.3, onClose, pictures, cardImage, pinStore, phonics });
  return { host, store, progress, sound, clock, onClose, phonics, area };
}

const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(`#parent ${sel}`);
const button = (text: string | RegExp) =>
  [...document.querySelectorAll<HTMLButtonElement>('#parent button')].find((b) =>
    // A picture button (the gate's chevron) is found by its spoken name.
    [b.textContent, b.getAttribute('aria-label') ?? ''].some((t) => (typeof text === 'string' ? t === text : text.test(t))),
  )!;
const fire = (node: Element, type: string) => node.dispatchEvent(new Event(type, { bubbles: true }));

/** Hold for `ms`, then lift the finger. */
function hold(s: { clock: { t: number } }, ms: number) {
  const b = q('.p-hold')!;
  fire(b, 'pointerdown');
  s.clock.t += ms;
  fire(b, 'pointerup');
}

/** Type a two-digit answer on the gate's number pad: right, or one too many. */
function answerSum(right: boolean) {
  const [, a, b, c] = /What is (\d+) \+ (\d+) \+ (\d+)\?/.exec(q('.p-sum')!.textContent!)!;
  const answer = Number(a) + Number(b) + Number(c) + (right ? 0 : 1);
  typeNumber(String(answer));
}

function typeNumber(digits: string) {
  for (const d of digits) {
    [...document.querySelectorAll<HTMLButtonElement>('#parent .p-num-key')].find((x) => x.textContent === d)!.click();
  }
}

function unlock(s: { area: ParentArea; clock: { t: number } }) {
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
    expect(q('.p-sum')!.textContent).toMatch(/What is \d+ \+ \d+ \+ \d+\?/);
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

  it('after three wrong answers the hold rests, even when the area is closed and opened again', () => {
    s.area.open();
    hold(s, HOLD_MS);
    answerSum(false);
    answerSum(false);
    answerSum(false);
    expect(s.host.dataset.gate).toBe('resting');
    expect(q<HTMLButtonElement>('.p-hold')!.disabled).toBe(true);
    s.area.close();
    s.area.open();
    expect(s.host.dataset.gate).toBe('resting');
    hold(s, HOLD_MS);
    expect(q('.p-sum')).toBeNull();
    s.clock.t += REST_MS;
    s.area.close();
    s.area.open();
    expect(s.host.dataset.gate).toBe('hold');
    hold(s, HOLD_MS);
    answerSum(true);
    expect(s.area.unlocked).toBe(true);
  });

  it('the gate is for grown-ups in pictures: a padlock badge, what it keeps safe, and a chevron back to play', () => {
    s.area.open();
    expect(s.host.dataset.gate).toBe('hold');
    expect(q('.p-gate-badge svg')).not.toBeNull();
    expect(document.querySelectorAll('#parent .p-protects li').length).toBe(4);
    const back = button('Back to play');
    expect(back.classList.contains('p-chevron')).toBe(true);
    expect(back.querySelector('svg')).not.toBeNull();
    back.click();
    expect(s.area.isOpen).toBe(false);
  });

  it('the sum is typed on a number pad and checks itself at two digits', () => {
    s.area.open();
    hold(s, HOLD_MS);
    expect(document.querySelectorAll('#parent .p-num-key').length).toBe(11);
    expect(q('.p-pin-pad')).toBeNull(); // the PIN pad stays its own thing
    typeNumber('1');
    expect(q('.p-typed')!.textContent).toContain('1');
    expect(s.host.dataset.gate).toBe('sum');
    typeNumber('⌫'); // a slip can be taken back
    expect(q('.p-typed')!.textContent).not.toContain('1');
    answerSum(true);
    expect(s.area.unlocked).toBe(true);
  });

  it('lifting the holding finger does not type the key now under it (PANT-2403)', () => {
    s.area.open();
    hold(s, HOLD_MS);
    const five = [...document.querySelectorAll<HTMLButtonElement>('#parent .p-num-key')].find((x) => x.textContent === '5')!;
    // The finger went down on Hold, so the tablet's click lands on the pad with no press of its own.
    five.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(q('.p-typed')!.textContent).not.toContain('5');
    // A real tap on the pad (finger down on it, then click) still types.
    fire(five, 'pointerdown');
    five.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(q('.p-typed')!.textContent).toContain('5');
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
    expect(s.onClose).toHaveBeenCalledWith({ reset: false, changed: false });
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
    button('Play').click();
    expect(s.progress.mode).toBe('play');
    expect(button('Play').getAttribute('aria-pressed')).toBe('true');
    expect([...document.querySelectorAll('.p-help')].some((el) => el.textContent?.includes('no ladder'))).toBe(true);
  });

  it('the tab bar stays put while the tabs change, so the motion kit pill can glide', () => {
    const bar = q('.p-tabs')!;
    expect(bar.classList.contains('mt-pill-list')).toBe(true);
    expect(bar.querySelectorAll(':scope > .mt-pill').length).toBe(1);
    q('[data-tab="device"]')!.click();
    expect(q('.p-tabs')).toBe(bar);
    expect(q('[data-tab="device"]')!.getAttribute('aria-selected')).toBe('true');
    expect(q('[data-tab="kids"]')!.getAttribute('aria-selected')).toBe('false');
    expect(q('.p-tab-panel')!.dataset.panel).toBe('device');
    expect(document.querySelectorAll('#parent .p-settings h1').length).toBe(1);
    // Closing and opening again draws a fresh bar behind the gate, with one pill.
    button('Back to play').click();
    unlock(s);
    expect(q('.p-tabs')).not.toBe(bar);
    expect(q('.p-tabs')!.querySelectorAll(':scope > .mt-pill').length).toBe(1);
  });

  it('sound on and off', () => {
    q('[data-tab="device"]')!.click();
    expect(q('[data-sound="on"]')!.getAttribute('aria-pressed')).toBe('true');
    q('[data-sound="off"]')!.click();
    expect(s.sound.setMuted).toHaveBeenLastCalledWith(true);
    expect(q('[data-sound="off"]')!.getAttribute('aria-pressed')).toBe('true');
    q('[data-sound="on"]')!.click();
    expect(s.sound.muted).toBe(false);
  });

  it('the sound and its lock are the first thing after the gate, on every tab', () => {
    // No tab is opened first: the row sits above the tabs.
    const row = q('.p-sound')!;
    const tabs = q('.p-tabs')!;
    expect(row.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(q('[data-sound="on"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-sound-lock]')!.getAttribute('aria-pressed')).toBe('false');
    expect(q('[data-sound-lock]')!.textContent).toBe('Lock it');
    expect(q('.p-sound .p-help')!.textContent).toContain('speaker button');

    q('[data-sound-lock]')!.click();
    expect(s.sound.setLocked).toHaveBeenLastCalledWith(true);
    expect(q('[data-sound-lock]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-sound-lock]')!.textContent).toBe('Locked');
    expect(q('.p-sound .p-help')!.textContent).toContain('stays on');

    // The grown-up's own On and Off still work while it is locked, and the words follow.
    q('[data-sound="off"]')!.click();
    expect(s.sound.setMuted).toHaveBeenLastCalledWith(true);
    expect(q('.p-sound .p-help')!.textContent).toContain('stays off');

    for (const tab of ['device', 'kids']) {
      q(`[data-tab="${tab}"]`)!.click();
      expect(document.querySelectorAll('#parent [data-sound-lock]').length).toBe(1);
      expect(q('[data-sound-lock]')!.getAttribute('aria-pressed')).toBe('true');
    }

    q('[data-sound-lock]')!.click();
    expect(s.sound.setLocked).toHaveBeenLastCalledWith(false);
    expect(q('[data-sound-lock]')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('the privacy policy is inside the parent area, folded, behind the gate', () => {
    const s = setup();
    s.area.open();
    expect(q('.p-privacy')).toBeNull();
    unlock(s);
    q('[data-tab="device"]')!.click();
    const details = q('.p-privacy') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toBe('Privacy policy');
    expect(details.textContent).toContain('This app collects nothing.');
  });

  it('reset progress needs a second tap, then erases stars and tells the game', () => {
    s.progress.complete('stub', 'star-1');
    s.progress.complete('stub', 'star-2');
    button('Reset progress').click();
    expect(s.progress.totalStars).toBe(2); // not yet
    expect(s.phonics.forget).not.toHaveBeenCalled();
    button(/Tap again/).click();
    expect(s.progress.totalStars).toBe(0);
    expect(s.phonics.forget).toHaveBeenCalledWith(s.progress.child.id); // the phonics ladder goes too (PANT-2636)
    expect(q('.p-stars')!.textContent).toBe('Fox: 0 stars earned so far.');
    expect(q('.p-wallet')!.textContent).toBe(walletText(0, 0, 0));
    button('Back to play').click();
    expect(s.onClose).toHaveBeenCalledWith({ reset: true, changed: true });
  });

  it('tells grown-ups the shop wallet in words', () => {
    expect(walletText(1, 3, 2)).toBe('In the jar: 1 heart and 3 stars to spend. Cozy Shop: 2 things bought.');
    expect(walletText(0, 1, 1)).toBe('In the jar: 0 hearts and 1 star to spend. Cozy Shop: 1 thing bought.');
  });

  it('says what the stars and hearts mean, how each is earned and what each buys, when a grown-up asks', () => {
    const t = setup();
    unlock(t);
    const help = q('details.p-tokens')!;
    expect(help.hasAttribute('open')).toBe(false); // closed until asked
    expect(help.querySelector('summary')!.textContent).toBe('What the stars and hearts mean');
    const words = [...help.querySelectorAll('p')].map((p) => p.textContent);
    expect(words).toEqual([
      'A star is for learning: one for each game finished for the first time, and one the first time each friend gets a cocoa delivery.',
      "A heart is for kindness and for coming back: 1 heart for playing a finished game again, 1 heart for meeting a new friend, 1 heart for each step of a story (2 more the first time its keepsake is earned), 3 hearts for bringing a friend cocoa and 2 hearts for finishing a chapter of today's path. The jar holds up to 99.",
      'Both are spent at the Cozy Shop inside the house: hearts on scarves, sled ribbons, cocoa toppings, treats and sled chimes; stars on hats and things for My room. Nothing costs money, and a wrong answer never takes one away.',
    ]);
  });

  it('counts treats in the pocket as shop things bought', () => {
    const t = setup();
    t.progress.earn('activity-replay', 3);
    t.progress.openShop();
    expect(t.progress.buy('treat-cookie')).toBe('bought');
    expect(t.progress.buy('treat-cookie')).toBe('bought');
    t.progress.closeShop();
    expect(t.progress.owned.length).toBe(0);
    unlock(t);
    expect(q('.p-wallet')!.textContent).toBe(walletText(1, 0, 2));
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
    q('[data-tab="device"]')!.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#parent .p-pictures li')).toHaveLength(2));
    expect(q('.p-picture-count')!.textContent).toContain('2 of 30');
    expect(q('.p-pictures')!.textContent).toContain('Kwanzaa table');
    document.querySelector<HTMLButtonElement>('#parent .p-remove')!.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#parent .p-pictures li')).toHaveLength(1));
    expect(await pictures.count()).toBe(1);
  });

  it('WR-20: a card can be printed or saved as an image, drawn on the device; other pictures cannot', async () => {
    let t = 1;
    const pictures = new Pictures(memoryBackend(), () => t++);
    await pictures.save('kwanzaa/table', {}, []);
    await pictures.save('writing/greeting-card', { front: 'winter', width: 900, height: 380 }, [], { marks: [] });
    const cardImage = vi.fn(async () => 'data:image/png;base64,AAAA');
    const s = setup(pictures, cardImage);
    unlock(s);
    q('[data-tab="device"]')!.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#parent .p-pictures li')).toHaveLength(2));
    expect(q('.p-pictures')!.textContent).toContain('Card');
    expect(document.querySelectorAll('#parent .p-card-print')).toHaveLength(1);
    expect(document.querySelectorAll('#parent .p-card-save')).toHaveLength(1);
    // Save image: the browser's own download of a data URL (no network).
    const clicked: HTMLAnchorElement[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });
    button('Save image').click();
    await vi.waitFor(() => expect(clicked).toHaveLength(1));
    expect(clicked[0].download).toBe('card.png');
    expect(clicked[0].href).toMatch(/^data:image\/png/);
    click.mockRestore();
    // Print: only the card shows on the printed page.
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.body.classList.contains('p-printing')).toBe(true);
      expect(document.querySelector('#p-print img')!.getAttribute('src')).toMatch(/^data:image\/png/);
    });
    q('.p-card-print')!.click();
    await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    window.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('#p-print')).toBeNull();
    expect(cardImage).toHaveBeenCalledTimes(2);
    print.mockRestore();
  });

  it('WR-20: without the card drawer a card has no print or save buttons', async () => {
    const pictures = new Pictures(memoryBackend(), () => 1);
    await pictures.save('writing/greeting-card', { front: 'winter' }, []);
    const s = setup(pictures);
    unlock(s);
    q('[data-tab="device"]')!.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#parent .p-pictures li')).toHaveLength(1));
    expect(document.querySelector('#parent .p-card-print')).toBeNull();
  });

  it('hides the section without a picture store', () => {
    const s = setup();
    unlock(s);
    q('[data-tab="device"]')!.click();
    expect(q('.p-picture-count')!.closest('section')!.hidden).toBe(true);
  });
});

describe('ParentArea: children (plan section 3)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
    unlock(s);
  });

  const pressed = (sel: string) => q(sel)!.getAttribute('aria-pressed');

  it('starts with one child, the fox, and adds up to four with the next free animal', () => {
    expect(document.querySelectorAll('#parent .p-child')).toHaveLength(1);
    for (let i = 0; i < 3; i++) button('+ Add a child').click();
    expect(s.progress.children.map((c) => c.badge)).toEqual(['fox', 'owl', 'bear', 'bunny']);
    expect(button('+ Add a child')).toBeUndefined();
    // The child just added is the one being set up (and now playing).
    expect(s.progress.child.badge).toBe('bunny');
    expect(pressed(`[data-child="${s.progress.child.id}"]`)).toBe('true');
  });

  it('a taken animal cannot be picked twice', () => {
    button('+ Add a child').click(); // owl, now selected
    expect((q('[data-badge="fox"]') as HTMLButtonElement).disabled).toBe(true);
    q('[data-badge="cat"]')!.click();
    expect(s.progress.child.badge).toBe('cat');
    expect(pressed('[data-badge="cat"]')).toBe('true');
  });

  it('saves a name, band, letters, hand and fewer animations for the selected child only', () => {
    button('+ Add a child').click();
    const second = s.progress.child.id;
    const name = q('.p-name') as HTMLInputElement;
    name.value = 'Ada';
    fire(name, 'change');
    q('[data-band="c"]')!.click();
    q('[data-style="cursive"]')!.click();
    q('[data-hand="left"]')!.click();
    q('[data-calm="on"]')!.click();
    q('[data-tempo="slow"]')!.click();
    q('[data-breaths="3"]')!.click();
    const saved = JSON.parse(s.store.data.get(PROGRESS_KEY)!).children;
    expect(saved[1]).toMatchObject({ id: second, name: 'Ada', band: 'c', style: 'cursive', hand: 'left', calm: true, tempo: 'slow', breaths: 3 });
    expect(saved[0]).toMatchObject({ band: 'a', style: 'print', hand: 'right', calm: false, tempo: 'normal', breaths: 5 });
    expect(q('.p-child-settings h2')!.textContent).toBe("Ada's settings");
  });

  it('"Show words when the guide talks" is off by default, saved per child, and kept across a reload', () => {
    expect(q('[data-captions="off"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('.p-child-settings')!.textContent).toContain('Show words when the guide talks');
    q('[data-captions="on"]')!.click();
    expect(s.progress.child.captions).toBe(true);
    expect(q('[data-captions="on"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(s.store.data.get(PROGRESS_KEY)!).children[0].captions).toBe(true);
    expect(new Progress(s.store).child.captions).toBe(true);
    button('Back to play').click(); // the game hears that something changed
    expect(s.onClose).toHaveBeenCalledWith({ reset: false, changed: true });
    unlock(s);
    q('[data-captions="off"]')!.click();
    expect(s.progress.child.captions).toBeUndefined();
  });

  it('"Words on signs" is off by default, saved per child, and tells the game something changed', () => {
    expect(q('[data-sign-words="off"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('.p-child-settings')!.textContent).toContain('Words on signs');
    q('[data-sign-words="on"]')!.click();
    expect(s.progress.child.signWords).toBe(true);
    expect(q('[data-sign-words="on"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(s.store.data.get(PROGRESS_KEY)!).children[0].signWords).toBe(true);
    expect(new Progress(s.store).child.signWords).toBe(true);
    button('Back to play').click(); // the map redraws with the words
    expect(s.onClose).toHaveBeenCalledWith({ reset: false, changed: true });
    unlock(s);
    q('[data-sign-words="off"]')!.click();
    expect(s.progress.child.signWords).toBeUndefined();
  });

  it('tapping a child makes them the player and tells the game something changed', () => {
    button('+ Add a child').click();
    const first = s.progress.children[0]!.id;
    q(`[data-child="${first}"]`)!.click();
    expect(s.progress.child.id).toBe(first);
    button('Back to play').click();
    expect(s.onClose).toHaveBeenCalledWith({ reset: false, changed: true });
  });

  it('removing a child needs a second tap, and the last child cannot be removed', () => {
    expect(button(/^Remove /)!.hidden).toBe(true);
    button('+ Add a child').click();
    button('Remove Owl').click();
    expect(s.progress.children).toHaveLength(2);
    const owl = s.progress.child.id;
    button(/Tap again to remove Owl/).click();
    expect(s.progress.children.map((c) => c.badge)).toEqual(['fox']);
    expect(s.phonics.forget).toHaveBeenCalledWith(owl);
  });

  it('shows the badge picture when the game gives one', () => {
    s.area.close();
    document.body.innerHTML = '<div id="game"></div>';
    const area = new ParentArea(document.getElementById('game')!, {
      progress: s.progress,
      sound: s.sound,
      now: () => s.clock.t,
      rng: () => 0.3,
      badgeUrl: (b) => `/art/badge-${b}.svg`,
    });
    area.open();
    hold(s, HOLD_MS);
    answerSum(true);
    expect(q('[data-badge="owl"] img')!.getAttribute('src')).toBe('/art/badge-owl.svg');
    expect(q('[data-badge="owl"]')!.getAttribute('aria-label')).toBe('Owl');
  });
});

describe('ParentArea: Progress page', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
    unlock(s);
  });

  it('shows stars per place, levels and recent practice per skill, then goes back', () => {
    s.progress.complete('christmas', 'tree');
    s.progress.recordRound('christmas', 'count', 'count', 'first');
    q('[data-view="progress"]')!.click();
    expect(s.host.dataset.parent).toBe('progress');
    const xmas = q('[data-area="christmas"]')!;
    expect(xmas.textContent).toContain('1 of ');
    expect(q('[data-area="letters"]')!.textContent).toContain('Not yet');
    const skill = q('[data-skill="count"]')!.textContent!;
    expect(skill).toContain('Counts things');
    expect(skill).toContain('first level (1 of 2) in Count the ornaments');
    q('[data-view="settings"]')!.click();
    expect(s.host.dataset.parent).toBe('settings');
  });

  it('says so when nothing has been played', () => {
    q('[data-view="progress"]')!.click();
    expect(q('.p-progress')!.textContent).toContain('Nothing played yet');
    expect(document.querySelectorAll('#parent .p-skills li')).toHaveLength(0);
  });
});

describe('ParentArea: the first name for My name (WR-19)', () => {
  it('with no name, says the animal stands in and where to add one, in settings and on the Progress page', () => {
    const s = setup();
    unlock(s);
    expect(q('.p-name-note')!.textContent).toMatch(/Add one .* until then they use [A-Z]/);
    button('See progress').click();
    expect(q('.p-name-note')!.textContent).toContain('under First name');
  });

  it('with a name, says it stays on this device and the Progress page has no note', () => {
    const s = setup();
    s.progress.updateChild(s.progress.child.id, { name: 'Mia' });
    unlock(s);
    expect(q('.p-name-note')!.textContent).toBe('Optional. Stays on this device. My name and greeting cards use it.');
    button('See progress').click();
    expect(q('.p-name-note')).toBeNull();
  });
});

describe('ParentArea: the grown-up PIN', () => {
  function pinSetup() {
    const mem = memoryStore();
    const pinStore = new PinStore(mem);
    const s = setup(undefined, undefined, pinStore);
    return { ...s, pinStore, pinMem: mem };
  }

  /** Type a PIN on the keypad and tap OK. */
  async function typePin(pin: string) {
    for (const d of pin) {
      const key = [...document.querySelectorAll<HTMLButtonElement>('#parent .p-pin-key')].find((b) => b.textContent === d)!;
      key.click();
    }
    const ok = [...document.querySelectorAll<HTMLButtonElement>('#parent .p-pin-key')].find((b) => b.textContent === 'OK')!;
    ok.click();
    // Wait for the async hash check to complete.
    await vi.waitFor(() => {
      // The gate either opened (settings) or stayed on pin (wrong) or went back to hold.
      const state = document.querySelector('#parent .p-settings') || document.querySelector('#parent .p-pin-pad') || document.querySelector('#parent .p-hold');
      expect(state).not.toBeNull();
    });
  }

  it('without a pinStore dep, no PIN section appears', () => {
    const s = setup();
    unlock(s);
    q('[data-tab="lock"]')!.click();
    expect(q('.p-settings')!.textContent).not.toContain('Grown-up PIN');
  });

  it('with no PIN set, the settings show "Set a PIN"', () => {
    const s = pinSetup();
    unlock(s);
    q('[data-tab="lock"]')!.click();
    expect(s.area.unlocked).toBe(true);
    expect(button('Set a PIN')).toBeTruthy();
    expect(q('.p-settings')!.textContent).toContain('No PIN set');
  });

  it('setting a PIN: type twice, then it is saved', async () => {
    const s = pinSetup();
    unlock(s);
    q('[data-tab="lock"]')!.click();
    button('Set a PIN').click();
    // Type the PIN the first time.
    await typePin('5678');
    // Now it asks to confirm.
    expect(q('.p-card')!.textContent).toContain('Type it again');
    await typePin('5678');
    // Back to settings with the PIN set.
    await vi.waitFor(() => expect(q('.p-settings')).not.toBeNull());
    expect(s.pinStore.hasPin).toBe(true);
    expect(button('Change PIN')).toBeTruthy();
    expect(button('Remove PIN')).toBeTruthy();
  });

  it('mismatched confirmation starts over', async () => {
    const s = pinSetup();
    unlock(s);
    q('[data-tab="lock"]')!.click();
    button('Set a PIN').click();
    await typePin('1234');
    expect(q('.p-card')!.textContent).toContain('Type it again');
    await typePin('4321');
    await vi.waitFor(() => expect(q('.p-wrong')!.hidden).toBe(false));
    expect(q('.p-wrong')!.textContent).toContain('do not match');
    expect(s.pinStore.hasPin).toBe(false);
  });

  it('with a PIN set, the gate shows the keypad instead of the sum', async () => {
    const s = pinSetup();
    await s.pinStore.set('1234');
    s.area.open();
    hold(s, HOLD_MS);
    expect(q('.p-pin-pad')).not.toBeNull();
    expect(q('.p-sum')).toBeNull();
  });

  it('the right PIN opens settings', async () => {
    const s = pinSetup();
    await s.pinStore.set('1234');
    s.area.open();
    hold(s, HOLD_MS);
    await typePin('1234');
    await vi.waitFor(() => expect(q('.p-settings')).not.toBeNull());
    expect(s.area.unlocked).toBe(true);
  });

  it('a wrong PIN shows an error; three wrong go back to the hold', async () => {
    const s = pinSetup();
    await s.pinStore.set('1234');
    s.area.open();
    hold(s, HOLD_MS);
    // First wrong
    await typePin('9999');
    await vi.waitFor(() => expect(q('.p-wrong')!.hidden).toBe(false));
    // Second wrong
    await typePin('9999');
    await vi.waitFor(() => expect(q('.p-wrong')!.hidden).toBe(false));
    // Third wrong: back to hold
    await typePin('9999');
    await vi.waitFor(() => expect(q('.p-hold')).not.toBeNull());
    expect(q('.p-pin-pad')).toBeNull();
  });

  it('removing the PIN restores the sum flow', async () => {
    const s = pinSetup();
    await s.pinStore.set('1234');
    // Open with PIN
    s.area.open();
    hold(s, HOLD_MS);
    await typePin('1234');
    await vi.waitFor(() => expect(q('.p-settings')).not.toBeNull());
    q('[data-tab="lock"]')!.click();
    // Remove the PIN
    button('Remove PIN').click();
    await vi.waitFor(() => expect(button('Set a PIN')).toBeTruthy());
    expect(s.pinStore.hasPin).toBe(false);
    // Close and reopen: sum flow
    button('Back to play').click();
    s.area.open();
    hold(s, HOLD_MS);
    expect(q('.p-sum')).not.toBeNull();
    expect(q('.p-pin-pad')).toBeNull();
  });

  it('hides Jump to a place when no jump dep is given', () => {
    const s = setup();
    unlock(s);
    q('[data-tab="jump"]')!.click();
    expect(q('.p-jumps')).toBeNull();
  });

  it('the PIN is never stored in plaintext in localStorage', async () => {
    const s = pinSetup();
    await s.pinStore.set('9876');
    const raw = s.pinMem.data.get(PIN_KEY)!;
    expect(raw).not.toContain('9876');
  });
});

describe('ParentArea: jump to a place', () => {
  function withJump() {
    document.body.innerHTML = '<div id="game"></div>';
    const host = document.getElementById('game')!;
    const progress = new Progress(memoryStore());
    const sound = { muted: false, setMuted: vi.fn() };
    const clock = { t: 0 };
    const jump = { place: vi.fn(), activity: vi.fn() };
    const area = new ParentArea(host, { progress, sound, now: () => clock.t, rng: () => 0.3, jump });
    return { host, clock, area, jump };
  }

  it('lists every place and every activity, and marks closed places', () => {
    const s = withJump();
    unlock(s);
    q('[data-tab="jump"]')!.click();
    const places = [...document.querySelectorAll<HTMLButtonElement>('#parent .p-jump-place')];
    expect(places.map((b) => b.dataset.place)).toEqual(PLACES.map((p) => p.id));
    for (const place of PLACES) {
      const b = places.find((x) => x.dataset.place === place.id)!;
      expect(b.dataset.open).toBe(isOpen(place) ? '1' : '0');
      expect(b.textContent).toContain(place.name);
      if (!isOpen(place)) expect(b.textContent).toContain('coming soon');
      const world = findWorld(place.id);
      const acts = [...document.querySelectorAll<HTMLButtonElement>(`#parent .p-jump-act[data-place="${place.id}"]`)];
      const expected = world ? allActivities(world) : [];
      expect(acts.map((a) => a.dataset.activity)).toEqual(expected.map((a) => a.id));
      for (const a of expected) {
        const button = acts.find((x) => x.dataset.activity === a.id)!;
        if (a.kind) expect(button.textContent).toBe(gameName(a.kind));
      }
    }
  });

  it('closes the area and calls the jump dep with the place or activity ids', () => {
    const s = withJump();
    unlock(s);
    q('[data-tab="jump"]')!.click();
    const place = document.querySelector<HTMLButtonElement>('#parent .p-jump-place[data-place="letters"]')!;
    place.click();
    expect(s.area.isOpen).toBe(false);
    expect(s.host.dataset.parent).toBe('closed');
    expect(s.jump.place).toHaveBeenCalledWith('letters');
    expect(s.jump.activity).not.toHaveBeenCalled();

    s.area.open();
    hold(s, HOLD_MS);
    answerSum(true);
    q('[data-tab="jump"]')!.click();
    const act = document.querySelector<HTMLButtonElement>('#parent .p-jump-act[data-place="letters"]')!;
    const id = act.dataset.activity;
    act.click();
    expect(s.area.isOpen).toBe(false);
    expect(s.jump.activity).toHaveBeenCalledWith('letters', id);
  });
});

describe('ParentArea: studios in the Jump list (triage t-110)', () => {
  function withStudios(canOpen = true) {
    document.body.innerHTML = '<div id="game"></div>';
    const host = document.getElementById('game')!;
    const progress = new Progress(memoryStore());
    const sound = { muted: false, setMuted: vi.fn() };
    const clock = { t: 0 };
    const studio = vi.fn();
    const jump = { place: vi.fn(), activity: vi.fn(), ...(canOpen ? { studio } : {}) };
    const area = new ParentArea(host, { progress, sound, now: () => clock.t, rng: () => 0.3, jump });
    unlock({ area, clock });
    q('[data-tab="jump"]')!.click();
    const search = (typed: string) => {
      const box = q<HTMLInputElement>('.p-jump-search')!;
      box.value = typed;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const shown = () => [...document.querySelectorAll<HTMLButtonElement>('#parent .p-jump-studio')].filter((b) => !b.hidden && !b.closest<HTMLElement>('.p-jump-world')!.hidden);
    return { host, clock, area, jump, studio, search, shown };
  }

  it('lists every open studio under its place, beside the games, and no closed one', () => {
    withStudios();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('#parent .p-jump-studio')];
    expect(buttons.map((b) => b.dataset.studio).sort()).toEqual(openStudios().map((s) => s.id).sort());
    for (const b of buttons) {
      const studio = findStudio(b.dataset.studio!)!;
      expect(b.textContent).toBe(studio.name);
      expect(b.dataset.place).toBe(studioRoom(studio)!.worldId);
      // In its place's fold, in the same row of buttons as the place's games.
      const fold = b.closest<HTMLElement>('details.p-jump-world')!;
      expect(fold.dataset.place).toBe(b.dataset.place);
      expect(b.parentElement!.classList.contains('p-jump-acts')).toBe(true);
      expect(b.parentElement!.querySelector('.p-jump-act')).not.toBeNull();
    }
    const calm = q<HTMLElement>('details.p-jump-world[data-place="calm"]')!;
    expect([...calm.querySelectorAll<HTMLElement>('.p-jump-studio')].map((b) => b.textContent)).toEqual(['Train Table', 'Band Jam', 'Star Hill']);
    expect(calm.querySelector('.p-jump-count')!.textContent).toMatch(/^\d+ games, 3 studios$/);
    // A place with no studio says only its games.
    expect(q('details.p-jump-world[data-place="shore"] .p-jump-count')!.textContent).toMatch(/^\d+ games?$/);
  });

  it('search finds the train table by "train" and by "choo", and opens its place', () => {
    const s = withStudios();
    s.search('train');
    expect(s.shown().map((b) => b.dataset.studio)).toEqual(['train']);
    const calm = q<HTMLDetailsElement>('details.p-jump-world[data-place="calm"]')!;
    expect(calm.hidden).toBe(false);
    expect(calm.open).toBe(true);
    // The letters game with "train" in its id is still found too.
    expect(q<HTMLElement>('.p-jump-act[data-activity="abc-train"]')!.hidden).toBe(false);

    for (const typed of ['choo', 'Choo Choo', 'choo-choo', 'railway', 'tracks']) {
      s.search(typed);
      expect(s.shown().map((b) => b.dataset.studio), typed).toEqual(['train']);
      // Only Cloud Meadow is left, and only the train in it.
      const places = [...document.querySelectorAll<HTMLElement>('#parent .p-jump-world')].filter((d) => !d.hidden);
      expect(places.map((d) => d.dataset.place), typed).toEqual(['calm']);
      expect([...calm.querySelectorAll<HTMLElement>('.p-jump-act')].every((b) => b.hidden), typed).toBe(true);
    }
    expect(q('.p-jump-empty')!.hidden).toBe(true);

    s.search('band jam');
    expect(s.shown().map((b) => b.dataset.studio)).toEqual(['band']);
    // A closed studio is not found.
    s.search('kite workshop');
    expect(s.shown()).toEqual([]);
    expect(q('.p-jump-empty')!.hidden).toBe(false);
  });

  it('tapping a studio closes the area and asks for that studio', () => {
    const s = withStudios();
    s.search('choo');
    s.shown()[0]!.click();
    expect(s.area.isOpen).toBe(false);
    expect(s.host.dataset.parent).toBe('closed');
    expect(s.studio).toHaveBeenCalledExactlyOnceWith('train');
    expect(s.jump.place).not.toHaveBeenCalled();
    expect(s.jump.activity).not.toHaveBeenCalled();
  });

  it('shows no studios when the host cannot open them (the flat look has none)', () => {
    const s = withStudios(false);
    expect(document.querySelectorAll('#parent .p-jump-studio')).toHaveLength(0);
    expect(q('details.p-jump-world[data-place="calm"] .p-jump-count')!.textContent).toMatch(/^\d+ games$/);
    s.search('choo');
    expect(q('.p-jump-empty')!.hidden).toBe(false);
  });
});

describe('ParentArea: 4-tab layout & Jump search (PANT-2483)', () => {
  it('renders 4 tabs and filters Jump worlds live via search', () => {
    document.body.innerHTML = '<div id="game"></div>';
    const host = document.getElementById('game')!;
    const progress = new Progress(memoryStore());
    const sound = { muted: false, setMuted: vi.fn() };
    const clock = { t: 0 };
    const jump = { place: vi.fn(), activity: vi.fn() };
    const area = new ParentArea(host, { progress, sound, now: () => clock.t, rng: () => 0.3, jump });
    unlock({ area, clock });

    const tabs = [...document.querySelectorAll<HTMLButtonElement>('#parent [role="tab"]')];
    expect(tabs.map((t) => t.dataset.tab)).toEqual(['kids', 'jump', 'lock', 'device']);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    // Switch to Jump tab: all world accordions start collapsed
    q('[data-tab="jump"]')!.click();
    const accordions = [...document.querySelectorAll<HTMLDetailsElement>('#parent details.p-jump-world')];
    expect(accordions.length).toBeGreaterThan(0);
    expect(accordions.every((d) => !d.open)).toBe(true);

    // Search narrows places and auto-opens matching accordion
    const search = document.querySelector<HTMLInputElement>('#parent .p-jump-search')!;
    search.value = 'find-letter';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const lettersDetails = document.querySelector<HTMLDetailsElement>('#parent details.p-jump-world[data-place="letters"]')!;
    expect(lettersDetails.hidden).toBe(false);
    expect(lettersDetails.open).toBe(true);
    const numbersDetails = document.querySelector<HTMLDetailsElement>('#parent details.p-jump-world[data-place="numbers"]')!;
    expect(numbersDetails.hidden).toBe(true);
  });
});

describe('ParentArea: Parental Area / Game Lock (PANT-2430)', () => {
  it('locks to a selected world or activity, calls onAreaLockChange, and unlocks cleanly', () => {
    document.body.innerHTML = '<div id="game"></div>';
    const host = document.getElementById('game')!;
    const progress = new Progress(memoryStore());
    const sound = { muted: false, setMuted: vi.fn() };
    const areaLock = new AreaLockStore(memoryStore());
    const onAreaLockChange = vi.fn();
    const clock = { t: 0 };
    const area = new ParentArea(host, {
      progress,
      sound,
      areaLock,
      onAreaLockChange,
      currentLocation: () => ({ kind: 'world', worldId: 'letters', zoneId: 'main' }),
      now: () => clock.t,
      rng: () => 0.3,
    });
    unlock({ area, clock });
    q('[data-tab="lock"]')!.click();

    expect(q('.p-lock-status')!.getAttribute('data-locked')).toBe('0');
    // Quick-lock to current location closes settings and persists lock
    q('[data-lock-current="1"]')!.click();
    expect(area.isOpen).toBe(false);
    expect(areaLock.lock).toEqual({ kind: 'world', worldId: 'letters', zoneId: 'main' });
    expect(onAreaLockChange).toHaveBeenLastCalledWith({ kind: 'world', worldId: 'letters', zoneId: 'main' });

    // Reopen, switch to Lock tab, and unlock
    unlock({ area, clock });
    q('[data-tab="lock"]')!.click();
    expect(q('.p-lock-status')!.getAttribute('data-locked')).toBe('1');
    q('[data-lock-clear="1"]')!.click();
    expect(areaLock.locked).toBe(false);
    expect(onAreaLockChange).toHaveBeenLastCalledWith(null);

    // Pick a single activity via dropdowns and lock
    const worldSel = document.querySelector<HTMLSelectElement>('#parent [data-lock-world]')!;
    worldSel.value = 'letters';
    worldSel.dispatchEvent(new Event('change'));
    const scopeSel = document.querySelector<HTMLSelectElement>('#parent [data-lock-scope]')!;
    scopeSel.value = 'activity:find-letter';
    scopeSel.dispatchEvent(new Event('change'));
    q('[data-lock-apply="1"]')!.click();
    expect(areaLock.lock).toEqual({ kind: 'activity', worldId: 'letters', activityId: 'find-letter' });
  });
});

describe('ParentArea: About Ramble Hollow (PANT-2402)', () => {
  it('shows the plain-language About Ramble Hollow summary on the Device tab behind the gate', () => {
    const s = setup();
    unlock(s);
    q('[data-tab="device"]')!.click();

    const about = q('.p-about');
    expect(about).not.toBeNull();
    const text = about!.textContent ?? '';
    expect(text).toContain('About Ramble Hollow');
    expect(text).toContain('free');
    expect(text).toContain('no ads');
    expect(text).toContain('no purchases');
    expect(text).toContain('no accounts');
    expect(text).toContain('no data collected');
    expect(text).toContain('stays on this device');
    expect(text).toContain('no outside links');
  });
});

describe('ParentArea: Adaptive Learning Tab', () => {
  it('renders the Learning tab with presets, mastery summary, explainability top-3, and launch/lock actions', async () => {
    const { LearningSessionStore } = await import('../../src/core/learningSession');
    document.body.innerHTML = '<div id="game"></div>';
    const host = document.getElementById('game')!;
    const progress = new Progress(memoryStore());
    const sound = { muted: false, setMuted: vi.fn() };
    const areaLock = new AreaLockStore(memoryStore());
    const onAreaLockChange = vi.fn();
    const learningStore = new LearningSessionStore(memoryStore());
    const launchTrail = vi.fn();
    const clock = { t: 10_000 };

    const area = new ParentArea(host, {
      progress,
      sound,
      areaLock,
      onAreaLockChange,
      learning: { store: learningStore, launchTrail },
      now: () => clock.t,
      rng: () => 0.3,
    });

    unlock({ area, clock });
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('#parent [role="tab"]')];
    expect(tabs.map((t) => t.dataset.tab)).toEqual(['kids', 'learning', 'jump', 'lock', 'device']);

    q('[data-tab="learning"]')!.click();
    expect(q('.p-learning-section')).not.toBeNull();
    expect(q('.p-explain-card')).not.toBeNull();
    expect(document.querySelectorAll('#parent .p-explain-item').length).toBeGreaterThan(0);

    // Switch preset to Math Only
    q('[data-preset="math-only"]')!.click();
    expect(learningStore.getConfig(progress.child.id).presetId).toBe('math-only');

    // Lock Child to Trail sets AreaLock kind 'learning' and launches Trail
    q('[data-learn-lock="1"]')!.click();
    expect(area.isOpen).toBe(false);
    expect(areaLock.lock).toEqual({ kind: 'learning', presetId: 'math-only' });
    expect(onAreaLockChange).toHaveBeenLastCalledWith({ kind: 'learning', presetId: 'math-only' });
    expect(launchTrail).toHaveBeenCalledWith({ presetId: 'math-only', locked: true });
  });
});

describe('ParentArea: the Voice setting (per child)', () => {
  type Choice = { id: string; label: string; ready: boolean; canSave: boolean };
  const usual: Choice = { id: 'default', label: 'Usual voice', ready: true, canSave: false };
  function withVoices(list: () => Choice[], save?: (voice: string, onProgress: (done: number, total: number) => void) => Promise<boolean>) {
    document.body.innerHTML = '<div id="game"></div>';
    const host = document.getElementById('game')!;
    const progress = new Progress(memoryStore());
    const sound = { muted: false, setMuted: vi.fn() };
    const clock = { t: 0 };
    const area = new ParentArea(host, { progress, sound, now: () => clock.t, rng: () => 0.3, voices: { choices: list, ...(save ? { save } : {}) } });
    return { host, clock, area, progress };
  }

  it('is hidden while there is only the usual voice (a child never sees a voice they cannot use)', () => {
    const s = withVoices(() => [usual]);
    unlock(s);
    expect(q('[data-voice]')).toBeNull();
    expect(q('.p-child-settings')!.textContent).not.toContain('Voice');
  });

  it('lists the usual voice and every ready set; the pick is this child’s only', () => {
    const s = withVoices(() => [usual, { id: 'dad', label: 'Dad', ready: true, canSave: false }]);
    unlock(s);
    expect([...document.querySelectorAll<HTMLButtonElement>('#parent [data-voice]')].map((b) => b.textContent)).toEqual(['Usual voice', 'Dad']);
    expect(q('[data-voice="default"]')!.getAttribute('aria-pressed')).toBe('true');
    q<HTMLButtonElement>('[data-voice="dad"]')!.click();
    expect(s.progress.child.voice).toBe('dad');
    expect(q('[data-voice="dad"]')!.getAttribute('aria-pressed')).toBe('true');
    const first = s.progress.child.id;
    s.progress.addChild('owl');
    s.progress.selectChild(s.progress.children.find((c) => c.id !== first)!.id);
    s.area.close();
    unlock(s);
    expect(q('[data-voice="default"]')!.getAttribute('aria-pressed')).toBe('true');
    q<HTMLButtonElement>('[data-voice="default"]')!.click();
    expect(s.progress.children.find((c) => c.id === first)!.voice).toBe('dad');
  });

  it('a confirmed set outside the install is offered to save for offline, with progress, then it can be picked', async () => {
    let saved = false;
    let finish: (ok: boolean) => void = () => undefined;
    const save = vi.fn((_voice: string, onProgress: (done: number, total: number) => void) => {
      onProgress(1, 3);
      return new Promise<boolean>((r) => (finish = (ok) => r(ok)));
    });
    const s = withVoices(() => [usual, { id: 'kore', label: 'Kore', ready: saved, canSave: !saved }], save);
    unlock(s);
    expect(q('[data-voice="kore"]')).toBeNull();
    q<HTMLButtonElement>('[data-voice-save="kore"]')!.click();
    expect(save).toHaveBeenCalledWith('kore', expect.any(Function));
    expect(q('.p-voice-save-note')!.textContent).toBe('Saving Kore: 1 of 3');
    expect(q<HTMLButtonElement>('[data-voice-save="kore"]')!.disabled).toBe(true);
    saved = true;
    finish(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(q('[data-voice-save="kore"]')).toBeNull();
    expect(q('[data-voice="kore"]')).not.toBeNull();
  });

  it('a failed save says so and can be tried again', async () => {
    const s = withVoices(() => [usual, { id: 'kore', label: 'Kore', ready: false, canSave: true }], async () => false);
    unlock(s);
    q<HTMLButtonElement>('[data-voice-save="kore"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(q('.p-voice-save-note')!.textContent).toMatch(/could not be saved/);
    expect(q<HTMLButtonElement>('[data-voice-save="kore"]')!.disabled).toBe(false);
  });
});

describe('ParentArea: keep the tablet on Ramble Hollow (t-107)', () => {
  function withStay(platform: 'web' | 'android' | 'ios', stay?: { available: boolean; wanted: boolean; pinned: boolean; failed: boolean; answer: 'yes' | 'no' | 'broken' }) {
    const host = document.createElement('div');
    host.id = 'game';
    document.body.replaceChildren(host);
    const progress = new Progress(memoryStore());
    const sound = { muted: false, setMuted: vi.fn() };
    const clock = { t: 0 };
    const setting = stay && {
      ...stay,
      turnOn: vi.fn(async () => {
        if (setting!.answer === 'broken') {
          setting!.failed = true;
          return;
        }
        setting!.wanted = true;
        setting!.pinned = setting!.answer === 'yes';
      }),
      turnOff: vi.fn(async () => {
        setting!.wanted = false;
        setting!.pinned = false;
      }),
    };
    const area = new ParentArea(host, { progress, sound, now: () => clock.t, rng: () => 0.3, appPlatform: platform, stay: setting, pinStore: new PinStore(memoryStore()) });
    const s = { host, clock, area, stay: setting };
    unlock(s);
    q('[data-tab="lock"]')!.click();
    return s;
  }
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const text = () => q('.p-stay')!.textContent!;

  it('in the Android app it is a switch, first on the Lock tab: on asks the tablet to pin, and the words follow what the tablet says', async () => {
    const s = withStay('android', { available: true, wanted: false, pinned: false, failed: false, answer: 'yes' });
    expect(q('[data-panel="lock"]')!.firstElementChild).toBe(q('.p-stay'));
    expect(q('.p-stay')!.dataset.stay).toBe('off');
    expect(q('[data-stay-lock="off"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(text()).toContain('cannot wander off into another app');
    expect(text()).toContain('hold Back and Overview together');
    expect(text()).toContain('asking for the PIN before unpinning');

    q('[data-stay-lock="on"]')!.click();
    await settle();
    expect(s.stay!.turnOn).toHaveBeenCalledTimes(1);
    expect(q('.p-stay')!.dataset.stay).toBe('on');
    expect(q('[data-stay-lock="on"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('.p-stay-now')!.textContent).toContain('pinned now');

    q('[data-stay-lock="off"]')!.click();
    await settle();
    expect(s.stay!.turnOff).toHaveBeenCalledTimes(1);
    expect(q('.p-stay')!.dataset.stay).toBe('off');
  });

  it('"no thanks" on the tablet: the switch stays on and the words say it is not pinned yet', async () => {
    withStay('android', { available: true, wanted: false, pinned: false, failed: false, answer: 'no' });
    q('[data-stay-lock="on"]')!.click();
    await settle();
    expect(q('[data-stay-lock="on"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('.p-stay-now')!.textContent).toContain('not pinned yet');
  });

  it('a tablet that will not pin: the switch is off again and the words say why', async () => {
    withStay('android', { available: true, wanted: false, pinned: false, failed: false, answer: 'broken' });
    q('[data-stay-lock="on"]')!.click();
    await settle();
    expect(q('[data-stay-lock="off"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('.p-stay-now')!.textContent).toContain('would not pin');
  });

  it('the Lock tab follows the tablet when it is pinned or unpinned from outside', () => {
    const s = withStay('android', { available: true, wanted: true, pinned: false, failed: false, answer: 'yes' });
    expect(q('.p-stay-now')!.textContent).toContain('not pinned yet');
    s.stay!.pinned = true;
    s.area.refreshLock();
    expect(q('.p-stay-now')!.textContent).toContain('pinned now');
    // On another tab nothing is drawn again.
    q('[data-tab="kids"]')!.click();
    const kids = q('[data-panel="kids"]');
    s.area.refreshLock();
    expect(s.host.dataset.parentTab).toBe('kids');
    expect(q('[data-panel="kids"]')).toBe(kids);
  });

  it('says how the hand-over goes, and never that the tablet asks by itself', () => {
    withStay('android', { available: true, wanted: true, pinned: true, failed: false, answer: 'yes' });
    expect(text()).toContain('waits behind a padlock until it is pinned');
    expect(text()).toContain('before you hand the tablet over');
    expect(text()).not.toContain('the tablet asks to pin it');
  });

  it('a change on the tablet does not wipe a PIN being typed', () => {
    const s = withStay('android', { available: true, wanted: true, pinned: false, failed: false, answer: 'yes' });
    [...document.querySelectorAll<HTMLButtonElement>('#parent button')].find((b) => b.textContent === 'Set a PIN')!.click();
    const pad = q('.p-pin-pad');
    expect(pad).not.toBeNull();
    expect(q('[data-panel="lock"]')).toBeNull();
    s.stay!.pinned = true;
    s.area.refreshLock();
    expect(q('.p-pin-pad')).toBe(pad);
  });

  it('on an iPad there is no switch: the steps for Guided Access, with its passcode', () => {
    withStay('ios');
    expect(q('.p-stay')!.dataset.stay).toBe('steps');
    expect(q('[data-stay-lock]')).toBeNull();
    expect(text()).toContain('Guided Access');
    expect(text()).toContain('passcode');
    expect(document.querySelectorAll('#parent .p-stay .p-steps li').length).toBe(3);
    expect(text()).not.toContain('Google Play');
  });

  it('in a browser there is no switch: it says a page cannot hold the screen and gives the steps for both kinds of tablet, folded', () => {
    withStay('web');
    expect(q('[data-stay-lock]')).toBeNull();
    expect(text()).toContain('A web page cannot hold the screen');
    const folded = [...document.querySelectorAll<HTMLDetailsElement>('#parent .p-stay details')];
    expect(folded.map((d) => d.querySelector('summary')!.textContent)).toEqual(['On an iPad', 'On an Android tablet']);
    expect(folded.every((d) => !d.open)).toBe(true);
    // Nothing in the grown-ups' area is a link out (kids-safety rule).
    expect(document.querySelectorAll('#parent .p-stay a').length).toBe(0);
  });

  it('a tablet app that cannot pin (the switch is not available) shows the steps, not a dead switch', () => {
    withStay('android', { available: false, wanted: false, pinned: false, failed: false, answer: 'yes' });
    expect(q('[data-stay-lock]')).toBeNull();
    expect(q('.p-stay')!.dataset.stay).toBe('steps');
    expect(text()).toContain('app pinning');
    expect(text()).not.toContain('web page');
  });
});
