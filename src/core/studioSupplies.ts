import type { Layer, Piece } from './runway';

// Optional inputs from PANT-2821, 2826 and 2827. Never assume a sibling
// studio is installed, and never write back to its design or the wallet.
export function supplies(child: { outfits?: Record<string, unknown> }, skin: string) {
  const worn = child.outfits?.[skin] as { fabric?: unknown; knit?: { hat?: string; stripes?: string[]; trims?: string[] } } | undefined;
  const pair = (child as { cobbler?: Record<string, { shape: string; dye: string; trim: string }> }).cobbler;
  const knit = worn?.knit;
  const hats = new Map<string, Piece>([['beret','beret'], ['bonnet','bonnet'], ['sunhat','sunhat'], ['beanie','beanie'], ['wizard','wizard hat'], ['visor','visor'], ['earmuffs','earmuffs']]);
  const yarn = new Map<string, Layer['dye']>([['red','rose'], ['blue','blue'], ['gold','gold'], ['cream','cream']]);
  const shoes = new Map<string, Piece>([['rain','rain boots'], ['snow','snow boots'], ['slipper','slippers'], ['sneaker','sneakers'], ['cowboy','cowboy boots'], ['sandal','sandals']]);
  const leather = new Map<string, Layer['dye']>([['sun','gold'], ['berry','rose'], ['wave','blue'], ['leaf','mint']]);
  const layers: Layer[] = [];
  const hat = hats.get(knit?.hat ?? '');
  if (hat) layers.push({ piece: hat, dye: yarn.get(knit?.stripes?.at(-1) ?? '') ?? 'cream', print: knit?.stripes?.length ? 'stripes' : 'plain' });
  for (const side of ['left','right']) {
    const shoe = pair?.[side];
    const piece = shoes.get(shoe?.shape ?? '');
    if (piece && shoe) layers.push({ piece, dye: leather.get(shoe.dye) ?? 'gold', print: shoe.trim === 'laces' ? 'stripes' : 'plain' });
  }
  return { layers, fabric: validFabric(worn?.fabric) ? worn.fabric : undefined };
}

export const validFabric = (v: unknown): v is string => typeof v === 'string' && /^[0-4][0-2]\d{1,6}$/.test(v);
