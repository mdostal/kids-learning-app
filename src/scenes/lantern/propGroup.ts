/**
 * A prop made of several pictures (the chime footbridge's planks and icicles, the xylophone's logs
 * and its band) that moves, turns and resizes as one, about the middle of the group as drawn.
 * Dev Mode drags it (`DevEditableObject.moveTo` / `transform`), and the baked layout
 * (src/core/lantern/devMapBaked.json `props`) puts it in place on every host.
 *
 * Members are added while the group is still where it was drawn (pose = its drawn centre, upright,
 * size 1); `place` then puts every member where the pose says. `toDrawn` maps a point on the map
 * back into the group as drawn, so the pure hit tests (`plankAt`, `pickAt`) keep their own numbers.
 */

import { HOME_MAP, toScreen, type Pt } from '../../core/lantern/homeMap';
import { placePart, unplacePart, type DevPose } from '../../core/lantern/devMapOps';

type Placeable = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Transform &
  Phaser.GameObjects.Components.Depth & { getData(key: string): unknown; setData(key: string, value: unknown): unknown };

interface Member {
  obj: Placeable;
  /** Where it stands in the group as drawn (painting px). */
  drawn: Pt;
  sx: number;
  sy: number;
  /** Its depth against its own y, as drawn. */
  depthOff: number;
  /** Turns with the group (parts lying on the ground); characters stay upright. */
  turns: boolean;
  onPlace?: (at: Pt) => void;
}

export class PropGroup {
  private readonly members: Member[] = [];
  private current: DevPose;

  constructor(readonly centre: Pt) {
    this.current = { x: centre.x, y: centre.y, rotation: 0, scale: 1 };
  }

  get pose(): DevPose {
    return { ...this.current };
  }

  /** Add a picture where it stands now (the group must still be as drawn). `drawnY` overrides a y that bobs. */
  add(obj: Placeable | null | undefined, opts: { turns?: boolean; drawnY?: number; onPlace?: (at: Pt) => void } = {}): void {
    if (!obj) return;
    const y = opts.drawnY ?? obj.y;
    this.members.push({
      obj,
      drawn: { x: obj.x / HOME_MAP.scale, y: y / HOME_MAP.scale },
      sx: obj.scaleX,
      sy: obj.scaleY,
      depthOff: obj.depth - y,
      turns: opts.turns ?? true,
      onPlace: opts.onPlace,
    });
  }

  /** Put every member where `pose` says. */
  place(pose: DevPose): void {
    this.current = { ...pose };
    for (const m of this.members) {
      const at = toScreen(placePart(m.drawn, this.centre, pose));
      m.obj.setPosition(at.x, at.y);
      m.obj.setScale(m.sx * pose.scale, m.sy * pose.scale);
      if (m.turns) m.obj.setAngle(pose.rotation);
      m.obj.setDepth(at.y + m.depthOff * pose.scale);
      if (m.obj.getData('scaleY') !== undefined) m.obj.setData('scaleY', m.obj.scaleY);
      m.onPlace?.(at);
    }
  }

  /** A point on the map (painting px) as a point in the group as drawn. */
  toDrawn(p: Pt): Pt {
    return unplacePart(p, this.centre, this.current);
  }

  /** A point in the group as drawn as a point on the map now. */
  fromDrawn(p: Pt): Pt {
    return placePart(p, this.centre, this.current);
  }
}
