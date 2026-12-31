/** Beside the Hanukkah yard, clear of its sign and doorway touch zones. */
export const BAKERY_SIGN = { x: 610, y: 300 } as const;

export const bakes = ['cupcake', 'muffin', 'gingerbread'] as const;
export const icing = ['rose', 'lime', 'sky'] as const;
export const wrappers = ['star', 'heart', 'circle'] as const;
export const toppings = ['berry', 'sprinkles', 'eyes', 'crown'] as const;
export type Bake = typeof bakes[number];
export type Icing = typeof icing[number];
export type Cake = {
  base: Bake;
  wrapper: typeof wrappers[number];
  layers: number;
  left?: Icing;
  right?: Icing;
  extras: (typeof toppings[number])[];
};

export function freshCake(base: Bake = 'cupcake'): Cake {
  return { base, wrapper: 'star', layers: 1, extras: [] };
}

export function readCake(value: unknown): Cake | undefined {
  if (!value || typeof value !== 'object') return;
  const c = value as Cake;
  if (!bakes.includes(c.base) || !wrappers.includes(c.wrapper) ||
      !Number.isInteger(c.layers) || c.layers < 1 || c.layers > 3 ||
      !Array.isArray(c.extras) || c.extras.length > toppings.length ||
      !c.extras.every(t => toppings.includes(t)) ||
      (c.left !== undefined && !icing.includes(c.left)) ||
      (c.right !== undefined && !icing.includes(c.right))) return;
  return { base: c.base, wrapper: c.wrapper, layers: c.layers, left: c.left, right: c.right, extras: [...c.extras] };
}

const tools = ['whisk', 'roller', 'spatula'] as const;
const measures = ['half', 'whole'] as const;
export type Item = Bake | Icing | Cake['wrapper'] | Cake['extras'][number] |
  typeof tools[number] | typeof measures[number] | 'scoop' | 'egg' | 'layer' | 'serve';
export const orders = [
  ['half', 'muffin', 'rose'],
  ['whole', 'gingerbread', 'lime'],
  ['half', 'cupcake', 'sky'],
] as const;
const light = ['scoop', 'scoop', 'scoop', 'egg', ...tools, 'star'] as const;

/** Two light goals, then alternating three-picture orders. Free play never changes the recipe cursor. */
export class Bakery {
  step: number;
  free: boolean;
  guest = 0;
  cake: Cake;
  served = false;
  constructor(unlocked: boolean, last?: Cake) {
    this.step = unlocked ? light.length : 0;
    this.free = unlocked;
    this.cake = last ?? freshCake();
  }

  get index() { return this.step - light.length; }
  get order() { return orders[this.guest % orders.length]; }
  get goal(): Item {
    if (this.index < 0) return light[this.step];
    return this.index === 3 ? 'serve' : this.order[this.index];
  }
  get cue() {
    if (this.served) return 'thanks';
    if (this.free) return 'free';
    if (this.step < 4) return ['start', 'one', 'two', 'three'][this.step];
    return this.goal;
  }
  get rack(): readonly Item[] {
    if (this.free) return [...bakes, 'layer', ...icing, ...toppings, 'serve'];
    if (this.step < 4) return ['egg', 'scoop'];
    if (this.step < 7) return tools;
    if (this.index < 0) return wrappers;
    return [measures, bakes, icing, ['serve'] as const][this.index];
  }
  toggle() {
    this.free = !this.free;
    this.served = false;
    if (!this.free && this.index >= 0) this.step = light.length;
  }
  apply(item: Item): boolean {
    if (!this.rack.includes(item) || (!this.free && item !== this.goal)) return false;
    this.served = false;
    const c = this.cake;
    if (item === 'serve') {
      this.served = true;
      this.guest++;
      if (!this.free) this.step = light.length;
      return true;
    }
    switch (item) {
      case 'cupcake': case 'muffin': case 'gingerbread': this.cake = freshCake(item); break;
      case 'star': case 'circle': case 'heart': this.cake = { ...freshCake(), wrapper: item }; break;
      case 'layer': c.layers = c.layers % 3 + 1; break;
      case 'rose': case 'lime': case 'sky':
        if (this.free || !c.left) c.left = item;
        if (this.free || this.index === 2) c.right = item;
        break;
      case 'sprinkles': case 'berry': case 'eyes': case 'crown':
        c.extras = c.extras.includes(item) ? c.extras.filter(t => t !== item) : [...c.extras, item];
        break;
    }
    if (!this.free) {
      this.step++;
      if (this.index === 0) this.free = true;
      // The order starts with a single swirl to copy on the other side.
      if (this.index === 2) this.cake.left = this.order[2];
    }
    return true;
  }
}
