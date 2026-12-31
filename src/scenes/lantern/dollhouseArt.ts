import Phaser from 'phaser';
import { PIECES, ROOMS, SLOTS, type House, type Paper, type PieceId } from '../../core/lantern/dollhouse';
import type { Hotspot } from '../../core/lantern/places';

/** Wallpaper colors for the little house on the wall (the dialog also draws each pattern). */
const PAPER_FILL: Record<Paper, number> = { plain: 0xfff4dc, stripes: 0xd9ecff, dots: 0xffe7ef, checks: 0xf2fbe9 };
const PAPER_MARK: Record<Paper, number> = { plain: 0xfff4dc, stripes: 0x9cc6ef, dots: 0xf59fb5, checks: 0xb7e3a5 };
/** Small marks for the drawn pieces that have no emoji. */
const DRAWN: Partial<Record<PieceId, string>> = { pillow: '☁️', table: '🟫', curtains: '🪟', rug: '' };

/**
 * The dollhouse on the Dress-up House wall (PANT-2823): a roof over three stacked rooms that
 * show the child's own decorating, so their work is on show in the village.
 */
export function drawDollhouse(scene: Phaser.Scene, at: Hotspot, house: House | undefined): Phaser.GameObjects.Container {
  scene.children.getByName('dollhouse')?.destroy();
  const c = scene.add.container(at.x, at.y).setDepth(0.5).setName('dollhouse');
  const w = at.width, h = at.height;
  const roof = Math.round(h * 0.22);
  const g = scene.add.graphics();
  g.fillStyle(0x8a4f36).fillTriangle(-w / 2 - 6, -h / 2 + roof, 0, -h / 2, w / 2 + 6, -h / 2 + roof);
  g.fillStyle(0xb0684a).fillRect(-w / 2, -h / 2 + roof, w, h - roof);
  c.add(g);
  const floorH = (h - roof - 8) / ROOMS.length;
  ROOMS.forEach((id, i) => {
    const room = house?.[id];
    const paper = room?.paper ?? (['dots', 'stripes', 'checks'] as const)[i];
    const top = -h / 2 + roof + 4 + i * floorH;
    const left = -w / 2 + 4;
    const rw = w - 8, rh = floorH - 4;
    g.fillStyle(PAPER_FILL[paper]).fillRect(left, top, rw, rh);
    g.fillStyle(PAPER_MARK[paper]);
    if (paper === 'stripes') for (let x = left + 4; x < left + rw; x += 10) g.fillRect(x, top, 4, rh);
    if (paper === 'dots') for (let x = left + 6; x < left + rw; x += 12) for (let y = top + 6; y < top + rh; y += 12) g.fillCircle(x, y, 2);
    if (paper === 'checks') for (let x = left; x < left + rw; x += 12) for (let y = top; y < top + rh; y += 12) if (((x - left) / 12 + (y - top) / 12) % 2 === 0) g.fillRect(x, y, 6, 6);
    g.fillStyle(0xc99a6b).fillRect(left, top + rh - 6, rw, 6);
    if (!room) return;
    for (let s = 0; s < SLOTS; s++) {
      const x = left + (rw / SLOTS) * (s + 0.5);
      const piece = room.floor[s] ?? room.wall[s];
      const mark = piece ? DRAWN[piece] ?? PIECES[piece].icon : '';
      if (room.rug[s]) g.fillStyle(0xe3a33b).fillEllipse(x, top + rh - 5, rw / SLOTS - 4, 6);
      if (mark) c.add(scene.add.text(x, top + rh / 2, mark, { fontSize: Math.round(rh * 0.55) + 'px' }).setOrigin(0.5));
    }
  });
  return c;
}
