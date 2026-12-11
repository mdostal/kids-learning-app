import { describe, expect, it } from 'vitest'
import { roundCreature, CAST_SKINS, GUIDE_TEXELS } from '../../src/lantern/rig'
import { clipTime, ease, sampleKeys, sampleSlot } from '../../src/puppet/clip'
import { apply, decompose, mul, trs } from '../../src/puppet/math'
import { blinkTimes, eyeAt, stepSpring, visemeAt, visemeTrack } from '../../src/puppet/motion'
import { Puppet } from '../../src/puppet/puppet'
import { parseRig, RigError, type RigInput } from '../../src/puppet/schema'

const still = { vx: 0, ax: 0, held: false }

function tiny(over: Partial<RigInput> = {}): RigInput {
  return {
    puppetVersion: 2,
    name: 'tiny',
    bones: [{ id: 'root', x: 0, y: 0 }, { id: 'arm', parent: 'root', x: 10, y: 0 }],
    slots: [{ id: 'arm', bone: 'arm', z: 0, attachment: 'arm' }],
    skins: { a: { arm: { texture: 'a.arm' } } },
    ...over,
  }
}

describe('schema', () => {
  it('accepts the shared round-creature rig with every cast skin', () => {
    const rig = parseRig(roundCreature)
    expect(Object.keys(rig.skins)).toEqual([...CAST_SKINS])
  })
  it('rejects an unknown parent, a cycle, two roots', () => {
    expect(() => parseRig(tiny({ bones: [{ id: 'root', x: 0, y: 0 }, { id: 'arm', parent: 'nope', x: 0, y: 0 }] }))).toThrow(/unknown parent/)
    expect(() =>
      parseRig(tiny({ bones: [{ id: 'root', x: 0, y: 0 }, { id: 'a', parent: 'b', x: 0, y: 0 }, { id: 'b', parent: 'a', x: 0, y: 0 }] })),
    ).toThrow(/cycle/)
    expect(() => parseRig(tiny({ bones: [{ id: 'root', x: 0, y: 0 }, { id: 'arm', x: 0, y: 0 }] }))).toThrow(RigError)
  })
  it('rejects a skin missing an attachment a clip uses', () => {
    expect(() => parseRig(tiny({ clips: { c: { duration: 1, slots: { arm: [[0, 'armUp']] } } } }))).toThrow(/no attachment "armUp"/)
  })
  it('rejects clip tracks on unknown bones', () => {
    expect(() => parseRig(tiny({ clips: { c: { duration: 1, bones: { leg: { rot: [[0, 1]] } } } } }))).toThrow(/unknown bone "leg"/)
  })
})

describe('clips', () => {
  it('samples keys with holds before and after', () => {
    const keys: [number, number, 'linear'][] = [[1, 10, 'linear'], [2, 20, 'linear']]
    expect(sampleKeys(keys, 0)).toBe(10)
    expect(sampleKeys(keys, 1.5)).toBeCloseTo(15)
    expect(sampleKeys(keys, 9)).toBe(20)
  })
  it('eases hit both ends', () => {
    for (const e of ['linear', 'in', 'out', 'inOut', 'back'] as const) {
      expect(ease(e, 0)).toBeCloseTo(0)
      expect(ease(e, 1)).toBeCloseTo(1)
    }
    expect(ease('back', 0.8)).toBeGreaterThan(1) // overshoots before settling
  })
  it('loops wrap and one-shots hold', () => {
    expect(clipTime({ duration: 2, loop: true }, 5)).toBeCloseTo(1)
    expect(clipTime({ duration: 2, loop: false }, 5)).toBe(2)
  })
  it('slot keys switch at their time', () => {
    const keys: [number, string | null][] = [[0.5, 'a'], [1, 'b']]
    expect(sampleSlot(keys, 0.2)).toBeUndefined()
    expect(sampleSlot(keys, 0.7)).toBe('a')
    expect(sampleSlot(keys, 1.2)).toBe('b')
  })
})

describe('math', () => {
  it('composes and decomposes rotation + scale', () => {
    const m = mul(trs(100, 50, 0, 1, 1), trs(10, 0, 90, 2, 2))
    const [x, y] = apply(m, 1, 0)
    expect(x).toBeCloseTo(110)
    expect(y).toBeCloseTo(52)
    const d = decompose(m)
    expect(d.rot).toBeCloseTo(90)
    expect(d.sx).toBeCloseTo(2)
    expect(d.sy).toBeCloseTo(2)
  })
})

