import { describe, expect, it, vi } from 'vitest';
import { HOLD_MS } from '../../src/core/gate';
import { PIN_KEY } from '../../src/core/pin';
import { memoryBackend, Pictures } from '../../src/core/pictures';
import { Progress, PROGRESS_KEY } from '../../src/core/progress';
import { checkCopy, COPY_MAX_BYTES, copyText, makeCopy, REFUSAL_WORDS } from '../../src/core/progressCopy';
import type { CopySaver, SaveOutcome } from '../../src/parent/copyFile';
import { COPY_WORDS, ParentArea } from '../../src/parent/parentArea';

function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

const TODAY = new Date(2026, 11, 23, 9, 30);
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

function setup(opts: { saver?: CopySaver | null; nativeApp?: boolean; outcome?: SaveOutcome; withCopy?: boolean; pictures?: Pictures } = {}) {
  document.body.innerHTML = '<div id="game"></div>';
  const host = document.getElementById('game')!;
  const store = memoryStore();
  const progress = new Progress(store);
  const clock = { t: 0 };
  const onClose = vi.fn();
  const saved: { name: string; text: string }[] = [];
  const saver: CopySaver | null =
    opts.saver !== undefined
      ? opts.saver
      : { how: 'download', save: async (name, text) => (saved.push({ name, text }), opts.outcome ?? 'saved') };
  const replaced = vi.fn(() => progress.reload());
  const area = new ParentArea(host, {
    progress,
    sound: { muted: false, setMuted: () => undefined },
    now: () => clock.t,
    rng: () => 0.3,
    onClose,
    pictures: opts.pictures,
    copy: opts.withCopy === false ? undefined : { store, saver, nativeApp: opts.nativeApp ?? false, replaced, today: () => TODAY },
  });
  return { host, store, progress, clock, onClose, saved, replaced, area };
}

const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(`#parent ${sel}`);
const fire = (node: Element, type: string) => node.dispatchEvent(new Event(type, { bubbles: true }));

function toDevice(s: ReturnType<typeof setup>) {
  s.area.open();
  const b = q('.p-hold')!;
  fire(b, 'pointerdown');
  s.clock.t += HOLD_MS;
  fire(b, 'pointerup');
  const [, a, c, d] = /What is (\d+) \+ (\d+) \+ (\d+)\?/.exec(q('.p-sum')!.textContent!)!;
  for (const digit of String(Number(a) + Number(c) + Number(d))) {
    [...document.querySelectorAll<HTMLButtonElement>('#parent .p-num-key')].find((x) => x.textContent === digit)!.click();
  }
  s.area.selectTab('device');
}

/** Pick a file in "Bring back a copy", as the device's file picker would. */
async function pick(file: File | { size: number; text(): Promise<string> }) {
  const input = q<HTMLInputElement>('.p-copy-file')!;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fire(input, 'change');
  await settle();
}

/** A copy from another device: Mia with three stars and Owl with one. */
function otherDevice(): string {
  const store = memoryStore();
  const progress = new Progress(store);
  progress.updateChild('c1', { name: 'Mia' });
  for (const id of ['find-letter', 'letter-pairs', 'letter-sounds']) progress.complete('letters', id);
  progress.selectChild(progress.addChild('owl')!);
  progress.complete('numbers', 'count-tap');
  progress.selectChild('c1');
  return copyText(makeCopy(store, new Date(2026, 11, 20, 18, 0)));
}

