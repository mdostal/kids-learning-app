/**
 * The clock a "how to play" sample runs on.
 *
 * A sample is a little film: timed calls (`after`) and moves (`tween`). On Phaser's own timers it could
 * only be played from its start, so the instructions had no "step before" or "next step". This clock
 * is driven by hand instead: `advance(ms)` runs every call and move that falls in that time, in order,
 * however long the jump. Playing is `advance(frame time)` every frame; going to step 2 is building the
 * sample again and one `advance(step length)`, which lands on exactly the picture step 2 starts from.
 *
 * Pure (no Phaser, no DOM): a move only reads and writes number fields of its targets.
 */

export interface ClockTween {
  /** One object or several; every other number field in this config is a field of theirs to move to. */
  targets: object | readonly object[];
  duration: number;
  delay?: number;
  /** A Phaser ease name ('Sine.easeInOut', 'Cubic.easeOut', 'Back.easeOut'...); straight when left out. */
  ease?: string;
  /** Go there and come back. */
  yoyo?: boolean;
  /** How many more times to play it. */
  repeat?: number;
  onUpdate?: () => void;
  /** At the far end of a yoyo, before it comes back. */
  onYoyo?: () => void;
  onComplete?: () => void;
  [field: string]: unknown;
}

const RESERVED = new Set(['targets', 'duration', 'delay', 'ease', 'yoyo', 'repeat', 'onUpdate', 'onYoyo', 'onComplete']);

const EASE: Readonly<Record<string, (t: number) => number>> = {
  'Sine.easeInOut': (t) => 0.5 * (1 - Math.cos(Math.PI * t)),
  'Sine.easeOut': (t) => Math.sin((t * Math.PI) / 2),
  'Sine.easeIn': (t) => 1 - Math.cos((t * Math.PI) / 2),
  'Cubic.easeInOut': (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  'Cubic.easeOut': (t) => 1 - (1 - t) ** 3,
  'Back.easeOut': (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
};

type Fields = Record<string, number>;

interface Move {
  targets: Fields[];
  to: Fields;
  /** Read from the targets when the move begins (after its delay). */
  from: Fields[] | null;
  /** When the move begins. */
  start: number;
  duration: number;
  ease: (t: number) => number;
  yoyo: boolean;
  /** Legs to play: one a go, two a go with a yoyo. */
  legs: number;
  /** Legs finished. */
  leg: number;
  cfg: ClockTween;
}

interface Call {
  at: number;
  seq: number;
  fn: () => void;
}

export class TutorialClock {
  /** Milliseconds since the sample began. */
  now = 0;
  private calls: Call[] = [];
  private moves: Move[] = [];
  private seq = 0;

  /** Forget everything and go back to the start. */
  reset(): void {
    this.now = 0;
    this.calls = [];
    this.moves = [];
  }

  /** Run `fn` this long from now. */
  after(ms: number, fn: () => void): void {
    this.calls.push({ at: this.now + Math.max(0, ms), seq: this.seq++, fn });
  }

  /** Move number fields of the targets to new values over a time. */
  tween(cfg: ClockTween): void {
    const targets = (Array.isArray(cfg.targets) ? cfg.targets : [cfg.targets]) as Fields[];
    const to: Fields = {};
    for (const [key, value] of Object.entries(cfg)) if (!RESERVED.has(key) && typeof value === 'number') to[key] = value;
    this.moves.push({
      targets,
      to,
      from: null,
      start: this.now + Math.max(0, cfg.delay ?? 0),
      duration: Math.max(1, cfg.duration),
      ease: EASE[cfg.ease ?? ''] ?? ((t) => t),
      yoyo: !!cfg.yoyo,
      legs: ((cfg.repeat ?? 0) + 1) * (cfg.yoyo ? 2 : 1),
      leg: 0,
      cfg,
    });
  }

  /** True when nothing is left to run. */
  get idle(): boolean {
    return this.calls.length === 0 && this.moves.length === 0;
  }

  /** Play this much time: every call and every move's begin, turn and end in it, in time order. */
  advance(ms: number): void {
    const until = this.now + Math.max(0, ms);
    // A sample is a few dozen events; the guard only stops a sample that schedules itself for ever at zero delay.
    for (let guard = 0; guard < 10000; guard++) {
      let call: Call | null = null;
      for (const c of this.calls) if (c.at <= until && (!call || c.at < call.at || (c.at === call.at && c.seq < call.seq))) call = c;
      let move: Move | null = null;
      let moveAt = Infinity;
      for (const m of this.moves) {
        const at = m.from ? m.start + (m.leg + 1) * m.duration : m.start;
        if (at <= until && at < moveAt) {
          move = m;
          moveAt = at;
        }
      }
      if (!call && !move) break;
      if (move && (!call || moveAt < call.at)) {
        this.now = moveAt;
        this.turn(move);
      } else if (call) {
        this.now = call.at;
        this.calls.splice(this.calls.indexOf(call), 1);
        call.fn();
      }
    }
    this.now = until;
    for (const m of this.moves) if (m.from) this.place(m, (until - m.start) / m.duration - m.leg);
  }

  /** A move's begin, or the end of one of its legs. */
  private turn(m: Move): void {
    if (!m.from) {
      m.from = m.targets.map((t) => Object.fromEntries(Object.keys(m.to).map((key) => [key, Number(t[key] ?? 0)])));
      return;
    }
    this.place(m, 1);
    m.leg++;
    const back = m.yoyo && m.leg % 2 === 1;
    if (back) m.cfg.onYoyo?.();
    if (m.leg >= m.legs) {
      this.moves.splice(this.moves.indexOf(m), 1);
      m.cfg.onComplete?.();
    }
  }

  /** Put the targets where the move has them, `part` (0 to 1) of the way through its current leg. */
  private place(m: Move, part: number): void {
    const t = Math.min(1, Math.max(0, part));
    const back = m.yoyo && m.leg % 2 === 1;
    const e = m.ease(back ? 1 - t : t);
    m.targets.forEach((target, i) => {
      for (const key of Object.keys(m.to)) target[key] = m.from![i][key] + (m.to[key] - m.from![i][key]) * e;
    });
    m.cfg.onUpdate?.();
  }
}