describe('motion', () => {
  it('a spring driven then released settles back to rest', () => {
    let s = { angle: 0, vel: 0 }
    const p = { stiffness: 120, damping: 6, limit: 40 }
    s = stepSpring(s, p, 2000, 0.2)
    expect(Math.abs(s.angle)).toBeGreaterThan(1)
    s = stepSpring(s, p, 0, 5)
    expect(Math.abs(s.angle)).toBeLessThan(0.05)
  })
  it('springs never pass their limit', () => {
    const s = stepSpring({ angle: 0, vel: 0 }, { stiffness: 1, damping: 0, limit: 10 }, 1e6, 1)
    expect(s.angle).toBeLessThanOrEqual(10)
  })
  it('springs do not depend on frame rate', () => {
    const p = { stiffness: 150, damping: 8, limit: 45 }
    const once = stepSpring({ angle: 0, vel: 0 }, p, 500, 0.5)
    let many = { angle: 0, vel: 0 }
    for (let i = 0; i < 30; i++) many = stepSpring(many, p, 500, 0.5 / 30)
    expect(many.angle).toBeCloseTo(once.angle, 2)
  })
  it('blinks are seeded: same seed, same blinks; different seed, different blinks', () => {
    expect(blinkTimes(7, [2, 5], 60)).toEqual(blinkTimes(7, [2, 5], 60))
    expect(blinkTimes(7, [2, 5], 60)).not.toEqual(blinkTimes(8, [2, 5], 60))
    const starts = [1]
    expect(eyeAt(0.5, starts, 0.2)).toBe('open')
    expect(eyeAt(1.01, starts, 0.2)).toBe('half')
    expect(eyeAt(1.1, starts, 0.2)).toBe('closed')
    expect(eyeAt(1.3, starts, 0.2)).toBe('open')
  })
  it('turns words into mouth shapes and rests between words', () => {
    const track = visemeTrack([{ w: 'Mama', t0: 0, t1: 0.4 }, { w: 'go!', t0: 0.6, t1: 0.8 }])
    expect(visemeAt(track, 0.01)).toBe('M')
    expect(visemeAt(track, 0.15)).toBe('A')
    expect(visemeAt(track, 0.5)).toBe('rest')
    expect(visemeAt(track, 0.75)).toBe('O')
    expect(visemeAt(track, 1)).toBe('rest')
  })
})

describe('puppet', () => {
  const rig = parseRig(roundCreature)

  it('draws every slot back to front with the skin textures', () => {
    const p = new Puppet(rig, 'bramble')
    const items = p.draw()
    expect(items.map((i) => i.z)).toEqual([...items.map((i) => i.z)].sort((a, b) => a - b))
    expect(items.find((i) => i.slot === 'body')?.texture).toBe('bramble.body')
    expect(items.find((i) => i.slot === 'eyeL')?.texture).toBe('face3d.eye_open')
  })

  it('is deterministic for the same updates and seed', () => {
    const run = () => {
      const p = new Puppet(rig, 'lantern', { seed: 3 })
      p.setBase('idle')
      p.play('wave')
      for (let i = 0; i < 90; i++) p.update(1 / 60, { vx: i * 3, ax: 200, held: i > 40 })
      return p.draw()
    }
    expect(run()).toEqual(run())
  })

  it('a one-shot clip ends and the slot returns to its default', () => {
    const p = new Puppet(rig, 'lantern')
    p.play('cheer')
    p.update(0.3, still)
    expect(p.draw().find((i) => i.slot === 'mouth')?.texture).toBe('face3d.mouth_A')
    p.update(2, still)
    expect(p.isPlaying('cheer')).toBe(false)
    expect(p.draw().find((i) => i.slot === 'mouth')?.texture).toBe('face3d.mouth_rest')
  })

  it('speech drives the mouth over any clip', () => {
    const p = new Puppet(rig, 'lantern')
    p.play('cheer')
    p.say([{ w: 'oh', t0: 0, t1: 0.5 }])
    p.update(0.1, still)
    expect(p.draw().find((i) => i.slot === 'mouth')?.texture).toBe('face3d.mouth_O')
    p.update(1, still)
    expect(p.speaking).toBe(false)
  })

  it('moving the puppet swings the ears and legs (springs)', () => {
    const p = new Puppet(rig, 'bramble')
    const rest = p.draw().find((i) => i.slot === 'earL')!.m
    for (let i = 0; i < 10; i++) p.update(1 / 60, { vx: 600, ax: 4000, held: true })
    const moved = p.draw().find((i) => i.slot === 'earL')!.m
    expect(decompose(moved).rot).not.toBeCloseTo(decompose(rest).rot, 0)
  })

  it('switching the base clip fades instead of snapping', () => {
    const p = new Puppet(rig, 'lantern')
    p.setBase('held')
    p.update(1, still)
    const armBefore = decompose(p.draw().find((i) => i.slot === 'armL')!.m).rot
    p.setBase('idle', 0.4)
    p.update(1 / 60, still)
    const armJustAfter = decompose(p.draw().find((i) => i.slot === 'armL')!.m).rot
    expect(Math.abs(armJustAfter - armBefore)).toBeLessThan(10)
  })

  it('supports default 3D Hero #1 (lantern), walk cycle, and live setSkin switching', () => {
    const p = new Puppet(rig, 'lantern')
    const lanternItems = p.draw()
    expect(lanternItems.find((i) => i.slot === 'body')?.texture).toBe('lantern.body')
    expect(lanternItems.find((i) => i.slot === 'scarf')?.texture).toBe('lantern.scarf')
    expect(lanternItems.find((i) => i.slot === 'eyeL')?.texture).toBe('face3d.eye_open')
    expect(lanternItems.find((i) => i.slot === 'belly')).toBeUndefined()

    p.setBase('walk')
    p.update(0.16, { vx: 220, ax: 400, held: false })
    const legRot = decompose(p.draw().find((i) => i.slot === 'legL')!.m).rot
    expect(Math.abs(legRot)).toBeGreaterThan(0.5)

    p.setSkin('bramble')
    const switched = p.draw()
    expect(switched.find((i) => i.slot === 'body')?.texture).toBe('bramble.body')
    expect(switched.find((i) => i.slot === 'scarf')).toBeUndefined()
    expect(() => p.setSkin('does-not-exist')).toThrow(/unknown skin/)
  })
})

