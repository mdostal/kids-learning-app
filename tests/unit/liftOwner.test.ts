import { describe, expect, it } from 'vitest';
import { LiftOwner } from '../../src/core/liftOwner';

/* A lift acts only in the scene that heard the finger land (src/core/liftOwner.ts). */

const finger = { name: 'finger' };
const other = { name: 'another finger' };
const map = { name: 'map' };
const game = { name: 'game' };

describe("a finger's lift belongs to the scene that heard it land", () => {
  it('a tap: the scene that heard the landing gets the lift', () => {
    const o = new LiftOwner<object, object>();
    o.landed(finger);
    o.heard(finger, map);
    expect(o.mayAct(finger, map)).toBe(true);
  });

  it('a finger that closed a game does not act in the map that wakes under it', () => {
    const o = new LiftOwner<object, object>();
    o.landed(finger);
    o.heard(finger, game);
    o.left(game);
    expect(o.mayAct(finger, map)).toBe(false);
    expect(o.mayAct(finger, game)).toBe(false);
  });

  it('a scene that was paused and woke again under a finger does not take up the old press', () => {
    const o = new LiftOwner<object, object>();
    o.landed(finger);
    o.heard(finger, map);
    o.left(map);
    expect(o.mayAct(finger, map)).toBe(false);
  });

  it('a new finger that lands after the map woke is answered while the first still rests', () => {
    const o = new LiftOwner<object, object>();
    o.landed(finger);
    o.heard(finger, game);
    o.landed(other);
    o.heard(other, map);
    expect(o.mayAct(other, map)).toBe(true);
    expect(o.mayAct(finger, map)).toBe(false);
  });

  it('a lift that was lost holds nothing back: the same finger lands again and is answered', () => {
    const o = new LiftOwner<object, object>();
    o.landed(finger);
    o.heard(finger, game);
    o.landed(finger);
    o.heard(finger, map);
    expect(o.mayAct(finger, map)).toBe(true);
    expect(o.mayAct(finger, game)).toBe(false);
  });

  it('a lift with no landing (a page over the game took it) acts nowhere, also after an earlier tap', () => {
    const o = new LiftOwner<object, object>();
    expect(o.mayAct(finger, map)).toBe(false);
    o.landed(finger);
    o.heard(finger, map);
    o.lifted(finger);
    expect(o.mayAct(finger, map)).toBe(false);
  });
});
