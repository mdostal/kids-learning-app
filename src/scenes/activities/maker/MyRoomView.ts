import { line, lineGroup } from '../../../content';
import { ROOM_LEVELS, RoomDirections, roomTray } from '../../../core/activities/maker/room';
import { shopItem } from '../../../core/economy/catalog';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { DecorateEngine } from './DecorateEngine';
import { drawRoomStage } from './stages';

const GOAL_PREFIX = 'maker.my-room.goal.';
/** Direction id -> its line (one line per direction in content/lines/maker.json). */
const GOAL: Readonly<Record<string, string>> = Object.fromEntries(lineGroup('maker.my-room.goal.').map((id) => [id.slice(GOAL_PREFIX.length), id]));

/** Free spots in the room for the e2e tests, away from the bed (330, 560) and from each other. */
export const ROOM_SPOTS = [
  { x: 720, y: 650 },
  { x: 540, y: 720 },
  { x: 180, y: 710 },
  { x: 480, y: 360 },
  { x: 230, y: 360 },
  { x: 740, y: 520 },
] as const;

/**
 * BD-07 My room. The child's saved room comes back (one room per child, in
 * the profile); L2 and L3 start from the bed and ask for directions first.
 * Done saves the room, which then shows through Nubbin's window in the hub.
 */
export class MyRoomView implements ActivityView {
  private readonly rules: RoomDirections;
  private readonly back: boolean;
  readonly engine: DecorateEngine;
  private asked: string | undefined;

  constructor(private readonly s: ActivityScene) {
    drawRoomStage(s.add.graphics().setDepth(0));
    const saved = s.svc.progress.room;
    this.rules = new RoomDirections(s.mode, s.rng, ROOM_LEVELS[s.level], saved);
    this.back = saved.length > 0 && this.rules.directions.length === 0;
    const r = this.rules;
    this.asked = r.direction?.id;
    this.engine = new DecorateEngine(s, {
      board: r.board,
      // Shop decor joins the tray once bought (PANT-2640).
      tray: roomTray(s.svc.progress.owned.flatMap((id) => shopItem(id)?.room ?? [])).map((kind) => ({ kind })),
      activity: `${s.launch.worldId}/${s.launch.activityId}`,
      doneLine: line('maker.my-room.done'),
      under: ['room-rug'],
      spots: ROOM_SPOTS,
      record: true,
      rules: {
        check: (kind, x, y) => r.check(kind, x, y),
        hint: () => (r.direction ? [line('maker.my-room.again'), GOAL[r.direction.id]] : line('maker.my-room.again')),
        show: () => r.spot,
        canFinish: () => r.canFinish,
        finish: () => r.finish(),
        more: () => (r.allFollowed ? line('maker.more') : line('maker.my-room.follow')),
        next: () => (r.direction ? { kind: r.direction.kind, at: r.spot } : undefined),
      },
      onChange: () => this.followUp(),
      onFinish: (pieces) => s.svc.progress.setRoom(pieces),
    });
    if (r.direction) s.setInstruction(GOAL[r.direction.id]);
  }

  intro(): string[] {
    const d = this.rules.direction;
    return [this.back ? line('maker.my-room.back') : line('maker.my-room.intro'), ...(d ? [GOAL[d.id]] : [])];
  }

  /** After a direction was followed, ask the next one. */
  private followUp(): void {
    const d = this.rules.direction;
    if (d?.id === this.asked) return;
    this.asked = d?.id;
    if (!d) {
      this.s.setInstruction(line('maker.my-room.intro'));
      return;
    }
    this.s.setInstruction(GOAL[d.id]);
    this.s.hear([GOAL[d.id]]);
  }
}