describe('turning like a round body', () => {
  const rig = parseRig(roundCreature)
  const at = (yaw: number, skin = 'lantern') => {
    const p = new Puppet(rig, skin, { seed: 3 })
    p.yaw = yaw
    const items = p.draw()
    const x = (slot: string) => decompose(items.find((i) => i.slot === slot)!.m).x
    const sx = (slot: string) => decompose(items.find((i) => i.slot === slot)!.m).sx
    /** Width along x with its sign: negative when the part is mirrored. */
    const wide = (slot: string) => items.find((i) => i.slot === slot)!.m[0]
    const order = items.map((i) => i.slot)
    return { items, x, sx, wide, order }
  }

  it('facing the viewer is the front-view art: eyes level either side of the middle, the tail hidden', () => {
    const front = at(0)
    expect(front.x('eyeL')).toBeCloseTo(-front.x('eyeR'), 6)
    expect(front.x('mouth')).toBeCloseTo(0, 6)
    expect(Math.abs(front.wide('tail'))).toBeLessThan(1e-9)
    expect(front.order.indexOf('armL')).toBeGreaterThan(front.order.indexOf('body'))
    expect(front.order.indexOf('armR')).toBeGreaterThan(front.order.indexOf('body'))
  })

  it('facing right slides the face right, narrows the far eye, and puts the far arm behind the body', () => {
    const front = at(0)
    const right = at(1)
    for (const slot of ['eyeL', 'eyeR', 'mouth']) expect(right.x(slot), slot).toBeGreaterThan(front.x(slot) + 15)
    // The far eye (the one already on the right) narrows; the near one keeps its width.
    expect(right.sx('eyeR')).toBeLessThan(front.sx('eyeR') * 0.85)
    expect(right.sx('eyeL')).toBeCloseTo(front.sx('eyeL'), 6)
    // The arms close in, the near one in front of the body and the far one behind it.
    expect(right.x('armR')).toBeLessThan(front.x('armR'))
    expect(right.order.indexOf('armR')).toBeLessThan(right.order.indexOf('body'))
    expect(right.order.indexOf('armL')).toBeGreaterThan(right.order.indexOf('body'))
    // The tail swings out behind, on the left.
    expect(right.x('tail')).toBeLessThan(-30)
    expect(right.items.map((i) => i.z)).toEqual([...right.items.map((i) => i.z)].sort((a, b) => a - b))
  })

  it('facing left is the mirror of facing right', () => {
    const right = at(1)
    const left = at(-1)
    expect(left.x('eyeL')).toBeCloseTo(-right.x('eyeR'), 6)
    expect(left.x('eyeR')).toBeCloseTo(-right.x('eyeL'), 6)
    expect(left.x('mouth')).toBeCloseTo(-right.x('mouth'), 6)
    expect(left.x('tail')).toBeCloseTo(-right.x('tail'), 6)
    expect(left.wide('tail')).toBeCloseTo(-right.wide('tail'), 6)
    expect(Math.abs(right.wide('tail'))).toBeGreaterThan(0.3)
    expect(left.order.indexOf('armL')).toBeLessThan(left.order.indexOf('body'))
    for (const [l, r] of [['earL', 'earR'], ['legL', 'legR'], ['armL', 'armR']] as const) {
      expect(left.x(l), l).toBeCloseTo(-right.x(r), 6)
      expect(left.x(r), r).toBeCloseTo(-right.x(l), 6)
    }
    expect(left.sx('eyeL')).toBeCloseTo(right.sx('eyeR'), 6)
  })

  it('the turn is smooth: no part jumps between two near angles', () => {
    for (let yaw = -1; yaw < 1; yaw += 0.05) {
      const a = at(yaw)
      const b = at(yaw + 0.05)
      for (const slot of ['head', 'eyeL', 'eyeR', 'mouth', 'armL', 'armR', 'earL', 'earR', 'legL', 'legR', 'scarf', 'tail']) expect(Math.abs(a.x(slot) - b.x(slot)), `${slot} at ${yaw}`).toBeLessThan(5)
      // Width as a share of the part's full width (every part is drawn at 1 / GUIDE_TEXELS).
      for (const slot of ['eyeL', 'eyeR', 'mouth', 'tail']) expect(Math.abs(a.wide(slot) - b.wide(slot)) * GUIDE_TEXELS, `${slot} width at ${yaw}`).toBeLessThan(0.16)
    }
  })

  it('facing the viewer, or nearly, keeps both arms in front; a yaw past the ends is held at the ends', () => {
    for (const yaw of [0, 1e-9, -1e-9, 0.1, -0.1]) {
      const a = at(yaw)
      expect(a.order.indexOf('armL'), `armL at ${yaw}`).toBeGreaterThan(a.order.indexOf('body'))
      expect(a.order.indexOf('armR'), `armR at ${yaw}`).toBeGreaterThan(a.order.indexOf('body'))
    }
    expect(at(3).items).toEqual(at(1).items)
    expect(at(-3).items).toEqual(at(-1).items)
  })

  it('the far eye stays inside the head: its outer rim is at least 8 px from the edge at a full turn', () => {
    const right = at(1)
    const headHalf = (284 * right.sx('head')) / 2 // head.png is 284 px wide
    const eyeHalf = (36 * right.sx('eyeR')) / 2 // eye_open.png is 36 px wide
    expect(right.x('eyeR') + eyeHalf).toBeLessThan(right.x('head') + headHalf - 8)
    // The mouth stays between the eyes.
    expect(right.x('mouth')).toBeGreaterThan(right.x('eyeL'))
    expect(right.x('mouth')).toBeLessThan(right.x('eyeR'))
    // The antennae slide the other way from the face, the scarf a little with it.
    const front = at(0)
    expect(right.x('earL') - right.x('head')).toBeLessThan(front.x('earL') - front.x('head'))
    expect(right.x('scarf')).toBeGreaterThan(front.x('scarf') + 5)
  })

  it('a skin whose art cannot turn stays as drawn whatever the yaw (the fox has a painted nose)', () => {
    expect(new Puppet(rig, 'lantern').turns).toBe(true)
    expect(new Puppet(rig, 'bramble').turns).toBe(false)
    const a = at(0, 'bramble')
    const b = at(1, 'bramble')
    for (const slot of a.order) expect(b.x(slot), slot).toBeCloseTo(a.x(slot), 6)
    expect(a.x('eyeL')).toBeCloseTo(-a.x('eyeR'), 6)
    // His tail sits where it is drawn, out to the side, at its full width: bone at -50 as before the turn, plus the art's own 16.
    expect(a.x('tail')).toBeCloseTo(-50 + 16, 2)
    expect(Math.abs(a.wide('tail'))).toBeGreaterThan(0.3)
    expect(b.order).toEqual(a.order)
  })

  it('a rig with no turn section ignores yaw, and an unknown bone or skin in one is rejected', () => {
    const plain = new Puppet(parseRig(tiny()), 'a')
    const before = plain.draw()
    plain.yaw = 1
    expect(plain.draw()).toEqual(before)
    expect(() => parseRig(tiny({ turn: { angle: 30, bones: { leg: {} } } }))).toThrow(/unknown bone "leg"/)
    expect(() => parseRig(tiny({ turn: { angle: 30, skins: ['b'], bones: {} } }))).toThrow(/unknown skin "b"/)
  })
})
