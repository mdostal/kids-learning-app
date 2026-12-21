import { afterEach, describe, expect, it, vi } from 'vitest';
import { openTrainTable } from '../../src/ui/train';
import type { TrainSave } from '../../src/core/lantern/train';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; no motion (calm). */
function open(save?: TrainSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: TrainSave[] = [];
  const svc = {
    progress: { child: { calm: true }, train: save, setTrain: (s: TrainSave) => saves.push(s) },
    lines: { say: (id: string) => said.push(id), setSlot: () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openTrainTable(svc, resume);
  const dialog = document.querySelector('dialog.train') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const lay = (piece: string, cell: string) => { button(piece).click(); button(cell).click(); };
  return { dialog, button, lay, said, saves, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the train table dialog', () => {
  it('teaches the loop, then the route, then opens free play and keeps it', () => {
    vi.useFakeTimers();
    const { button, lay, said, saves, resume, dismiss } = open();
    expect(said).toEqual(['train.straight']);
    lay('curve', 'grass 3 1');
    expect(said.at(-1)).toBe('train.straight');
    expect(button('grass 3 1').classList.contains('hint')).toBe(true);
    lay('straight', 'grass 3 1');
    lay('curve', 'grass 6 1');
    lay('bridge', 'river 4 3');
    // Tapping the glowing gap alone lays the piece the lesson asks for.
    button('hill 1 2').click();
    expect(said.slice(2)).toEqual(['train.curve', 'train.bridge', 'train.tunnel', 'train.loop']);
    vi.runAllTimers();
    expect(said.at(-1)).toBe('train.cabin');
    expect(saves.at(-1)?.done).toBe(1);
    lay('straight', 'grass 2 2');
    lay('straight', 'grass 3 2');
    expect(said.at(-1)).toBe('train.switch');
    button('switch 5 2').click();
    lay('curve', 'grass 5 1');
    expect(said.slice(-2)).toEqual(['train.shore', 'train.route']);
    vi.runAllTimers();
    expect(said.at(-1)).toBe('train.free');
    expect(button('Guided play').hidden).toBe(false);
    lay('chime', 'grass 2 2');
    expect(saves.at(-1)?.table).toEqual([{ at: 9, kind: 'chime', rot: 0 }]);
    button('Whistle').click();
    vi.runAllTimers();
    expect(said.slice(-2)).toEqual(['train.whistle', 'train.stuck']);
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('closing mid-celebration still counts the lesson', () => {
    vi.useFakeTimers();
    const t = open();
    t.lay('straight', 'grass 3 1');
    t.lay('curve', 'grass 6 1');
    t.lay('bridge', 'river 4 3');
    t.lay('tunnel', 'hill 1 2');
    t.button('Back').click();
    expect(t.saves.at(-1)?.done).toBe(1);
    expect(t.resume).toHaveBeenCalledOnce();
  });

  it('the rubber and clear only work on the free table', () => {
    const t = open({ done: 2, table: [{ at: 0, kind: 'straight', rot: 0 }] });
    expect(t.said).toEqual(['train.free']);
    t.lay('rubber', 'straight 1 1');
    expect(t.saves.at(-1)?.table).toEqual([]);
    t.button('Guided play').click();
    expect(t.button('rubber').hidden).toBe(true);
    expect(t.button('Clear').hidden).toBe(true);
    expect(t.said.at(-1)).toBe('train.straight');
  });
});
