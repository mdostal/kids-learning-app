import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LANTERN_ASSETS } from '../../src/core/lantern/assets'
import { HOME_GUIDE_SCALE } from '../../src/core/lantern/homeMap'
import { PAINTED_PLACES } from '../../src/core/lantern/places'
import { CAST_SKINS, GUIDE_TEXELS, roundCreature } from '../../src/lantern/rig'
import { decompose } from '../../src/puppet/math'
import { Puppet } from '../../src/puppet/puppet'
import { parseRig } from '../../src/puppet/schema'

/**
 * PANT-2038 (playtest check C4): the guide is drawn from pictures stored at the size they are shown,
 * so on a 2x screen no part is ever stretched (blurry) or shrunk so far it breaks up (the old eyes).
 */
const ROOT = join(__dirname, '../../public/assets/lantern')
const SCREEN = 2
const rig = parseRig(roundCreature)
const fileOf = new Map(LANTERN_ASSETS.map((a) => [a.key, a.file]))

/** Width and height from a PNG's header. */
function pngSize(file: string): { w: number; h: number } {
  const b = readFileSync(join(ROOT, file))
  expect(b.toString('ascii', 12, 16), file).toBe('IHDR')
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}

/** The largest size the guide is drawn at in the app (the view tools' zoom is a grown-up test panel, left out). */
const LARGEST = Math.max(HOME_GUIDE_SCALE, ...PAINTED_PLACES.map((p) => p.guideScale[1]))

/** How far a part's matrix stretches it at most, in any direction (its larger singular value). */
function stretch(m: readonly number[]): number {
  const [a, b, c, d] = m
  const p = (a * a + b * b + c * c + d * d) / 2
  const q = Math.hypot((a * a + b * b - c * c - d * d) / 2, a * c + b * d)
  return Math.sqrt(p + q)
}

/** The biggest each picture gets, over every looping clip with every action on top, and every way the guide faces. */
function largestPartScales(skin: string): Map<string, number> {
  const loops = Object.entries(rig.clips).filter(([, c]) => c.loop).map(([id]) => id)
  const actions = [null, ...Object.entries(rig.clips).filter(([, c]) => !c.loop).map(([id]) => id)]
  const most = new Map<string, number>()
  for (const base of loops) {
    for (const action of actions) {
      for (const yaw of [-1, -0.5, 0, 0.5, 1]) {
        const p = new Puppet(rig, skin, { seed: 1 })
        p.yaw = yaw
        p.setBase(base, 0)
        if (action) p.play(action, 0)
        for (let t = 0; t < 3; t += 0.04) {
          p.update(0.04, { vx: 0, ax: 0, held: false })
          for (const item of p.draw()) most.set(item.texture, Math.max(most.get(item.texture) ?? 0, stretch(item.m)))
        }
      }
    }
  }
  return most
}

describe('the guide is drawn from pictures the size it is shown (PANT-2038)', () => {
  it('every attachment is drawn at 1 / GUIDE_TEXELS', () => {
    for (const skin of CAST_SKINS) {
      for (const [slot, a] of Object.entries(roundCreature.skins[skin] ?? {})) {
        if (!a) continue
        const { sx, sy } = a as { sx: number; sy: number }
        expect(Math.abs(sx), `${skin}.${slot}`).toBeCloseTo(1 / GUIDE_TEXELS, 6)
        expect(Math.abs(sy), `${skin}.${slot}`).toBeCloseTo(1 / GUIDE_TEXELS, 6)
      }
    }
  })

  it('at its largest, in any pose, no part is stretched past one picture pixel per screen pixel on a 2x screen', () => {
    for (const skin of CAST_SKINS) {
      for (const [texture, scale] of largestPartScales(skin)) {
        expect(scale * LARGEST * SCREEN, `${skin}: ${texture}`).toBeLessThanOrEqual(1)
      }
    }
    // Walks every pose of every skin: about 5 s on a busy machine, right at vitest's default limit.
  }, 30_000)

  it('on the home map no part is shrunk more than 2x on a 2x screen (more breaks up without mipmaps)', () => {
    for (const skin of CAST_SKINS) {
      for (const [slot, a] of Object.entries(roundCreature.skins[skin] ?? {})) {
        if (!a) continue
        const { sy } = a as { sy: number }
        expect(Math.abs(sy) * HOME_GUIDE_SCALE * SCREEN, `${skin}.${slot}`).toBeGreaterThanOrEqual(0.5)
      }
    }
  })

  it('all five eye pictures are one size, so a blink changes the shape and never the place', () => {
    const eyes = ['open', 'half', 'closed', 'happy', 'wide'].map((s) => pngSize(fileOf.get(`face3d.eye_${s}`)!))
    for (const e of eyes) expect(e).toEqual(eyes[0])
    const skin = roundCreature.skins.lantern as Record<string, { y?: number } | null>
    const ys = ['open', 'half', 'closed', 'happy', 'wide'].map((s) => skin[`eye.${s}`]?.y)
    for (const y of ys) expect(y).toBe(ys[0])
  })

  it('the eyes are the model sheet size: about 0.13 of the head wide, set about 0.31 of it apart', () => {
    const head = pngSize(fileOf.get('lantern.head')!).w / GUIDE_TEXELS
    const eye = pngSize(fileOf.get('face3d.eye_open')!).h / GUIDE_TEXELS
    // The picture has a little room round the bead (the bead is 0.77 of its height).
    expect((eye * 0.77) / head).toBeGreaterThan(0.11)
    expect((eye * 0.77) / head).toBeLessThan(0.15)
    const p = new Puppet(rig, 'lantern', { seed: 1 })
    p.yaw = 0
    const x = (slot: string) => decompose(p.draw().find((i) => i.slot === slot)!.m).x
    expect(Math.abs(x('eyeL') - x('eyeR')) / head).toBeCloseTo(0.31, 1)
  })
})
