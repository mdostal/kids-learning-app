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
 *
 * A turn on the ground (`pose.ground`, founder 12-22: aim the footbridge another way and have it still
 * lie flat) is the same one flat picture turned in the ground plane and squashed as the painting
 * squashes the ground: P·R·P⁻¹ (`groundTurn`). A sprite has no shear of its own, so while a group is
 * turned on the ground each flat picture sits in two holders (the outer one squashed, the inner one
 * turned and stretched back); a picture that hangs or stands keeps its shape and only its spot moves
 * (`GroundStance`). With no ground turn there are no holders and every picture is placed as before.
 */

import { HOME_MAP, type Pt } from '../../core/lantern/homeMap';
import {
  placeMember,
  placePart,
  rotateAbout,
  skewStep,
  unplacePart,
  type DevPose,
  type DrawnMember,
  type GroundStance,
  type PlacedMember,
} from '../../core/lantern/devMapOps';

type Placeable = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Transform &
  Phaser.GameObjects.Components.Depth & { getData(key: string): unknown; setData(key: string, value: unknown): unknown };

/** The two holders a flat picture sits in while its group is turned on the ground. */
interface Holders {
  outer: Phaser.GameObjects.Container;
  inner: Phaser.GameObjects.Container;
}

interface Member {
  obj: Placeable;
  /** How it was drawn: spot (painting px), own angle, size and depth (screen). */
  drawn: DrawnMember;
  stance: GroundStance;
  castFrom?: Pt;
  holders?: Holders;
  onPlace?: (at: Pt) => void;
}

export interface MemberOptions {
  /** A y that bobs: where it rests. */
  drawnY?: number;
  onPlace?: (at: Pt) => void;
  /** How it takes a turn on the ground (default `flat`: it lies on the ground and turns with it). */
  stance?: GroundStance;
  /** A shadow cast by the picture at this spot (painting px, as drawn): it stays the same way from it on a ground turn. */
  castFrom?: Pt;
}

const ZERO: Pt = { x: 0, y: 0 };

/**
 * How much further up the screen a flat picture reaches once it is turned on the ground (design px):
 * its top corner after the turn against its top corner before. 0 for a stand-in with no size.
 */
function reachGained(obj: Placeable, placed: PlacedMember): number {
  const pic = obj as unknown as { width?: number; height?: number; originX?: number; originY?: number };
  if (!placed.skew || typeof pic.width !== 'number' || typeof pic.height !== 'number') return 0;
  const ox = pic.originX ?? 0.5;
  const oy = pic.originY ?? 0.5;
  let before = -Infinity;
  let after = -Infinity;
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
    const own = rotateAbout({ x: (u - ox) * pic.width * placed.scaleX, y: (v - oy) * pic.height * placed.scaleY }, ZERO, placed.angle);
    before = Math.max(before, -rotateAbout(own, ZERO, placed.skew.spin).y);
    after = Math.max(after, -skewStep(own, placed.skew).y);
  }
  return after - before;
}

export class PropGroup {
  private readonly members: Member[] = [];
  private current: DevPose;

  /**
   * `centre` is the point of the group as drawn that a pose's `x, y` puts in place; `pivot` is the
   * group's visual middle, which it turns about (the same point unless given).
   */
  constructor(
    readonly centre: Pt,
    readonly pivot: Pt = centre,
  ) {
    this.current = { x: centre.x, y: centre.y, rotation: 0, scale: 1 };
  }

  get pose(): DevPose {
    return { ...this.current };
  }

  /** Add a picture where it stands now (the group must still be as drawn). `drawnY` overrides a y that bobs. */
  add(obj: Placeable | null | undefined, opts: MemberOptions = {}): void {
    if (!obj) return;
    const y = opts.drawnY ?? obj.y;
    const angle = typeof obj.getData('restAngle') === 'number' ? (obj.getData('restAngle') as number) : obj.angle;
    this.members.push({
      obj,
      drawn: { at: { x: obj.x / HOME_MAP.scale, y: y / HOME_MAP.scale }, angle, scaleX: obj.scaleX, scaleY: obj.scaleY, depth: obj.depth },
      stance: opts.stance ?? 'flat',
      castFrom: opts.castFrom,
      onPlace: opts.onPlace,
    });
  }

  /** Put every member where `pose` says. */
  place(pose: DevPose): void {
    this.current = { ...pose };
    const placed = this.members.map((m) =>
      placeMember(m.drawn, this.centre, pose, HOME_MAP.scale, { pivot: this.pivot, stance: m.stance, castFrom: m.castFrom }),
    );
    // A flat thing draws under whatever stands on it: its depth is about its top edge. Turned on the ground
    // it reaches further up the map, so the flat pictures and what hangs from them drop back by as much.
    const gained = pose.ground ? Math.max(0, ...this.members.map((m, i) => reachGained(m.obj, placed[i]!))) : 0;
    for (const [i, m] of this.members.entries()) {
      const p = placed[i]!;
      const depth = pose.ground && m.stance !== 'standing' ? p.depth - gained : p.depth;
      if (p.skew) {
        const { outer, inner } = this.hold(m);
        outer.setPosition(p.x, p.y).setAngle(p.skew.spin).setScale(1, p.skew.ratio).setDepth(depth);
        inner.setAngle(p.skew.ground).setScale(1, 1 / p.skew.ratio);
        m.obj.setPosition(0, 0);
      } else {
        this.release(m);
        m.obj.setPosition(p.x, p.y);
      }
      m.obj.setScale(p.scaleX, p.scaleY);
      m.obj.setAngle(p.angle);
      m.obj.setData('restAngle', p.angle);
      m.obj.setDepth(depth);
      if (m.obj.getData('scaleY') !== undefined) m.obj.setData('scaleY', m.obj.scaleY);
      m.onPlace?.({ x: p.x, y: p.y });
    }
  }

  /** A point on the map (painting px) as a point in the group as drawn. */
  toDrawn(p: Pt): Pt {
    return unplacePart(p, this.centre, this.current, this.pivot);
  }

  /** A point in the group as drawn as a point on the map now. */
  fromDrawn(p: Pt): Pt {
    return placePart(p, this.centre, this.current, this.pivot);
  }

  /** The group's visual middle on the map now: the point every turn pivots about. */
  get middle(): Pt {
    return this.fromDrawn(this.pivot);
  }

  /** The holders of a flat picture turned on the ground, made the first time it is. */
  private hold(m: Member): Holders {
    if (m.holders) return m.holders;
    const scene = m.obj.scene;
    const inner = scene.add.container(0, 0);
    const outer = scene.add.container(0, 0, [inner]);
    inner.add(m.obj);
    outer.setName(`${m.obj.name}-ground`);
    outer.cameraFilter = m.obj.cameraFilter;
    m.holders = { outer, inner };
    return m.holders;
  }

  /** Back on the scene by itself, as it is with no ground turn. */
  private release(m: Member): void {
    if (!m.holders) return;
    m.holders.inner.remove(m.obj);
    m.holders.outer.destroy();
    m.holders = undefined;
  }
}
