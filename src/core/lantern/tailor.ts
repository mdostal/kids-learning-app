import { z } from 'zod';

export const rack = {
  body: ['round', 'tall'],
  fur: ['velvet', 'fleece', 'felt'],
  ears: ['bear', 'leaf', 'bunny', 'fox'],
  belly: ['button', 'spots', 'stripes'],
  cheeks: ['cross', 'flower', 'dash'],
  heart: ['oak', 'cherry'],
} as const;

const pattern = z.object({
  body: z.enum(rack.body), fur: z.enum(rack.fur), ears: z.enum(rack.ears),
  belly: z.enum(rack.belly), cheeks: z.enum(rack.cheeks), heart: z.enum(rack.heart),
});
export type Pattern = z.infer<typeof pattern>;
export type Part = keyof Pattern;
export const tailorSave = z.object({
  pattern, goals: z.union([z.literal(0), z.literal(1), z.literal(2)]), following: z.boolean(),
});
export type TailorSave = z.infer<typeof tailorSave>;
export const starter: Pattern = { body: 'round', fur: 'velvet', ears: 'bear', belly: 'button', cheeks: 'dash', heart: 'oak' };

export const orders = [
  { ears: 'bunny', cheeks: 'cross' },
  { fur: 'fleece', ears: 'leaf', belly: 'spots' },
] as const;

export function missing(p: Pattern, goal: 0 | 1): Part[] {
  const order: Partial<Pattern> = orders[goal];
  return (Object.keys(order) as Part[]).filter(k => p[k] !== order[k]);
}

/** Free sewing never consumes a lesson. Replaying both lessons keeps the unlock. */
export function stitch(p: Pattern, goal: 0 | 1 | null, completed: TailorSave['goals']): TailorSave | null {
  if (goal !== null && missing(p, goal).length) return null;
  const goals = goal === 1 ? 2 : goal === 0 && !completed ? 1 : completed;
  return { pattern: { ...p }, goals, following: true };
}
