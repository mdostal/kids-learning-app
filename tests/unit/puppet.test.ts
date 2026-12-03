import { describe, expect, it } from 'vitest'
import { roundCreature, CAST_SKINS } from '../../src/lantern/rig'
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
