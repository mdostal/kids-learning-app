/**
 * Cozy Shop wool colours (PANT-2640). A bought scarf or hat colour is painted
 * onto a copy of the winter picture, never tinted, because the Canvas
 * renderer skips tints (tests/unit/art.test.ts). Only the teal wool changes;
 * the cream pom-pom and the dark knit lines keep their own colour, and the
 * knit's light and shade carry over.
 *
 * Plain TypeScript, no Phaser.
 */

/** The texture key of `base` knitted in `color` ("0xrrggbb"). */
export function woolKey(base: string, color: string): string {
  return `${base}.${color.slice(2).toLowerCase()}`;
}

/** The winter wool's own lightness (its middle tone), which maps onto the new colour as is. */
const WOOL_LIGHT = 0.52;

function hueOf(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

/** Is this pixel the winter wool (teal), not the pom-pom, an outline or a highlight? */
export function isWool(r: number, g: number, b: number): boolean {
  const { h, s, l } = hueOf(r / 255, g / 255, b / 255);
  return h >= 140 && h <= 210 && s >= 0.12 && l >= 0.12 && l <= 0.92;
}

/** Repaint the wool pixels of RGBA `data` in `color`, keeping each pixel's light and shade. */
export function recolorWool(data: Uint8ClampedArray, color: string, sample?: (pixel: number) => number[]): void {
  const c = parseInt(color.slice(2), 16);
  const to = [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! === 0) continue;
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    if (!isWool(r, g, b)) continue;
    const dye = sample?.(i / 4) ?? to;
    const shade = hueOf(r / 255, g / 255, b / 255).l / WOOL_LIGHT;
    data[i] = Math.min(255, Math.round(dye[0] * shade));
    data[i + 1] = Math.min(255, Math.round(dye[1] * shade));
    data[i + 2] = Math.min(255, Math.round(dye[2] * shade));
  }
}
