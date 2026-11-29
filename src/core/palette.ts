import paletteJson from '../../docs/art/palette.json';

/** The one default look's colors (docs/art/palette.json), as numbers for Phaser. */
type PaletteName = Exclude<keyof typeof paletteJson, '$comment'>;

export function hexToInt(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Not a #rrggbb color: ${hex}`);
  return parseInt(hex.slice(1), 16);
}

export const PaletteHex: Readonly<Record<PaletteName, string>> = Object.fromEntries(
  Object.entries(paletteJson).filter(([k]) => !k.startsWith('$')),
) as Record<PaletteName, string>;

export const Palette: Readonly<Record<PaletteName, number>> = Object.fromEntries(
  Object.entries(PaletteHex).map(([k, v]) => [k, hexToInt(v)]),
) as Record<PaletteName, number>;
