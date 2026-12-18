import { validFabric } from './studioSupplies';
import { CAST_SKINS, type CastSkin } from '../lantern/rig';

export const rack = {
  bottom: ['pants', 'pleated skirt', 'jeans', 'shorts', 'leggings', 'tutu', 'culottes', 'wrap skirt'],
  top: ['shirt', 'blouse', 'silk tunic', 'polo', 'tank top', 'sweater', 'hoodie', 'jersey'],
  full: ['dress', 'kimono', 'caftan', 'overalls', 'sundress', 'gown', 'jumpsuit', 'pinafore'],
  coat: ['cardigan', 'denim vest', 'raincoat', 'cape', 'blazer', 'poncho', 'parka', 'bolero'],
  shoes: ['cowboy boots', 'rain boots', 'slippers', 'sneakers', 'sandals', 'snow boots', 'ballet shoes', 'loafers'],
  trim: ['bandana', 'sash', 'belt', 'bow tie', 'scarf', 'necklace'],
  hair: ['curls', 'bangs', 'pigtails'],
  hat: ['beret', 'sunhat', 'bonnet', 'beanie', 'bow', 'cowboy hat', 'wizard hat', 'visor', 'earmuffs'],
  nails: ['paw polish', 'paw hearts'],
} as const;
export const slots = Object.keys(rack) as (keyof typeof rack)[];
export type Piece = typeof rack[keyof typeof rack][number];
export const pieces = slots.flatMap<Piece>(s => rack[s]);
export const dyes = ['rose', 'gold', 'mint', 'blue', 'purple', 'cream'] as const;
export const prints = ['plain', 'dots', 'stripes', 'checks', 'hearts'] as const;
export type Cloth = { fabric?: string; dye: typeof dyes[number]; print: typeof prints[number] };
export type Layer = Cloth & { piece: Piece };
export type Look = Layer[];
export interface Wardrobe {
  free?: boolean;
  step: number;
  model: CastSkin;
  looks: Partial<Record<CastSkin, Look>>;
}

export const goals: { cue: string; want: Piece | 'color'; choices: Piece[]; scene: string }[] = [];
function order(scene: string, cue: string, ...choices: Piece[]) {
  for (const want of choices) goals.push({ scene, want, choices, cue: cue + ' ' + want });
}
order('🧺', 'find', 'shirt', 'pants', 'dress');
goals.push({ scene: '🎨', want: 'color', choices: [], cue: 'color' });
order('🫖', 'tea', 'blouse', 'pleated skirt', 'cardigan');
order('🐴', 'ranch', 'cowboy boots', 'denim vest', 'bandana');
order('🏮', 'parade', 'silk tunic', 'sash');

export function slot(piece: Piece) {
  return slots.find(s => (rack[s] as readonly Piece[]).includes(piece))!;
}

/** Most recently placed piece stays last for the dye brush. Draw in slot order. */
export function wear(look: Look, layer: Layer): Look {
  const next = slot(layer.piece);
  const separates = ['top', 'bottom'];
  return [...look.filter(l => {
    const from = slot(l.piece);
    return from !== next && !(next === 'full' && separates.includes(from)) &&
      !(from === 'full' && separates.includes(next));
  }), layer];
}

export function readWardrobe(raw: unknown): Wardrobe | undefined {
  const w = raw as Wardrobe | undefined;
  if (!w || !CAST_SKINS.includes(w.model) || !Number.isInteger(w.step) || w.step < 0 || w.step > goals.length) return;
  const looks: Wardrobe['looks'] = {};
  for (const skin of CAST_SKINS) {
    const layers = w.looks?.[skin];
    if (!Array.isArray(layers) || layers.length > slots.length) continue;
    let look: Look = [];
    for (const l of layers) {
      if (pieces.includes(l?.piece) && dyes.includes(l.dye) && prints.includes(l.print))
        look = wear(look, { piece: l.piece, dye: l.dye, print: l.print, ...(validFabric(l.fabric) ? { fabric: l.fabric } : {}) });
    }
    looks[skin] = look;
  }
  return { free: w.free === true, step: w.step, model: w.model, looks };
}

export class Runway {
  book: Wardrobe;
  get free() { return this.book.free === true; }
  set free(value: boolean) { this.book.free = value; }
  cloth: Cloth = { dye: 'rose', print: 'plain' };

  constructor(saved?: Wardrobe) {
    this.book = readWardrobe(saved) ?? { model: 'puff', step: 0, looks: {} };
    this.free = this.book.free === true || this.book.step === goals.length;
    if (this.look.length) this.cloth = { dye: this.look.at(-1)!.dye, print: this.look.at(-1)!.print };
  }
  get goal() { return this.free ? undefined : goals[this.book.step]; }
  get look() { return this.book.looks[this.book.model] ?? []; }
  set look(value: Look) { this.book.looks[this.book.model] = value; }

  guide() {
    this.free = false;
    if (this.book.step === goals.length) this.book.step = 0;
    this.book.model = 'puff';
    // Rebuild any prerequisites after a detour to the sandbox.
    const current = this.goal!;
    for (const g of goals.slice(0, this.book.step)) {
      if (g.want !== 'color' && (g.scene === current.scene || (current.want === 'color' && g.want === 'dress')))
        this.look = wear(this.look, { ...this.cloth, piece: g.want });
    }
  }

  choose(value: Piece | Partial<Cloth>) {
    const goal = this.goal;
    if (goal && goal.want !== (typeof value === 'string' ? value : 'color')) return false;
    if (typeof value === 'string') {
      if (goal && goal.choices[0] === value) this.look = [];
      this.look = wear(this.look, { ...this.cloth, piece: value });
    } else {
      value = { fabric: undefined, ...value };
      this.cloth = { ...this.cloth, ...value };
      const last = this.look.at(-1);
      if (last) Object.assign(last, value);
    }
    if (goal) {
      this.book.step++;
      if (this.book.step === 2 || this.book.step === goals.length) this.free = true;
    }
    return true;
  }
}
