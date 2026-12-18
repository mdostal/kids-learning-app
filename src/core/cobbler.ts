export const rack = {
  shape: ['rain', 'snow', 'slipper', 'sneaker', 'cowboy', 'sandal'],
  sole: ['grip', 'groove', 'soft', 'flat'],
  trim: ['buckle', 'laces', 'cuff', 'sparkle', 'plain'],
  dye: ['sun', 'wave', 'berry', 'leaf'],
} as const;

export type Tray = keyof typeof rack;
export type Shoe = { [K in Tray]: (typeof rack)[K][number] };
export type Side = 'left' | 'right';
export type Pair = Record<Side, Shoe>;
export type Design = Pair & { step: number };

export function starter(shape: Shoe['shape'] = 'sneaker'): Pair {
  const shoe: Shoe = { shape, trim: 'plain', sole: 'flat', dye: 'sun' };
  return { left: { ...shoe }, right: { ...shoe } };
}

interface Goal {
  cue: string;
  side: Side;
  tray: Tray;
  answer: Shoe[Tray];
  place?: string;
}

// Each terrain starts with a material choice and finishes with its matching tread.
export const goals: Goal[] = [
  { cue: 'left', side: 'left', tray: 'shape', answer: 'rain' },
  { cue: 'right', side: 'right', tray: 'shape', answer: 'rain' },
  { cue: 'sneaker', side: 'left', tray: 'shape', answer: 'sneaker' },
  { cue: 'laces', side: 'left', tray: 'trim', answer: 'laces' },
  { cue: 'buckle', side: 'right', tray: 'trim', answer: 'buckle' },
  { cue: 'hill', side: 'left', tray: 'shape', answer: 'snow', place: '🏔️' },
  { cue: 'grip', side: 'left', tray: 'sole', answer: 'grip', place: '🏔️' },
  { cue: 'garden', side: 'right', tray: 'shape', answer: 'rain', place: '🌱' },
  { cue: 'groove', side: 'right', tray: 'sole', answer: 'groove', place: '🌱' },
  { cue: 'floor', side: 'left', tray: 'shape', answer: 'slipper', place: '🏠' },
  { cue: 'soft', side: 'left', tray: 'sole', answer: 'soft', place: '🏠' },
  { cue: 'shore', side: 'right', tray: 'shape', answer: 'sandal', place: '🏖️' },
  { cue: 'flat', side: 'right', tray: 'sole', answer: 'flat', place: '🏖️' },
];

function validShoe(value: unknown): value is Shoe {
  if (!value || typeof value !== 'object') return false;
  return (Object.keys(rack) as Tray[]).every(key =>
    (rack[key] as readonly string[]).includes((value as Shoe)[key]));
}

export function readDesign(value: unknown): Design | undefined {
  const d = value as Design | undefined;
  if (!d || !validShoe(d.left) || !validShoe(d.right) || !Number.isInteger(d.step) || d.step < 0 || d.step > goals.length) return;
  return { left: { ...d.left }, right: { ...d.right }, step: d.step };
}

export class Cobbler {
  design: Design;
  practice = starter();
  free: boolean;

  constructor(saved?: Design) {
    this.design = readDesign(saved) ?? { ...starter('rain'), step: 0 };
    this.free = this.design.step >= 2;
    for (const goal of goals.slice(0, this.design.step)) this.applyGoal(goal);
  }

  get goal(): Goal | undefined {
    return this.free ? undefined : goals[this.design.step];
  }

  get pair(): Pair {
    return this.free ? this.design : this.practice;
  }

  toggle(): void {
    this.free = !this.free;
    if (!this.free && this.design.step === goals.length) {
      this.design.step = 0;
      this.practice = starter();
    }
  }

  private applyGoal(goal: Goal): void {
    this.practice[goal.side] = { ...this.practice[goal.side], [goal.tray]: goal.answer };
  }

  choose(side: Side, tray: Tray, part: Shoe[Tray]): boolean {
    if (!(rack[tray] as readonly string[]).includes(part)) return false;
    const goal = this.goal;
    if (!goal) {
      this.design[side] = { ...this.design[side], [tray]: part };
      return true;
    }
    if (goal.side !== side || goal.tray !== tray || goal.answer !== part) return false;
    this.applyGoal(goal);
    this.design.step++;
    if (this.design.step === 2 || this.design.step === goals.length) this.free = true;
    return true;
  }
}
