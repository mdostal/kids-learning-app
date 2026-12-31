export const HATS = ['beanie', 'beret', 'sunhat', 'wizard', 'bonnet', 'visor', 'earmuffs'] as const;
export const TRIMS = ['pompom', 'feather', 'bow', 'badge', 'patch', 'ribbon'] as const;
export const YARNS = ['red', 'cream', 'blue', 'gold'] as const;
export type Hat = typeof HATS[number];
export type Trim = typeof TRIMS[number];
export type Yarn = typeof YARNS[number];
export type Piece = Hat | Trim | Yarn;
export interface Knit {
  hat?: Hat;
  trims: Trim[];
  stripes: Yarn[];
}

export const emptyKnit = (): Knit => ({ trims: [], stripes: [] });
export const isHat = (p: unknown): p is Hat => HATS.some(h => p === h);
export const isTrim = (p: unknown): p is Trim => TRIMS.some(t => p === t);
export const isYarn = (p: unknown): p is Yarn => YARNS.some(y => p === y);
export const LIMIT = 6;

export function readKnit(raw: unknown): Knit | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { hat, trims, stripes } = raw as Partial<Knit>;
  if (hat !== undefined && !isHat(hat)) return;
  if (!Array.isArray(trims) || trims.length > LIMIT || !trims.every(isTrim)) return;
  if (!Array.isArray(stripes) || stripes.length > LIMIT || !stripes.every(isYarn)) return;
  if (!hat && (trims.length || !stripes.length)) return;
  return { ...(hat && { hat }), trims: [...trims], stripes: [...stripes] };
}

export function stitch(k: Knit, piece: Piece): Knit {
  if (isHat(piece)) return { ...k, hat: piece };
  if (isTrim(piece)) return { ...k, hat: k.hat ?? 'beanie', trims: [...k.trims, piece].slice(-LIMIT) };
  return { ...k, stripes: [...k.stripes, piece].slice(-LIMIT) };
}

// Half the distance between the outside ear pads, in the 256 px front pose.
export function earSpan(skin: string): number {
  return ['nubbin', 'panda', 'bramble', 'ember'].includes(skin) ? 82 : 66;
}

export const FORMULA: Yarn[] = ['red', 'red', 'cream', 'red', 'red', 'cream'];
const lessons = ['sun', 'snow', 'beret', 'bonnet', 'visor', 'brim', 'pompom', 'stripes', 'ears'] as const;
const answers: Record<typeof lessons[number], Piece> = {
  sun: 'sunhat', snow: 'beanie', beret: 'beret', bonnet: 'bonnet', visor: 'visor',
  brim: 'sunhat', pompom: 'pompom', stripes: 'red', ears: 'earmuffs',
};

export class KnittingLesson {
  free = false;
  private index = 0;
  row = 0;
  get goal() { return lessons[this.index]; }
  get answer() { return this.goal === 'stripes' ? FORMULA[this.row] : answers[this.goal]; }

  toggle(): void {
    this.free = !this.free;
    this.row = 0;
  }

  /** A different choice leaves both the sample and the child's successful rows intact. */
  pick(k: Knit, piece: Piece): Knit {
    if (this.free) return stitch(k, piece);
    if (piece !== this.answer) return k;
    const next = stitch(this.goal === 'stripes' && !this.row ? { ...k, stripes: [] } : k, piece);
    if (this.goal === 'stripes' && ++this.row < FORMULA.length) return next;
    this.row = 0;
    this.index = (this.index + 1) % lessons.length;
    if (this.index === 2 || this.index === 0) this.free = true;
    return next;
  }
}
