/**
 * The card tray (train table redo, story tt-05; design discussion 3.5): what the Cards button opens.
 * It holds three picture cards: My railway, Lesson 1 and Lesson 2. A card is a real button; its
 * picture is the table it leads to, drawn small by the same code that draws the table. Lesson 2's
 * card is locked, with a padlock on it, until Lesson 1 is done, as today.
 *
 * The tray lies over the table and the rack and leaves the bar free, so Back and Cards still work.
 * It decides nothing: it tells the screen which card was tapped.
 */
import { canvasFor, DIP, flash, SHAKE, tappable } from '../studioBar';
import { drawMat, drawOnMat, lookLayout, type LookLayout, type LookTable } from './look';

export const CARDS = ['railway', 'lesson-1', 'lesson-2'] as const;
export type CardId = (typeof CARDS)[number];
export const CARD_NAMES: Record<CardId, string> = { railway: 'My railway', 'lesson-1': 'Lesson 1', 'lesson-2': 'Lesson 2' };

export interface CardTray {
  el: HTMLElement;
  readonly open: boolean;
  card(id: CardId): HTMLButtonElement;
  /** Open the tray: the card she is on has a ring, a locked card has a padlock, and each card shows its table. */
  show(now: { current: CardId; locked: readonly CardId[]; tables: Record<CardId, LookTable> }): void;
  hide(): void;
  /** The size of a card: 220 by 160 on a large tablet, smaller where the room is smaller. */
  place(w: number, h: number): void;
  /** A locked card says no. */
  refuse(id: CardId): void;
}

export function cardTray(parent: HTMLElement, opts: { calm: boolean; words: boolean; onPick(id: CardId): void }): CardTray {
  const el = document.createElement('div');
  el.className = 'train-cards';
  el.hidden = true;
  el.setAttribute('role', 'group');
  el.ariaLabel = 'Cards';
  parent.append(el);
  let size = { w: 220, h: 160 };
  let shown: Parameters<CardTray['show']>[0] | undefined;
  const parts = new Map<CardId, { button: HTMLButtonElement; canvas: HTMLCanvasElement }>();
  for (const id of CARDS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card';
    button.ariaLabel = CARD_NAMES[id];
    button.dataset.card = id;
    button.dataset.pic = 'card ' + id;
    const canvas = document.createElement('canvas');
    canvas.ariaHidden = 'true';
    const word = document.createElement('span');
    word.className = 'word';
    word.ariaHidden = 'true';
    word.textContent = CARD_NAMES[id];
    word.hidden = !opts.words;
    button.append(canvas, word);
    el.append(button);
    parts.set(id, { button, canvas });
    tappable(button, () => {
      flash(button, 'pressed', opts.calm, DIP);
      opts.onPick(id);
    });
  }

  /** A card's picture: its table, small, and a padlock over it when it is locked. */
  function paint(id: CardId): void {
    const { button, canvas } = parts.get(id)!;
    const table = shown?.tables[id];
    const [w, h] = [size.w - 16, size.h - (opts.words ? 40 : 16)];
    Object.assign(button.style, { width: size.w + 'px', height: size.h + 'px' });
    const g = canvasFor(canvas, w, h);
    if (!g || !table) return;
    const square = Math.floor(Math.min((w - 8) / table.cols, (h - 8) / table.rows));
    const grid = { x: Math.round((w - square * table.cols) / 2), y: Math.round((h - square * table.rows) / 2), w: square * table.cols, h: square * table.rows };
    const L: LookLayout = { ...lookLayout(1180, 820, { hand: 'right', cols: table.cols, rows: table.rows }), grid, square };
    drawMat(g, L, table);
    drawOnMat(g, L, table);
    if (!shown?.locked.includes(id)) return;
    g.fillStyle = 'rgba(255,246,227,.6)';
    g.fillRect(0, 0, w, h);
    padlock(g, w / 2, h / 2, Math.min(w, h) * 0.3);
  }

  return {
    el,
    get open() {
      return !el.hidden;
    },
    card: (id) => parts.get(id)!.button,
    show(now) {
      shown = now;
      el.hidden = false;
      for (const id of CARDS) {
        const { button } = parts.get(id)!;
        if (now.current === id) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
        if (now.locked.includes(id)) button.ariaDisabled = 'true';
        else button.removeAttribute('aria-disabled');
        paint(id);
      }
    },
    hide() {
      el.hidden = true;
    },
    place(w, h) {
      size = { w, h };
      if (!el.hidden) for (const id of CARDS) paint(id);
    },
    refuse: (id) => flash(parts.get(id)!.button, 'no', opts.calm, SHAKE, 420),
  };
}

/** A padlock, about (x, y), `r` across its body. */
function padlock(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.save();
  g.lineWidth = r * 0.22;
  g.strokeStyle = '#6f4628';
  g.beginPath();
  g.arc(x, y - r * 0.25, r * 0.42, Math.PI, 0);
  g.lineTo(x + r * 0.42, y);
  g.moveTo(x - r * 0.42, y - r * 0.25);
  g.lineTo(x - r * 0.42, y);
  g.stroke();
  g.fillStyle = '#f4c04e';
  g.beginPath();
  g.roundRect(x - r * 0.7, y - r * 0.05, r * 1.4, r * 1.1, r * 0.2);
  g.fill();
  g.lineWidth = r * 0.1;
  g.stroke();
  g.fillStyle = '#6f4628';
  g.beginPath();
  g.arc(x, y + r * 0.42, r * 0.16, 0, Math.PI * 2);
  g.fill();
  g.fillRect(x - r * 0.06, y + r * 0.45, r * 0.12, r * 0.3);
  g.restore();
}
