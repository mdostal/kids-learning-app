import { z } from 'zod';

export const pieces = ['pebbles', 'soil', 'moss', 'flower', 'cactus', 'pine', 'shell', 'mushroom', 'puff', 'star'] as const;
export type Piece = (typeof pieces)[number];
const steps = ['pebbles', 'soil', 'moss', 'flower', 'cactus', 'pine', 'shell'] as const;
export const habitats = ['meadow', 'meadow', 'meadow', 'meadow', 'desert', 'forest', 'shore'] as const;
const placement = z.object({ piece: z.enum(pieces), x: z.number().min(-1).max(1), y: z.number().min(-1).max(1) });
export type Placement = z.infer<typeof placement>;
const save = z.object({
  free: z.boolean(),
  step: z
    .number()
    .int()
    .min(0)
    .max(steps.length - 1),
  garden: z.array(placement).max(24),
});
export type Globe = z.infer<typeof save>;
export const globeKey = 'kla.glasshouse.v1';

export function readGlobe(): Globe {
  try {
    return save.parse(JSON.parse(localStorage.getItem(globeKey) ?? 'null'));
  } catch {
    return { free: false, step: 0, garden: [] };
  }
}

export function target(globe: Globe): Piece | undefined {
  return globe.free ? undefined : steps[globe.step];
}

export function display(globe: Globe): Placement[] {
  if (globe.free) return globe.garden;
  return steps.slice(0, globe.step < 4 ? globe.step : 0).map((piece) => ({ piece, x: 0, y: 0 }));
}

/** A meadow and a tour of three habitats are the two goals. Keep the sandbox independent. */
export function place(globe: Globe, item: Placement): Globe {
  if (globe.free) {
    const garden = pieces.indexOf(item.piece) < 3 ? globe.garden.filter((p) => p.piece !== item.piece) : globe.garden;
    return { ...globe, garden: [...garden.slice(-23), item] };
  }
  if (item.piece !== target(globe)) return globe;
  if (globe.step + 1 === steps.length) return { ...globe, step: 0, free: true };
  return { ...globe, step: globe.step + 1 };
}

export interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Positions are relative to the dome radius. Dampen velocity and bounce off the glass. */
export function advance(f: Flake, dt: number, tilt: number): void {
  const drag = Math.exp(-1.8 * dt);
  f.vx = (f.vx + tilt * dt * 3) * drag;
  f.vy = (f.vy + dt * 1.2) * drag;
  f.x += dt * f.vx;
  f.y += dt * f.vy;
  const radius = Math.hypot(f.x, f.y);
  if (radius > 0.94) {
    const nx = f.x / radius,
      ny = f.y / radius;
    const bounce = 1.45 * Math.max(0, nx * f.vx + ny * f.vy);
    f.x = nx * 0.94;
    f.y = ny * 0.94;
    f.vx -= nx * bounce;
    f.vy -= ny * bounce;
  }
}
