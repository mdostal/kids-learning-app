import { afterEach, describe, expect, it, vi } from 'vitest';
import { openMailroom } from '../../src/ui/mailroom';
import type { MailroomSave } from '../../src/core/lantern/mailroom';
import type { Services } from '../../src/services';

/** The dialog in a bare DOM: speech, sound and saving are recorded; no motion (calm). */
function open(save?: MailroomSave) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: MailroomSave[] = [];
  const svc = {
    progress: { child: { calm: true }, mailroom: save, setMailroom: (s: MailroomSave) => saves.push(s) },
    lines: { say: (id: string) => said.push(id), setSlot: () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openMailroom(svc, resume);
  const dialog = document.querySelector('dialog.mailroom') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const tap = (...names: string[]) => { for (const n of names) button(n).click(); };
  const shown = (name: string) => !button(name).hidden;
  return { dialog, button, tap, shown, said, saves, resume, dismiss };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

const stamps = ['pond', 'bridge', 'garden', 'tree', 'cabin', 'pier'].map(p => p + ' stamp');

describe('the post office mailroom dialog', () => {
  it('teaches the mail words with stamps, a bag, a shelf and a seal, and only glows the answer after a miss', () => {
    vi.useFakeTimers();
    const { button, tap, shown, said, saves, dialog } = open();
    expect(said).toEqual(['mailroom.stamp-pond']);
    expect(dialog.querySelector('.subject')?.ariaLabel).toBe('A picture of the pond');
    expect(stamps.filter(shown)).toHaveLength(3);
    expect(shown('red bag')).toBe(false);
    expect(shown('sky wash')).toBe(false);
    expect(button('pond stamp').classList.contains('hint')).toBe(false);
    tap(stamps.filter(shown).find(s => s !== 'pond stamp')!);
    expect(said.at(-1)).toBe('mailroom.stamp-pond');
    expect(button('pond stamp').classList.contains('hint')).toBe(true);
    tap('pond stamp');
    expect(dialog.querySelector('.postcard .stamp')?.textContent).toBe('🦆');
    expect(said.at(-1)).toBe('mailroom.stamp-bridge');
    tap('bridge stamp', 'garden stamp');
    expect(said.at(-1)).toBe('mailroom.bag-blue');
    expect(stamps.filter(shown)).toHaveLength(0);
    tap('red bag');
    expect(said.at(-1)).toBe('mailroom.bag-blue');
    tap('blue bag');
    expect(said.at(-1)).toBe('mailroom.shelf-big');
    tap('big shelf');
    expect(said.at(-1)).toBe('mailroom.seal');
    expect(button('Seal').classList.contains('hint')).toBe(true);
    tap('Seal');
    expect(said.at(-1)).toBe('mailroom.press');
    tap('Seal', 'Seal');
    expect(said.at(-1)).toBe('mailroom.send');
    expect(button('Mail slot').classList.contains('hint')).toBe(true);
    tap('Mail slot');
    expect(said.at(-1)).toBe('mailroom.light');
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(1);
    expect(said.at(-1)).toBe('mailroom.to-pipkin');
  });

  it('Guided Deeper addresses cards by first letter into cubbies and pays exact star postage', () => {
    vi.useFakeTimers();
    const { button, tap, shown, said, saves, dialog } = open({ done: 1, mail: [] });
    expect(said).toEqual(['mailroom.to-pipkin']);
    expect(dialog.querySelector('.subject')?.textContent).toBe('P');
    tap('Luma');
    expect(said.at(-1)).toBe('mailroom.to-pipkin');
    expect(button('Pipkin').classList.contains('hint')).toBe(true);
    tap('Pipkin');
    expect(said.at(-1)).toBe('mailroom.sent');
    expect(button('Pipkin, 1 card')).toBeTruthy();
    expect(saves.at(-1)?.mail).toHaveLength(1);
    vi.advanceTimersByTime(2500);
    expect(said.at(-1)).toBe('mailroom.to-luma');
    tap('Luma');
    vi.runOnlyPendingTimers();
    expect(said.at(-1)).toBe('mailroom.postage-3');
    expect(shown('2 stars')).toBe(true);
    tap('2 stars', '2 stars');
    expect(said.at(-1)).toBe('mailroom.over');
    expect(button('1 star').classList.contains('hint')).toBe(true);
    tap('1 star');
    expect(said.at(-1)).toBe('mailroom.to-fern');
    tap('Fern');
    vi.runOnlyPendingTimers();
    tap('2 stars', '2 stars', '1 star', 'Mail slot');
    expect(said.at(-1)).toBe('mailroom.deeper');
    vi.runOnlyPendingTimers();
    expect(saves.at(-1)?.done).toBe(2);
    expect(said.at(-1)).toBe('mailroom.free');
    expect(button('Guided play')).toBeTruthy();
  });

  it('free play paints, stickers, stamps and seals a postcard, then delivers it with a giggle', () => {
    const { button, tap, said, saves, dialog } = open({ done: 2, mail: [] });
    expect(said).toEqual(['mailroom.free']);
    expect(button('Mail slot').hidden).toBe(true);
    tap('Wick');
    expect(said.at(-1)).toBe('mailroom.empty');
    tap('rose wash', 'heart', 'star', 'star', 'moon', 'bird', 'gift');
    expect(button('rose wash').ariaPressed).toBe('true');
    tap('flower');
    expect(said.at(-1)).toBe('mailroom.full');
    tap('Peel moon');
    expect(dialog.querySelectorAll('.postcard .sticker')).toHaveLength(5);
    tap('cabin stamp', 'blue seal');
    expect(said.at(-1)).toBe('mailroom.squish');
    expect(button('blue seal').ariaPressed).toBe('true');
    tap('Wick');
    expect(said.at(-1)).toBe('mailroom.delivered');
    expect(button('Wick, 1 card')).toBeTruthy();
    expect(saves.at(-1)?.mail[0]).toMatchObject({ to: 'wick', card: { wash: 'rose', stamp: 'cabin', seal: 'blue' } });
    expect(dialog.querySelectorAll('.postcard .sticker')).toHaveLength(0);
    tap('gift', 'Fresh card');
    expect(said.at(-1)).toBe('mailroom.fresh');
  });

  it('switches to free play and back, and leaving resumes the world', () => {
    const { tap, said, resume, dialog } = open();
    tap('Free play');
    expect(said.at(-1)).toBe('mailroom.free');
    tap('Guided play');
    expect(said.at(-1)).toBe('mailroom.stamp-pond');
    tap('Repeat');
    expect(said.at(-1)).toBe('mailroom.stamp-pond');
    tap('Help');
    expect(said.at(-1)).toBe('mailroom.help');
    tap('Back');
    expect(resume).toHaveBeenCalledOnce();
    expect(dialog.isConnected).toBe(false);
  });

  it('leaving mid-celebration still counts the lesson', () => {
    vi.useFakeTimers();
    const { tap, saves, dismiss } = open();
    tap('pond stamp', 'bridge stamp', 'garden stamp', 'blue bag', 'big shelf', 'Seal', 'Seal', 'Seal', 'Mail slot');
    dismiss();
    expect(saves.at(-1)?.done).toBe(1);
  });
});
