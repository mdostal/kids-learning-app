/**
 * The background packs (.pHive/epics/open-world/docs/packs-design.md): files of the game that are not in the
 * first download and arrive by themselves once the game is saved (src/core/packs.ts, public/sw-update.js).
 *
 *   node scripts/packs.mjs     writes src/core/packList.ts; `npm run build` runs it before `vite build`
 *
 * The list is part of the code, so a game only ever asks for the files it was built with. A file is asked for
 * by its content (the start of its sha256), so a repainted picture is a new address.
 *
 * One pack so far, `sharp`: the large map tiles (worlds/tiles2x) of the open block. A large tile of land that
 * is not open is in no pack, and scripts/budget.mjs then fails the build: it joins the repo when its land opens.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where the packs' files are on the site (LANTERN_ASSET_ROOT). */
export const PACK_ROOT = 'assets/lantern/';
/** The folder each pack is made from, under PACK_ROOT. Every file in it is in the pack (scripts/budget.mjs checks). */
export const PACK_FOLDERS = { sharp: 'worlds/tiles2x' };

/** From the repo's folder, where npm runs the scripts. */
const LIST = 'src/core/packList.ts';

/** The tiles of OPEN_BLOCK, read from the text of src/core/lantern/tileBlocks.ts (plain Node reads no TypeScript). */
function openTiles() {
  const text = readFileSync('src/core/lantern/tileBlocks.ts', 'utf8');
  const m = /OPEN_BLOCK = \{ cols: \[(-?\d+), (-?\d+)\], rows: \[(-?\d+), (-?\d+)\] \}/.exec(text);
  if (!m) throw new Error('packs: OPEN_BLOCK not found in src/core/lantern/tileBlocks.ts');
  const [c0, c1, r0, r1] = m.slice(1).map(Number);
  const tiles = [];
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) tiles.push(`c${col}r${row}`);
  return tiles;
}

function makeList() {
  const files = openTiles().map((tile) => {
    const path = `${PACK_FOLDERS.sharp}/${tile}.webp`;
    const body = readFileSync(join('public', PACK_ROOT, path));
    return { path, size: body.length, hash: createHash('sha256').update(body).digest('hex').slice(0, 16) };
  });
  return [{ id: 'sharp', files }];
}

const listText = (packs) => `// Written by scripts/packs.mjs before each build: do not edit.
import type { Pack } from './packs';

export const PACKS: readonly Pack[] = [
${packs.map((p) => `  { "id": ${JSON.stringify(p.id)}, "files": [\n${p.files.map((f) => `    ${JSON.stringify(f)}`).join(',\n')}\n  ] }`).join(',\n')}
];
`;

/** The packs as the code has them. */
export function readPackList() {
  const text = readFileSync(LIST, 'utf8');
  return JSON.parse(text.slice(text.indexOf('= [') + 2, text.lastIndexOf(';')));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const packs = makeList();
  const text = listText(packs);
  if (!existsSync(LIST) || readFileSync(LIST, 'utf8') !== text) writeFileSync(LIST, text);
  for (const p of packs) console.log(`packs: ${p.id}, ${p.files.length} files`);
}
