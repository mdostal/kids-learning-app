/**
 * The train table's rack (train table redo, story tt-05; design discussion 2 and 3.2): two columns of
 * items on the side of the child's hand. Free play has eight: Track, the five special pieces, and
 * the two tools, Turn and Rubber. A lesson has its own pieces and no tools.
 *
 * An item is picked by a tap, by any finger; the picked item has a ring and nothing grows. What is
 * in her hand changes only when she picks. A piece can also be dragged from the rack and let go
 * inside a square; let go anywhere else, nothing happens, and a drag does not change what is in her
 * hand. Tools are not dragged.
 *
 * The rack decides nothing. It tells the screen what was picked and what was dropped where.
 */
import { canvasFor, DIP, flash, HOP } from '../studioBar';
import { rackItem } from '../studioRack';
import { drawRackItem, type LookLayout, type RackItem } from './look';
import { RACK_NAMES } from './names';

export interface RackOptions {
  calm: boolean;
  /** The table's squares, in order: where a dragged piece may be let go. The screen keeps this list up to date. */
  squares: HTMLElement[];
  /** An item was tapped. */
  onPick(id: RackItem): void;
  /** A piece was dragged from the rack and let go inside square `at`. */
  onDrop(id: RackItem, at: number): void;
}

export interface TrainRack {
  el: HTMLElement;
  /** The rack's items now, in reading order. */
  show(items: readonly RackItem[]): void;
  /** Put the rack and its items where the layout has them; `dx`, `dy` is the corner the layout is measured from. */
  place(L: LookLayout, dx: number, dy: number): void;
  /** Which item is in her hand (it has the ring) and which the lesson asks for (it glows). */
  mark(held: RackItem | undefined, asked: RackItem | undefined): void;
  button(id: RackItem): HTMLButtonElement | undefined;
  /** The item hops to be seen (a ring, in Calm Mode). */
  hop(id: RackItem): void;
  /** The item answers a tap that changed nothing: it was already in her hand. */
  pulse(id: RackItem): void;
}

const TOOLS: readonly RackItem[] = ['turn', 'rubber'];

/**
 * The picture a rack item shows, in a word. Track in free play and Straight in a lesson are the
 * same picture (a straight piece of track), so they have the same word.
 */
export const rackPicture = (id: RackItem): string => (id === 'straight' ? 'track' : id);

export function trainRack(parent: HTMLElement, opts: RackOptions): TrainRack {
  const el = document.createElement('div');
  el.className = 'train-rack';
  parent.append(el);
  let parts: { id: RackItem; button: HTMLButtonElement; canvas: HTMLCanvasElement; size: number }[] = [];
  let state: { held?: RackItem; asked?: RackItem } = {};
  const paint = (p: (typeof parts)[number]) => {
    if (!p.size) return;
    const g = canvasFor(p.canvas, p.size + 16, p.size + 16);
    if (!g) return;
    // The glow of an asked item reaches a little past its tile, so its canvas is a little larger than the button.
    g.translate(8, 8);
    drawRackItem(g, p.id, { x: 0, y: 0, w: p.size, h: p.size }, p.id === state.held, p.id === state.asked);
  };
  const find = (id: RackItem) => parts.find((p) => p.id === id);
  return {
    el,
    show(items) {
      if (items.length === parts.length && items.every((id, i) => parts[i].id === id)) return;
      for (const p of parts) p.button.remove();
      parts = items.map((id) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.ariaLabel = RACK_NAMES[id];
        button.dataset.item = id;
        button.dataset.pic = rackPicture(id);
        const canvas = document.createElement('canvas');
        canvas.ariaHidden = 'true';
        button.append(canvas);
        el.append(button);
        const tool = TOOLS.includes(id);
        rackItem(button, opts.squares, () => opts.onPick(id), (at) => opts.onDrop(id, at), { inside: true, drag: !tool, anyFinger: true });
        return { id, button, canvas, size: 0 };
      });
    },
    place(L, dx, dy) {
      Object.assign(el.style, { left: L.rack.x - dx + 'px', top: L.rack.y - dy + 'px', width: L.rack.w + 'px', height: L.rack.h + 'px' });
      for (const p of parts) {
        const at = L.items.find((item) => item.id === p.id);
        if (!at) continue;
        const { x, y, w, h } = at.box;
        Object.assign(p.button.style, { left: x - L.rack.x + 'px', top: y - L.rack.y + 'px', width: w + 'px', height: h + 'px' });
        p.size = w;
        paint(p);
      }
    },
    mark(held, asked) {
      const changed = held !== state.held || asked !== state.asked;
      state = { held, asked };
      for (const p of parts) {
        p.button.ariaPressed = String(p.id === held);
        p.button.classList.toggle('asked', p.id === asked);
        if (changed) paint(p);
      }
    },
    button: (id) => find(id)?.button,
    hop(id) {
      const p = find(id);
      if (p) flash(p.button, 'hop', opts.calm, HOP, 420);
    },
    pulse(id) {
      const p = find(id);
      if (p) flash(p.button, 'pressed', opts.calm, DIP);
    },
  };
}
