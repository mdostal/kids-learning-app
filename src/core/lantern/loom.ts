export const dyes = [
  ['indigo blue', '●', '#395ba7'], ['saffron yellow', '▲', '#f6bc36'],
  ['berry red', '♥', '#ce395f'], ['pine green', '◆', '#13736c'],
  ['meadow green', '✿', '#70ad41'], ['violet', '★', '#8753ad'],
  ['orange', '☀', '#ed712b'], ['teal', '☾', '#199ead'],
  ['lime', '✦', '#b4cc40'], ['chestnut', '■', '#965241'],
] as const;
export const fibers = ['smooth silk', 'fuzzy wool', 'bumpy knit'] as const;
export const prints = ['stripes', 'checks', 'herringbone', 'chevrons', 'tie dye'] as const;

// Symmetric pairs of indigo, saffron, berry and pine. Same vat deepens its own hue.
const pairs = [[0,4,5,7], [4,1,6,8], [5,6,2,9], [7,8,9,3]];
export const orders = ['001001', '012012', '223223'];
export const validFabric = (v: unknown): v is string => typeof v === 'string' && /^[0-4][0-2]\d{1,6}$/.test(v);

export class Loom {
  stage = 0;
  free = false;
  fiber = 0;
  print = 0;
  bath: number | null = null;
  threads = '';
  get order() { return orders[this.stage - 2]; }
  get next() { return Number(this.order?.[this.threads.length]); }
  get recipe() { return this.threads && '' + this.print + this.fiber + this.threads; }

  clear() {
    this.threads = '';
    this.bath = null;
  }
  toggle() {
    this.free = !this.free;
    this.clear();
    if (!this.free) {
      this.print = Math.max(0, this.stage - 2);
      if (this.stage === 1) this.threads = '4';
    }
  }
  dip(vat: number) {
    if (!this.free && this.stage === 1) return;
    if (!this.free && this.order) {
      if (this.next === vat) this.threads += vat;
      return;
    }
    if (this.bath === null) {
      this.bath = vat;
      return;
    }
    const dye = pairs[this.bath][vat];
    this.bath = null;
    if (this.free) this.threads = (this.threads + dye).slice(-6);
    else if (dye === 4) {
      this.threads = '4';
      this.stage++;
    }
  }
  choose(fiber: number) {
    this.fiber = fiber;
    if (!this.free && this.stage === 1 && fiber === 1) {
      this.stage++;
      this.free = true;
    }
  }
  finish() {
    if (!this.free && this.threads === this.order) {
      this.stage = this.stage === 4 ? 2 : this.stage + 1;
      this.print = this.stage - 2;
      this.clear();
    }
  }
}

/** The same repeat in normalized coordinates on the loom and the wearable. */
export function patternStamp(recipe: string) {
  const [print, fiber, ...thread] = [...recipe].map(Number);
  const colors = thread.map(i => parseInt(dyes[i][2].slice(1), 16));
  return (x: number, y: number) => {
    const col = Math.floor(x * 8);
    const zig = Math.abs(x * 8 % 2 - 1);
    const spiral = Math.atan2(y-.5, x-.5) / (2*Math.PI) + 3*Math.hypot(x-.5, y-.5);
    const row = print === 4 ? spiral * colors.length : y * 12 +
      (print === 1 ? col : print === 2 ? zig + col : print === 3 ? zig : 0);
    const rgb = colors[(Math.floor(row) % colors.length + colors.length) % colors.length];
    const grain = fiber === 1 ? Math.sin(1357*x + Math.cos(753*y)*9)
      : fiber === 2 ? Math.sin(130*x)*Math.cos(110*y) : Math.sin(16*(x+y));
    const shade = 1 + grain * .14 - (row % 1 < .06 && row >= 0 ? .15 : 0);
    return [(rgb >> 16)*shade, ((rgb >> 8)&255)*shade, (rgb&255)*shade];
  };
}
