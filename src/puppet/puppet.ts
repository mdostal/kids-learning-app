/**
 * Puppet runtime: rig + skin + time -> a draw list. Renderer-agnostic and
 * deterministic for a given sequence of update() calls, so the game (Phaser)
 * and a video renderer (canvas, flayr) can share it.
 *
 * Layers, bottom to top:
 *   base clip     looping (idle, held)
 *   action clips  one-shots (wave, cheer, land) that fade in, play, fade out
 *   springs       secondary motion from how the puppet is being moved
 *   lean/squash   whole-body response to speed and landings (root bone)
 *   face          blink (seeded) and speech visemes override eye/mouth slots
 */
import { clipTime, sampleClip, sampleSlot } from './clip'
import { identity, mul, trs, type Mat } from './math'
import { blinkTimes, eyeAt, stepSpring, visemeAt, visemeTrack, type SpringState } from './motion'
import type { Attachment, Bone, Rig, Slot, Viseme, WordTiming } from './schema'

export interface DrawItem {
  slot: string
  texture: string
  /** Attachment-to-puppet-space matrix (puppet origin = root bone parent space). */
  m: Mat
  ox: number
  oy: number
  z: number
}

export interface MotionInput {
  /** Horizontal velocity (px/s) and acceleration (px/s^2) of the puppet in the world. */
  vx: number
  ax: number
  held: boolean
}

export interface PuppetOptions {
  seed?: number
  /** Body lean into horizontal speed: degrees per (px/s). */
  leanPerSpeed?: number
  leanLimit?: number
}

interface Layer {
  clip: string
  start: number
  weight: number
  fade: number
  /** When a one-shot ends (start + duration); undefined for loops. */
  end?: number
}

const BLINK_WINDOW = 600
/** A trailing part (a tail) is at its full width once the body is this share of the way round: 1 / TRAIL_SWING. */
const TRAIL_SWING = 2.5
/** How far past the side (art px toward the back) a part must be before it is drawn behind the body. */
const FAR_MARGIN = 6

export class Puppet {
  readonly rig: Rig
  skin: string
  time = 0
  private readonly order: Bone[]
  private readonly slots: Slot[]
  private base: Layer | null = null
  private actions: Layer[] = []
  private readonly springs = new Map<string, SpringState>()
  private lean: SpringState = { angle: 0, vel: 0 }
  private squash: SpringState = { angle: 0, vel: 0 }
  private readonly blinks: number[]
  private speech: { track: [number, Viseme][]; start: number; end: number } | null = null
  private readonly leanPerSpeed: number
  private readonly leanLimit: number
  /**
   * Which way the body is turned: -1 fully left, 0 facing the viewer, 1 fully
   * right. Only a rig with a `turn` section moves with it.
   */
  yaw = 0
  /** Outfit pictures drawn in a slot instead of the skin's own attachment (PANT-2145). */
  private readonly covers = new Map<string, Attachment>()

  /** True when this rig and skin turn like a round body; otherwise the art is one fixed view. */
  get turns(): boolean {
    const t = this.rig.turn
    return t !== undefined && (t.skins === undefined || t.skins.includes(this.skin))
  }

  constructor(rig: Rig, skin: string, opts: PuppetOptions = {}) {
    if (!rig.skins[skin]) throw new Error(`unknown skin "${skin}"`)
    this.rig = rig
    this.skin = skin
    this.order = parentFirst(rig.bones)
    this.slots = [...rig.slots].sort((a, b) => a.z - b.z)
    this.blinks = rig.blink ? blinkTimes(opts.seed ?? 1, rig.blink.every, BLINK_WINDOW) : []
    this.leanPerSpeed = opts.leanPerSpeed ?? 0.012
    this.leanLimit = opts.leanLimit ?? 14
    for (const s of rig.springs) this.springs.set(s.bone, { angle: 0, vel: 0 })
  }

  /** Switch to another skin on the same rig without resetting clips or springs. */
  setSkin(skin: string): void {
    if (!this.rig.skins[skin]) throw new Error(`unknown skin "${skin}"`)
    this.skin = skin
  }

  /** Show an outfit picture in a slot, or clear it so the skin's attachment shows again. */
  setCover(slot: string, attachment: Attachment | null): void {
    if (attachment) this.covers.set(slot, attachment)
    else this.covers.delete(slot)
  }

