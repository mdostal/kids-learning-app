import { describe, expect, it } from 'vitest';
import { TutorialClock } from '../../src/core/tutorialClock';

describe('the clock a how-to-play sample runs on', () => {
  it('runs calls in time order, each at its own time', () => {
    const clock = new TutorialClock();
    const seen: string[] = [];
    clock.after(300, () => seen.push(`b@${clock.now}`));
    clock.after(100, () => seen.push(`a@${clock.now}`));
    clock.after(100, () => seen.push(`a2@${clock.now}`));
    clock.advance(99);
    expect(seen).toEqual([]);
    clock.advance(1000);
    expect(seen).toEqual(['a@100', 'a2@100', 'b@300']);
    expect(clock.now).toBe(1099);
    expect(clock.idle).toBe(true);
  });

  it('a call booked inside a call counts from that call\'s time, not from the end of the jump', () => {
    const clock = new TutorialClock();
    const seen: number[] = [];
    clock.after(100, () => clock.after(50, () => seen.push(clock.now)));
    clock.advance(5000);
    expect(seen).toEqual([150]);
  });

  it('moves number fields to their end values and then says it is done', () => {
    const clock = new TutorialClock();
    const hand = { x: 10, y: 0, name: 'hand' };
    let done = 0;
    clock.tween({ targets: hand, x: 110, y: 40, duration: 200, onComplete: () => done++ });
    clock.advance(100);
    expect(hand).toMatchObject({ x: 60, y: 20, name: 'hand' });
    expect(done).toBe(0);
    clock.advance(100);
    expect(hand).toMatchObject({ x: 110, y: 40 });
    expect(done).toBe(1);
    expect(clock.idle).toBe(true);
  });

  it('reads where a move starts from when it begins, so moves can follow one another', () => {
    const clock = new TutorialClock();
    const leaf = { x: 0 };
    clock.tween({ targets: leaf, x: 100, duration: 100, onComplete: () => clock.tween({ targets: leaf, x: 0, duration: 100 }) });
    clock.tween({ targets: leaf, x: 50, duration: 100, delay: 300 });
    clock.advance(150);
    expect(leaf.x).toBe(50);
    clock.advance(100);
    expect(leaf.x).toBe(0);
    clock.advance(100);
    expect(leaf.x).toBe(25);
  });

  it('a yoyo goes there and comes back, and a repeat does it again', () => {
    const clock = new TutorialClock();
    const bar = { scale: 1 };
    const seen: string[] = [];
    clock.tween({ targets: bar, scale: 2, duration: 100, yoyo: true, repeat: 1, onYoyo: () => seen.push(`turn@${clock.now}`), onComplete: () => seen.push(`done@${clock.now}`) });
    clock.advance(100);
    expect(bar.scale).toBe(2);
    clock.advance(50);
    expect(bar.scale).toBe(1.5);
    clock.advance(250);
    expect(bar.scale).toBe(1);
    expect(seen).toEqual(['turn@100', 'turn@300', 'done@400']);
  });

  it('one long jump ends on the same picture as many small frames (how the arrows go to a step)', () => {
    const film = (clock: TutorialClock) => {
      const state = { hand: { x: 0, y: 0 }, leaf: { x: 5, y: 5, scale: 1 }, log: [] as string[] };
      clock.after(250, () => {
        clock.tween({
          targets: state.hand, x: 100, y: 50, duration: 300, ease: 'Sine.easeInOut',
          onComplete: () => {
            state.log.push('tap');
            clock.tween({ targets: state.leaf, x: 200, y: 80, scale: 0.5, duration: 640, ease: 'Cubic.easeInOut', onComplete: () => state.log.push('in the basket') });
          },
        });
      });
      clock.after(2300, () => state.log.push('step 2'));
      return state;
    };
    const jump = new TutorialClock();
    const jumped = film(jump);
    jump.advance(2300);
    const frames = new TutorialClock();
    const played = film(frames);
    for (let t = 0; t < 2300; t += 10) frames.advance(10);
    expect(jumped).toEqual(played);
    expect(jumped.log).toEqual(['tap', 'in the basket', 'step 2']);
    expect(jumped.leaf).toEqual({ x: 200, y: 80, scale: 0.5 });
  });

  it('reset forgets what was booked', () => {
    const clock = new TutorialClock();
    let ran = false;
    clock.after(10, () => (ran = true));
    clock.tween({ targets: { x: 0 }, x: 1, duration: 10 });
    clock.reset();
    clock.advance(100);
    expect(ran).toBe(false);
    expect(clock.now).toBe(100);
  });
});
