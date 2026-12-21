/**
 * A prop made of several pictures (the chime footbridge's planks and icicles, the xylophone's logs
 * and its band) that moves, turns and resizes as one, about the middle of the group as drawn.
 * Dev Mode drags it (`DevEditableObject.moveTo` / `transform`), and the baked layout
 * (src/core/lantern/devMapBaked.json `props`) puts it in place on every host.
 *
 * Members are added while the group is still where it was drawn (pose = its drawn centre, upright,
 * size 1); `place` then puts every member where the pose says. `toDrawn` maps a point on the map
 * back into the group as drawn, so the pure hit tests (`plankAt`, `pickAt`) keep their own numbers.
 *
 * A pose moves, turns and sizes the group exactly as it would one flat picture of the whole prop
 * (founder, 12-20): every member's spot turns about the centre and every member's own angle turns by
 * the same amount, every member takes the same size, and the members keep their drawing order. No
 * member stays upright and none sorts again by where its turned spot lands, so the picture never
 * comes apart (`placeMember`, tests/unit/propGroup.test.ts). A member's resting angle is kept in its
 * `restAngle` data, for taps that wiggle it to come back to.
 */

import { HOME_MAP, type Pt } from '../../core/lantern/homeMap';
import { placeMember, placePart, unplacePart, type DevPose, type DrawnMember } from '../../core/lantern/devMapOps';

type Placeable = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Transform &
  Phaser.GameObjects.Components.Depth & { getData(key: string): unknown; setData(key: string, value: unknown): unknown };

interface Member {
  obj: Placeable;
  /** How it was drawn: spot (painting px), own angle, size and depth (screen). */
  drawn: DrawnMember;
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
  add(obj: Placeable | null | undefined, opts: { drawnY?: number; onPlace?: (at: Pt) => void } = {}): void {
    if (!obj) return;
    const y = opts.drawnY ?? obj.y;
    const angle = typeof obj.getData('restAngle') === 'number' ? (obj.getData('restAngle') as number) : obj.angle;
    this.members.push({
      obj,
      drawn: { at: { x: obj.x / HOME_MAP.scale, y: y / HOME_MAP.scale }, angle, scaleX: obj.scaleX, scaleY: obj.scaleY, depth: obj.depth },
      onPlace: opts.onPlace,
    });
  }

  /** Put every member where `pose` says. */
  place(pose: DevPose): void {
    this.current = { ...pose };
    for (const m of this.members) {
      const placed = placeMember(m.drawn, this.centre, pose, HOME_MAP.scale);
      m.obj.setPosition(placed.x, placed.y);
      m.obj.setScale(placed.scaleX, placed.scaleY);
      m.obj.setAngle(placed.angle);
      m.obj.setData('restAngle', placed.angle);
      m.obj.setDepth(placed.depth);
      if (m.obj.getData('scaleY') !== undefined) m.obj.setData('scaleY', m.obj.scaleY);
      m.onPlace?.({ x: placed.x, y: placed.y });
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