  /** Set the looping base clip (idle, walk, held...). Cross-fades over `fade` seconds. */
  setBase(clip: string, fade = 0.2): void {
    this.requireClip(clip)
    if (this.base?.clip === clip) return
    // the old base keeps playing while it fades out, so the change never snaps through the setup pose
    if (this.base) this.actions.unshift({ ...this.base, fade, end: this.time + fade, start: this.base.start })
    this.base = { clip, start: this.time, weight: 1, fade }
  }

  /** Play a one-shot (or looping) action clip on top of the base. */
  play(clip: string, fade = 0.12): void {
    const c = this.requireClip(clip)
    this.actions = this.actions.filter((a) => a.clip !== clip)
    this.actions.push({ clip, start: this.time, weight: 1, fade, end: c.loop ? undefined : this.time + c.duration })
  }

  stop(clip: string): void {
    this.actions = this.actions.filter((a) => a.clip !== clip)
  }

  isPlaying(clip: string): boolean {
    return this.actions.some((a) => a.clip === clip)
  }

  /** Lip-sync these word timings, starting now (times relative to now). */
  say(words: readonly WordTiming[]): void {
    const track = visemeTrack(words)
    const end = words.reduce((m, w) => Math.max(m, w.t1), 0)
    this.speech = { track, start: this.time, end: this.time + end }
  }

  get speaking(): boolean {
    return this.speech !== null && this.time < this.speech.end
  }

  /** Newest active non-base one-shot action clip (cheer, wave, land, shiver...), or null. */
  get currentAction(): { clip: string; elapsed: number } | null {
    for (let i = this.actions.length - 1; i >= 0; i--) {
      const a = this.actions[i]!
      if (a.clip === this.base?.clip) continue
      return { clip: a.clip, elapsed: Math.max(0, this.time - a.start) }
    }
    return null
  }

  /** True when the seeded blink schedule currently closes the eyes. */
  get blinking(): boolean {
    const b = this.rig.blink
    if (!b) return false
    const state = eyeAt(this.time, this.blinks, b.length)
    return state === 'closed' || state === 'half'
  }

  /** Active outfit cover on a slot (e.g. 'hat'), if worn. */
  coverOf(slot: string): Attachment | null {
    return this.covers.get(slot) ?? null
  }

  /** A landing or bump: speed in px/s turns into a squash that springs back. */
  impact(speed: number): void {
    this.squash.vel += Math.min(9, Math.abs(speed) / 220)
  }

  update(dt: number, motion: MotionInput): void {
    this.time += dt
    this.actions = this.actions.filter((a) => a.end === undefined || this.time < a.end)
    if (this.speech && this.time >= this.speech.end) this.speech = null

    for (const s of this.rig.springs) {
      const gain = motion.held ? s.heldGain : 1
      const drive = s.inertia * motion.ax * gain
      this.springs.set(s.bone, stepSpring(this.springs.get(s.bone)!, s, drive, dt))
    }
    const leanTarget = clamp(motion.vx * this.leanPerSpeed, -this.leanLimit, this.leanLimit)
    this.lean = stepSpring(this.lean, { stiffness: 140, damping: 16, limit: 40 }, 140 * leanTarget, dt)
    this.squash = stepSpring(this.squash, { stiffness: 260, damping: 14, limit: 0.45 }, 0, dt)
  }

