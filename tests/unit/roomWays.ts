/**
 * `roomWays` of src/core/navigation.ts as the tests of ow-06 ask for it: every way out of a painted room. Apart from
 * roomDoors.ts, which the browser tests read too: Playwright cannot load navigation.ts (it reaches the line files).
 */
import type { AreaLock } from '../../src/core/areaLock';
import type { Hotspot, Pt } from '../../src/core/lantern/places';
import * as navigation from '../../src/core/navigation';
import type { Archway } from '../../src/core/navigation';

/** The picture of a room in the small arch that leads to it: the arch as drawn (middle and size, design px). */
export interface ArchPicture extends Pt {
  width: number;
  height: number;
  /** The id of the painted place it shows. */
  of: string;
  texture: string;
  /** Under public/assets/lantern/: cut from that room's painting, or the painting itself when the game cuts it. Its name holds that id. */
  file: string;
  /** Where on that sheet it is: left, top, width, height. */
  cell: readonly number[];
}

/** One way out of a painted room. */
export interface RoomWay {
  /** Outside or to a room, as `archway` says it; 'shut' is a painted door with nowhere to go under a lock, which only answers the tap. */
  to: Archway | { to: 'shut' };
  /** What a tap reaches, and where the guide stands for it. */
  at: Hotspot;
  /** The one way that is shown as the way outside. */
  marked?: boolean;
  /** On every way to another room, and on no other. */
  picture?: ArchPicture;
}

/**
 * Every way out of a painted room for this child: `roomWays` in src/core/navigation.ts, the one place it is decided.
 * The room draws them and the tests read them. (The reading medallion in Sprout Patch is a thing in the room and not in the list.)
 */
export function roomWays(worldId: string, zone: number, lock: AreaLock | null): RoomWay[] {
  const { roomWays: ways } = navigation as unknown as { roomWays?: (worldId: string, zone: number, lock: AreaLock | null) => RoomWay[] };
  if (!ways) throw new Error('src/core/navigation.ts has no roomWays() yet: nothing says which way out of a painted room is the big door and which is the arch to a room');
  return ways(worldId, zone, lock);
}