describe('Grown-ups: keep the progress', () => {
  it('is in the Device tab, behind the gate, with plain words and no exclamation marks', () => {
    const s = setup();
    s.area.open();
    expect(q('.p-copy')).toBeNull();
    toDevice(s);
    expect(q('.p-copy h2')!.textContent).toBe('Keep the progress');
    expect(q('.p-copy-save')!.textContent).toBe('Save a copy');
    expect(q('.p-copy-bring')!.textContent).toBe('Bring back a copy');
    expect(q('.p-copy-undo')).toBeNull();
    expect(q('.p-copy-note')!.hidden).toBe(true);
    const input = q<HTMLInputElement>('.p-copy-file')!;
    expect(input.type).toBe('file');
    expect(input.accept).toBe('application/json,.json');
    const sample = { children: [{ name: 'Fox', stars: 30 }, { name: 'Mia', stars: 7 }], stars: 37, savedAt: new Date(2026, 11, 23) };
    const said: string[] = [
      ...Object.values(COPY_WORDS).flatMap((words) => (typeof words === 'string' ? [words] : [])),
      COPY_WORDS.saved('ramble-hollow-progress-2026-12-23.json'),
      COPY_WORDS.holds(sample),
      COPY_WORDS.replaces(sample),
    ];
    expect(said).toHaveLength(Object.keys(COPY_WORDS).length);
    for (const text of said) {
      expect(text.length).toBeGreaterThan(3);
      expect(text).not.toContain('!');
      expect(text.toLowerCase()).not.toContain('free download');
    }
    expect(COPY_WORDS.holds(sample)).toBe('This copy was saved on 23 December 2026. It holds 2 children and 37 stars (Fox 30, Mia 7).');
    expect(COPY_WORDS.replaces(sample)).toBe('This replaces what is on this device: 2 children and 37 stars (Fox 30, Mia 7).');
    expect(COPY_WORDS.what).toContain('PIN');
    expect(COPY_WORDS.what).toContain('sends nothing');
  });

  it('is not there on a host that does not offer it', () => {
    const s = setup({ withCopy: false });
    toDevice(s);
    expect(q('.p-copy')).toBeNull();
  });

  it('Save a copy hands the saver a file named for the day, holding this device’s progress and no PIN', async () => {
    const s = setup();
    s.progress.complete('letters', 'find-letter');
    s.store.setItem(PIN_KEY, JSON.stringify({ salt: 'ab'.repeat(16), hash: 'cd'.repeat(32) }));
    toDevice(s);
    q('.p-copy-save')!.click();
    await settle();
    expect(s.saved).toHaveLength(1);
    expect(s.saved[0].name).toBe('ramble-hollow-progress-2026-12-23.json');
    const copy = JSON.parse(s.saved[0].text);
    expect(copy).toMatchObject({ app: 'ramble-hollow', kind: 'progress', version: 1, savedAt: TODAY.toISOString() });
    expect(copy.progress.children[0].done).toEqual(['letters/find-letter']);
    expect(s.saved[0].text).not.toContain('ab'.repeat(16));
    expect(s.saved[0].text).not.toContain('cd'.repeat(32));
    expect(q('.p-copy-note')!.textContent).toBe('The copy is named ramble-hollow-progress-2026-12-23.json. Look for it in this device’s downloads.');
    // Saving changes nothing here.
    expect(s.replaced).not.toHaveBeenCalled();
  });

  it('says what happened when the share sheet was closed or the device could not save', async () => {
    for (const [outcome, words, bad] of [['shared', COPY_WORDS.shared, 'no'], ['cancelled', COPY_WORDS.cancelled, 'no'], ['failed', COPY_WORDS.failed, 'yes']] as const) {
      const s = setup({ outcome });
      toDevice(s);
      q('.p-copy-save')!.click();
      await settle();
      expect(q('.p-copy-note')!.textContent).toBe(words);
      expect(q('.p-copy-note')!.dataset.bad).toBe(bad);
    }
  });

  it('a tablet app that cannot save a file shows no Save button, says why, and still brings a copy back', () => {
    const s = setup({ saver: null, nativeApp: true });
    toDevice(s);
    expect(q('.p-copy-save')).toBeNull();
    expect(q('.p-copy-nosave')!.textContent).toBe(COPY_WORDS.noSave);
    expect(q('.p-copy-bring')).not.toBeNull();
    expect(q('.p-copy-backup')!.textContent).toContain('own backup');
    expect(q('.p-copy-move')).toBeNull();
  });

  it('in a browser it says how to move to the tablet app, and nothing about a backup it does not have', () => {
    const s = setup();
    toDevice(s);
    expect(q('.p-copy-move')!.textContent).toBe(COPY_WORDS.move);
    expect(q('.p-copy-backup')).toBeNull();
    expect(q('.p-copy-nosave')).toBeNull();
  });

  it('Bring back a copy shows what the file holds and what it replaces, and changes nothing until a yes', async () => {
    const s = setup();
    s.progress.complete('woods', 'leaf-sort');
    const before = s.store.getItem(PROGRESS_KEY);
    toDevice(s);
    await pick(new File([otherDevice()], 'ramble-hollow-progress-2026-12-20.json', { type: 'application/json' }));
    expect(q('.p-copy')!.dataset.copy).toBe('confirm');
    expect(q('.p-copy-holds')!.textContent).toBe('This copy was saved on 20 December 2026. It holds 2 children and 4 stars (Mia 3, Owl 1).');
    expect(q('.p-copy-replaces')!.textContent).toBe('This replaces what is on this device: 1 child and 1 star.');
    expect(q('.p-copy-cancel')!.textContent).toBe('Cancel');
    expect(q('.p-copy-replace')!.textContent).toBe('Replace what is on this device');
    // While it asks, the other buttons are away, and nothing has changed.
    expect(q('.p-copy-save')).toBeNull();
    expect(s.store.getItem(PROGRESS_KEY)).toBe(before);
    expect(s.replaced).not.toHaveBeenCalled();
  });

  it('each step brings its answer back into view, because a redraw starts the panel at the top', async () => {
    const s = setup();
    const seen: string[] = [];
    const proto = Element.prototype as { scrollIntoView?: (this: Element) => void };
    const had = proto.scrollIntoView;
    proto.scrollIntoView = function () {
      seen.push(this.className);
    };
    try {
      toDevice(s);
      expect(seen).toEqual([]);
      await pick(new File([otherDevice()], 'copy.json'));
      expect(seen.pop()).toBe('p-copy-ask');
      q('.p-copy-replace')!.click();
      expect(seen.pop()).toBe('p-help p-copy-note');
      q('.p-copy-undo')!.click();
      expect(seen.pop()).toBe('p-help p-copy-note');
      await pick(new File(['not a copy'], 'notes.txt'));
      expect(seen.pop()).toBe('p-help p-copy-note');
      expect(seen).toEqual([]);
    } finally {
      if (had) proto.scrollIntoView = had;
      else delete proto.scrollIntoView;
    }
  });

  it("a yes takes every child's drawing off the easel, for the copy's children have the same ids; My pictures stays; a no takes none (ow-11)", async () => {
    let t = 1;
    const pictures = new Pictures(memoryBackend(), () => t++);
    const marks = [{ kind: 'stroke' as const, tool: 'crayon', color: 'red', widths: [8], points: [1, 2] }];
    for (const child of ['c1', 'c2']) await pictures.save('calm/free-draw', {}, [], { marks }, child);
    const s = setup({ pictures });
    toDevice(s);
    expect(COPY_WORDS.what).toContain('off the easel');
    expect(COPY_WORDS.what, 'told before the yes').toContain('A drawing that is only on the easel is lost.');
    await pick(new File([otherDevice()], 'copy.json'));
    q('.p-copy-cancel')!.click();
    await settle();
    expect(await pictures.last('c1')).not.toBeNull();
    await pick(new File([otherDevice()], 'copy.json'));
    q('.p-copy-replace')!.click();
    expect(await pictures.last('c1')).toBeNull();
    expect(await pictures.last('c2')).toBeNull();
    expect(await pictures.count()).toBe(2);
  });

  it('Cancel leaves the device as it was', async () => {
    const s = setup();
    s.progress.complete('woods', 'leaf-sort');
    const before = new Map(s.store.data);
    toDevice(s);
    await pick(new File([otherDevice()], 'copy.json'));
    q('.p-copy-cancel')!.click();
    expect(new Map(s.store.data)).toEqual(before);
    expect(q('.p-copy')!.dataset.copy).toBe('idle');
    expect(q('.p-copy-note')!.textContent).toBe('Nothing was changed.');
    expect(q('.p-copy-undo')).toBeNull();
    expect(s.replaced).not.toHaveBeenCalled();
  });

  it('a yes replaces the progress, the game reads the new stars at once, and closing redraws the place', async () => {
    const s = setup();
    s.progress.complete('woods', 'leaf-sort');
    const heard = vi.fn();
    s.progress.onChange(heard);
    toDevice(s);
    await pick(new File([otherDevice()], 'copy.json'));
    q('.p-copy-replace')!.click();
    expect(s.replaced).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalled();
    expect(s.progress.children.map((c) => [c.name, c.done.length])).toEqual([
      ['Mia', 3],
      [undefined, 1],
    ]);
    expect(s.progress.totalStars).toBe(3);
    expect(q('.p-copy-note')!.textContent).toBe(COPY_WORDS.done);
    expect(q('.p-copy-undo')!.textContent).toBe('Undo');
    s.area.close();
    expect(s.onClose).toHaveBeenCalledWith({ reset: true, changed: true });
  });

  it('Undo brings back what was replaced, once, until the grown-ups’ area is closed', async () => {
    const s = setup();
    s.progress.complete('woods', 'leaf-sort');
    const before = new Map(s.store.data);
    toDevice(s);
    await pick(new File([otherDevice()], 'copy.json'));
    q('.p-copy-replace')!.click();
    // Undo is still there after a look at another tab.
    s.area.selectTab('kids');
    s.area.selectTab('device');
    q('.p-copy-undo')!.click();
    expect(new Map(s.store.data)).toEqual(before);
    expect(s.progress.totalStars).toBe(1);
    expect(s.replaced).toHaveBeenCalledTimes(2);
    expect(q('.p-copy-note')!.textContent).toBe(COPY_WORDS.undone);
    expect(q('.p-copy-undo')).toBeNull();
  });

  it('leaving the grown-ups’ area ends the undo', async () => {
    const s = setup();
    toDevice(s);
    await pick(new File([otherDevice()], 'copy.json'));
    q('.p-copy-replace')!.click();
    s.area.close();
    toDevice(s);
    expect(q('.p-copy-undo')).toBeNull();
    expect(q('.p-copy-note')!.hidden).toBe(true);
    expect(s.progress.totalStars).toBe(3);
  });

  it('a file left waiting for a yes is forgotten when the area closes', async () => {
    const s = setup();
    toDevice(s);
    await pick(new File([otherDevice()], 'copy.json'));
    s.area.close();
    toDevice(s);
    expect(q('.p-copy')!.dataset.copy).toBe('idle');
    expect(s.progress.totalStars).toBe(0);
  });

  it('refuses every file that is not a copy this build can read, with plain words, and leaves the save untouched', async () => {
    const good = JSON.parse(otherDevice());
    const files: [string, string][] = [
      ['', REFUSAL_WORDS.empty],
      ['these are not the stars you are looking for', REFUSAL_WORDS['not-json']],
      ['{"hello":"world"}', REFUSAL_WORDS['not-ours']],
      [JSON.stringify({ ...good, app: 'another-game' }), REFUSAL_WORDS['not-ours']],
      [JSON.stringify({ ...good, kind: 'pictures' }), REFUSAL_WORDS['wrong-kind']],
      [JSON.stringify({ ...good, version: 2 }), REFUSAL_WORDS.newer],
      [JSON.stringify({ ...good, progress: { v: 2, children: [] } }), REFUSAL_WORDS['no-progress']],
      [JSON.stringify({ ...good, progress: 'gone' }), REFUSAL_WORDS['no-progress']],
    ];
    const s = setup();
    s.progress.complete('woods', 'leaf-sort');
    const before = new Map(s.store.data);
    toDevice(s);
    for (const [text, words] of files) {
      await pick(new File([text], 'copy.json'));
      expect(q('.p-copy-note')!.textContent, text.slice(0, 40)).toBe(words);
      expect(q('.p-copy-note')!.dataset.bad).toBe('yes');
      expect(q('.p-copy')!.dataset.copy).toBe('idle');
      expect(q('.p-copy-replace')).toBeNull();
      expect(new Map(s.store.data)).toEqual(before);
    }
    expect(s.replaced).not.toHaveBeenCalled();
    expect(s.progress.totalStars).toBe(1);
  });

  it('a huge file is refused by its size without being read', async () => {
    const s = setup();
    toDevice(s);
    const text = vi.fn(async () => otherDevice());
    await pick({ size: COPY_MAX_BYTES + 1, text });
    expect(text).not.toHaveBeenCalled();
    expect(q('.p-copy-note')!.textContent).toBe(REFUSAL_WORDS['too-big']);
    expect(s.store.data.size).toBe(0);
  });

  it('a device whose storage refuses the copy says so and keeps what it had', async () => {
    const s = setup();
    s.progress.complete('woods', 'leaf-sort');
    const before = new Map(s.store.data);
    toDevice(s);
    await pick(new File([otherDevice()], 'copy.json'));
    const setItem = s.store.setItem;
    s.store.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    q('.p-copy-replace')!.click();
    s.store.setItem = setItem;
    expect(q('.p-copy-note')!.textContent).toBe(COPY_WORDS.refused);
    expect(q('.p-copy-undo')).toBeNull();
    expect(s.replaced).not.toHaveBeenCalled();
    expect(new Map(s.store.data).get(PROGRESS_KEY)).toBe(before.get(PROGRESS_KEY));
  });

  it('a copy saved here comes back the same after the device is wiped', async () => {
    const s = setup();
    s.progress.updateChild('c1', { name: 'Mia' });
    s.progress.complete('letters', 'find-letter');
    s.progress.complete('numbers', 'count-tap');
    toDevice(s);
    q('.p-copy-save')!.click();
    await settle();
    const file = s.saved[0];
    expect(checkCopy(file.text).ok).toBe(true);
    s.store.data.clear();
    s.progress.reload();
    expect(s.progress.totalStars).toBe(0);
    await pick(new File([file.text], file.name));
    q('.p-copy-replace')!.click();
    expect(s.progress.totalStars).toBe(2);
    expect(s.progress.child.name).toBe('Mia');
  });
});