  /** The draw list for the current time, back to front. */
  draw(): DrawItem[] {
    const offsets = this.boneOffsets()
    const world = new Map<string, Mat>()
    const turn = this.rig.turn
    const turning = this.turns
    const full = turn ? (turn.angle * Math.PI) / 180 : 0
    const yaw = turning ? clamp(this.yaw, -1, 1) : 0
    /** Bones that have turned to the far side of the body and are drawn behind it. */
    let far: Set<string> | null = null
    for (const b of this.order) {
      const o = offsets.get(b.id)
      let rot = b.rot + (o?.rot ?? 0) + (this.springs.get(b.id)?.angle ?? 0)
      let sx = b.sx * (o?.sx ?? 1)
      let sy = b.sy * (o?.sy ?? 1)
      if (b.parent === undefined) {
        rot += this.lean.angle
        sy *= 1 - this.squash.angle
        sx *= 1 + this.squash.angle * 0.6
      }
      let x = b.x
      const t = turn?.bones[b.id]
      if (t) {
        // The bone goes round its parent's middle like a point on a ball seen from the front.
        // A skin that does not turn keeps its trailing parts where a full turn puts them (the art is drawn that way).
        const theta = turning ? yaw * full : t.trails ? full : 0
        const cos = Math.cos(theta)
        const sin = Math.sin(theta)
        x = b.x * cos + t.depth * sin
        const toward = t.depth * cos - b.x * sin
        // A part goes behind only once it is clearly round the side, so a puppet facing the viewer keeps both arms in front.
        if (turning && t.farZ !== undefined && toward < -FAR_MARGIN) (far ??= new Set()).add(b.id)
        if (t.flatten > 0 && t.depth > 0) sx *= 1 - t.flatten * (1 - clamp(toward / t.depth, 0, 1))
        if (t.trails && turning) sx *= clamp(yaw * TRAIL_SWING, -1, 1)
      }
      const local = trs(x + (o?.x ?? 0), b.y + (o?.y ?? 0), rot, sx, sy)
      world.set(b.id, b.parent ? mul(world.get(b.parent)!, local) : mul(identity(), local))
    }
    const skin = this.rig.skins[this.skin]!
    const out: DrawItem[] = []
    for (const slot of this.slots) {
      const covered = this.covers.get(slot.id)
      const name = covered ? null : this.slotAttachment(slot)
      const a = covered ?? (name ? skin[name] : undefined)
      if (!a) continue
      const z = far?.has(slot.bone) ? turn!.bones[slot.bone]!.farZ! : slot.z
      out.push({ slot: slot.id, texture: a.texture, m: mul(world.get(slot.bone)!, trs(a.x, a.y, a.rot, a.sx, a.sy)), ox: a.ox, oy: a.oy, z })
    }
    // Back to front (Array.sort is stable, so parts that share a z keep the rig's order).
    if (far) out.sort((p, q) => p.z - q.z)
    return out
  }

  // ─── internals ────────────────────────────────────────────────────────────

  private requireClip(id: string) {
    const c = this.rig.clips[id]
    if (!c) throw new Error(`unknown clip "${id}"`)
    return c
  }

  private layers(): Layer[] {
    return this.base ? [this.base, ...this.actions] : [...this.actions]
  }

  private layerWeight(l: Layer): number {
    const fadeIn = l.fade > 0 ? Math.min(1, (this.time - l.start) / l.fade) : 1
    const fadeOut = l.end !== undefined && l.fade > 0 ? Math.min(1, (l.end - this.time) / l.fade) : 1
    return l.weight * Math.max(0, Math.min(fadeIn, fadeOut))
  }

  /** Blend every layer's channel values into one offset per bone (rot/x/y add; sx/sy multiply). */
  private boneOffsets(): Map<string, { rot: number; x: number; y: number; sx: number; sy: number }> {
    const out = new Map<string, { rot: number; x: number; y: number; sx: number; sy: number }>()
    for (const l of this.layers()) {
      const clip = this.rig.clips[l.clip]!
      const w = this.layerWeight(l)
      if (w <= 0) continue
      for (const [bone, ch] of sampleClip(clip, clipTime(clip, this.time - l.start))) {
        const o = out.get(bone) ?? { rot: 0, x: 0, y: 0, sx: 1, sy: 1 }
        o.rot += (ch.rot ?? 0) * w
        o.x += (ch.x ?? 0) * w
        o.y += (ch.y ?? 0) * w
        o.sx *= 1 + ((ch.sx ?? 1) - 1) * w
        o.sy *= 1 + ((ch.sy ?? 1) - 1) * w
        out.set(bone, o)
      }
    }
    return out
  }

  private slotAttachment(slot: Slot): string | null {
    const { mouth, blink } = this.rig
    if (mouth && slot.id === mouth.slot && this.speech) {
      return mouth.visemes[visemeAt(this.speech.track, this.time - this.speech.start)]
    }
    // the topmost layer with a key for this slot wins
    const layers = this.layers()
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i]!
      const keys = this.rig.clips[l.clip]!.slots[slot.id]
      if (!keys || this.layerWeight(l) < 0.5) continue
      const clip = this.rig.clips[l.clip]!
      const a = sampleSlot(keys, clipTime(clip, this.time - l.start))
      if (a !== undefined) return a
    }
    if (blink && blink.slots.includes(slot.id)) {
      const state = eyeAt(this.time % BLINK_WINDOW, this.blinks, blink.length)
      return state === 'open' ? (slot.attachment ?? blink.open) : blink[state]
    }
    return slot.attachment
  }
}

function parentFirst(bones: readonly Bone[]): Bone[] {
  const byId = new Map(bones.map((b) => [b.id, b]))
  const out: Bone[] = []
  const seen = new Set<string>()
  const visit = (b: Bone) => {
    if (seen.has(b.id)) return
    if (b.parent) visit(byId.get(b.parent)!)
    seen.add(b.id)
    out.push(b)
  }
  bones.forEach(visit)
  return out
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
