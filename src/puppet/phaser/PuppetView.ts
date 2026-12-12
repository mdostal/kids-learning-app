/**
 * Phaser adapter for a Puppet: one Image per slot inside a Container, plus a
 * generous invisible hit zone so small fingers can pick the character up.
 *
 * Supports both Full 3D Close-Up View and Isometric 3D Map View:
 *   - walkBounds: per-view walkable area (expanded in isometric map view)
 *   - perspectiveScale: optional depth-based scaling as character walks up/down trails
 *   - walkTo(x, y, onArrive): walks smoothly and fires onArrive when reaching a landmark
 *   - setSkin(skin): hot-swaps character skin on the shared skeleton seamlessly
 */
import Phaser from 'phaser'
import { decompose } from '../math'
import type { Puppet } from '../puppet'

type State = 'ground' | 'walking' | 'held' | 'flying' | 'falling'

export interface WalkBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
  /** Optional perspective scale range [scaleAtMinY, scaleAtMaxY]. */
  scaleRange?: readonly [number, number]
}

const GRAVITY = 2600
const WALK_SPEED = 245
const FOLLOW = 1 / 16
const HIT_W = 190
const HIT_H = 260
/** How far round the body stays turned while standing (1 is the full walking turn): it half looks at the child. */
const YAW_STANDING = 0.5
/** How fast the body turns (1/s): a full turn about takes a third of a second. */
const YAW_RATE = 9

const DEFAULT_BOUNDS: WalkBounds = { minX: 110, maxX: 1170, minY: 520, maxY: 725, scaleRange: [0.92, 1.04] }

export class PuppetView extends Phaser.GameObjects.Container {
  readonly puppet: Puppet
  readonly zone: Phaser.GameObjects.Zone
  groundY: number
  facing: 1 | -1 = 1
  walkBounds: WalkBounds = DEFAULT_BOUNDS
  private readonly shadow: Phaser.GameObjects.Ellipse
  private readonly rigLayer: Phaser.GameObjects.Container
  private readonly images = new Map<string, Phaser.GameObjects.Image>()
  private mode: State = 'ground'
  private target = new Phaser.Math.Vector2()
  private walkTarget: Phaser.Math.Vector2 | null = null
  private onArriveCb: (() => void) | null = null
  private vel = new Phaser.Math.Vector2()
  private accX = 0
  private prevX: number
  private prevVx = 0
  private downAt = 0
  /** The ground line where the puppet was picked up. */
  private heldFrom = 0
  /** Held in its first pose (freeze): tick does nothing. */
  private frozen = false
  /** How sideways the current walk is: 0 straight up or down the map, 1 straight across. */
  private sideways = 1

  /** Lift off when dragged (rather than be carried) and, released, glide down to a landing point. */
  flyOnDrag = false
  private glide: Phaser.Math.Vector2 | null = null
  private onLandCb: (() => void) | null = null

  constructor(scene: Phaser.Scene, x: number, y: number, puppet: Puppet, opts?: { interactive?: boolean; bounds?: WalkBounds; flyOnDrag?: boolean; shadow?: boolean }) {
    super(scene, x, y)
    this.puppet = puppet
    this.groundY = y
    this.prevX = x
    if (opts?.bounds) this.walkBounds = opts.bounds
    if (opts?.flyOnDrag) this.flyOnDrag = true
    if (puppet.turns) puppet.yaw = YAW_STANDING
    puppet.setBase('idle')

    this.shadow = scene.add.ellipse(0, 6, 128, 30, 0x1e3550, 0.24)
    this.rigLayer = scene.add.container(0, 0)
    if (opts?.shadow === false) this.shadow.setVisible(false)
    this.add([this.shadow, this.rigLayer])
    scene.add.existing(this)

    this.zone = scene.add.zone(x, y - HIT_H / 2 + 10, HIT_W, HIT_H)
    if (opts?.interactive !== false) {
      this.zone.setInteractive({ draggable: true, useHandCursor: true })
      this.zone.on('dragstart', () => this.pickUp())
      // The zone is dragged by its middle; the feet are half a (scaled) zone below that.
      this.zone.on('drag', (_p: Phaser.Input.Pointer, dx: number, dy: number) => this.target.set(dx, dy + (HIT_H / 2 - 10) * (this.scaleY || 1)))
      this.zone.on('dragend', () => this.drop())
      this.zone.on('pointerdown', () => (this.downAt = this.puppet.time))
      this.zone.on('pointerup', () => {
        if ((this.mode === 'ground' || this.mode === 'walking') && this.puppet.time - this.downAt < 0.25) this.tap()
      })
    } else {
      this.zone.setInteractive({ useHandCursor: true })
      this.zone.on('pointerup', () => this.puppet.play('wave'))
    }
    this.applyPerspectiveScale()
    this.redraw()
  }

  /** True while the puppet is held, flying or falling (it cannot walk until it lands). */
  get airborne(): boolean {
    return this.mode === 'held' || this.mode === 'flying' || this.mode === 'falling'
  }

  /**
   * Hold the puppet in its first pose, turned `yaw` (0 = to the viewer), so a screenshot of it can
   * be compared pixel for pixel with the test bed's (PANT-2038, scripts/guide-check.mjs).
   */
  freeze(yaw = 0): void {
    this.frozen = true
    this.stopWalk()
    this.facing = 1
    this.puppet.yaw = this.puppet.turns ? yaw : 0
    this.rigLayer.scaleX = 1
    this.redraw()
  }

  /** The world box round the shown parts in `slots` (every part when empty), or null when none is shown. */
  partBounds(slots: readonly string[] = []): Phaser.Geom.Rectangle | null {
    let box: Phaser.Geom.Rectangle | null = null
    for (const [slot, img] of this.images) {
      if (!img.visible || (slots.length > 0 && !slots.includes(slot))) continue
      const b = img.getBounds()
      box = box ? Phaser.Geom.Rectangle.Union(box, b, box) : b
    }
    return box
  }

  /** Switch to another character skin on the shared skeleton. */
  setSkin(skin: string): void {
    this.puppet.setSkin(skin)
    // Keep looking the same way: a turning skin by its yaw, a flat one by the flipped layer.
    this.puppet.yaw = this.puppet.turns ? this.facing * YAW_STANDING : 0
    this.rigLayer.scaleX = this.puppet.turns ? 1 : this.facing
    this.puppet.play('cheer')
    this.redraw()
  }

  /** Update walk bounds and teleport smoothly when toggling Map / Close-Up view. */
  placeInView(x: number, y: number, bounds: WalkBounds): void {
    this.stopWalk()
    this.walkBounds = bounds
    this.mode = 'ground'
    this.glide = null
    this.groundY = y
    this.prevX = x
    this.prevVx = 0
    this.accX = 0
    this.setPosition(x, y)
    this.setDepth(this.y)
    this.applyPerspectiveScale()
    this.syncHitZone()
  }

  /** Walk smoothly across the ground to (x, y) and optionally invoke onArrive. */
  walkTo(x: number, y = this.groundY, onArrive?: () => void): void {
    if (this.mode === 'held' || this.mode === 'flying' || this.mode === 'falling') return
    const tx = Phaser.Math.Clamp(x, this.walkBounds.minX, this.walkBounds.maxX)
    const ty = Phaser.Math.Clamp(y, this.walkBounds.minY, this.walkBounds.maxY)
    if (Math.hypot(tx - this.x, ty - this.y) < 14) {
      this.stopWalk()
      onArrive?.()
      return
    }
    this.walkTarget = new Phaser.Math.Vector2(tx, ty)
    this.onArriveCb = onArrive ?? null
    this.mode = 'walking'
    this.puppet.setBase('walk', 0.14)
  }

  /** Stop walking immediately and return to idle. */
  stopWalk(): void {
    this.walkTarget = null
    this.onArriveCb = null
    if (this.mode === 'walking') {
      this.mode = 'ground'
      this.puppet.setBase('idle', 0.16)
    }
  }

  /** Drive velocity directly (e.g. keyboard arrows / WASD). */
  moveByInput(dx: number, dy: number, dt: number): void {
    if (this.mode === 'held' || this.mode === 'flying' || this.mode === 'falling') return
    if (dx === 0 && dy === 0) {
      if (this.mode === 'walking' && !this.walkTarget) {
        this.mode = 'ground'
        this.puppet.setBase('idle', 0.16)
      }
      return
    }
    this.walkTarget = null
    this.onArriveCb = null
    this.mode = 'walking'
    this.puppet.setBase('walk', 0.14)
    const len = Math.hypot(dx, dy) || 1
    const nx = Phaser.Math.Clamp(this.x + (dx / len) * WALK_SPEED * dt, this.walkBounds.minX, this.walkBounds.maxX)
    const ny = Phaser.Math.Clamp(this.y + (dy / len) * (WALK_SPEED * 0.72) * dt, this.walkBounds.minY, this.walkBounds.maxY)
    if (Math.abs(dx) > 0.01) this.facing = dx < 0 ? -1 : 1
    this.groundY = ny
    this.setPosition(nx, ny)
    this.setDepth(this.y)
  }

  tap(): void {
    this.stopWalk()
    this.puppet.play('cheer')
  }

  private pickUp(): void {
    this.walkTarget = null
    this.onArriveCb = null
    this.mode = 'held'
    this.heldFrom = this.groundY
    this.target.set(this.x, this.y)
    // Lifted to fly (or picked up to be carried, in the places).
    this.puppet.setBase(this.flyOnDrag ? 'fly' : 'held', 0.12)
    this.setDepth(10_000)
  }

  private drop(): void {
    if (this.flyOnDrag) {
      // Released mid-flight: the scene names the landing point; until then it glides toward the ground it left.
      this.mode = 'flying'
      this.glide = new Phaser.Math.Vector2(this.x, this.heldFrom)
      this.onLandCb = null
      this.puppet.setBase('fly', 0.3)
    } else {
      this.mode = 'falling'
      this.puppet.setBase('idle', 0.3)
    }
  }

  /** While flying (flyOnDrag): glide gently down to (x, y) and land there. */
  flyTo(x: number, y: number, onLand?: () => void): void {
    if (this.mode !== 'flying' && this.mode !== 'held') return
    if (this.mode === 'held') this.drop()
    this.glide = new Phaser.Math.Vector2(Phaser.Math.Clamp(x, this.walkBounds.minX, this.walkBounds.maxX), Phaser.Math.Clamp(y, this.walkBounds.minY, this.walkBounds.maxY))
    this.onLandCb = onLand ?? null
  }

  private applyPerspectiveScale(): void {
    const range = this.walkBounds.scaleRange
    if (!range) {
      this.setScale(1)
      return
    }
    const span = Math.max(1, this.walkBounds.maxY - this.walkBounds.minY)
    const t = Phaser.Math.Clamp((this.groundY - this.walkBounds.minY) / span, 0, 1)
    const s = Phaser.Math.Linear(range[0], range[1], t)
    this.setScale(s)
  }

  private syncHitZone(): void {
    const s = this.scaleX || 1
    this.zone.setSize(HIT_W * s, HIT_H * s)
    this.zone.setPosition(this.x, this.y - (HIT_H * s) / 2 + 10 * s)
  }

  /** Advance physics + animation by dt seconds and redraw. */
  tick(dt: number): void {
    if (this.frozen) return
    if (this.mode === 'held') {
      const k = 1 - Math.exp(-dt / FOLLOW)
      if (this.flyOnDrag) {
        // It has lifted off: it flies wherever the finger goes, across the map, off the ground.
        const tx = Phaser.Math.Clamp(this.target.x, this.walkBounds.minX, this.walkBounds.maxX)
        const ty = Phaser.Math.Clamp(this.target.y, this.walkBounds.minY, this.walkBounds.maxY)
        const nx = this.x + (tx - this.x) * k
        const ny = this.y + (ty - this.y) * k
        this.vel.set((nx - this.x) / Math.max(dt, 1e-4), (ny - this.y) / Math.max(dt, 1e-4))
        this.setPosition(nx, ny)
      } else {
        // Carried down the screen, the ground comes along, so the puppet can be set down nearer the
        // viewer. Carried above where it was picked up, it hangs in the air and falls back there.
        const ground = Phaser.Math.Clamp(this.target.y, this.heldFrom, Math.max(this.heldFrom, this.walkBounds.maxY))
        this.groundY += (ground - this.groundY) * k
        const nx = this.x + (this.target.x - this.x) * k
        const ny = Math.min(this.groundY, this.y + (this.target.y - this.y) * k)
        this.vel.set((nx - this.x) / Math.max(dt, 1e-4), (ny - this.y) / Math.max(dt, 1e-4))
        this.setPosition(nx, ny)
      }
    } else if (this.mode === 'flying') {
      // Released: a slow, easing glide down to the landing point, then a gentle touchdown.
      const g = this.glide ?? new Phaser.Math.Vector2(this.x, this.heldFrom)
      const dx = g.x - this.x
      const dy = g.y - this.y
      const d = Math.hypot(dx, dy)
      const speed = Math.min(760, Math.max(50, d * 2.6))
      const step = speed * dt
      if (d <= Math.max(step, 5)) {
        this.vel.set(0, 0)
        this.setPosition(g.x, g.y)
        this.groundY = g.y
        this.glide = null
        this.mode = 'ground'
        this.setDepth(this.y)
        this.puppet.setBase('idle', 0.25)
        this.puppet.play('land')
        const landed = this.onLandCb
        this.onLandCb = null
        landed?.()
      } else {
        const nx = this.x + (dx / d) * step
        const ny = this.y + (dy / d) * step
        this.vel.set((nx - this.x) / Math.max(dt, 1e-4), (ny - this.y) / Math.max(dt, 1e-4))
        this.setPosition(nx, ny)
      }
    } else if (this.mode === 'falling') {
      this.vel.y += GRAVITY * dt
      this.vel.x *= Math.exp(-dt * 3)
      const nx = Phaser.Math.Clamp(this.x + this.vel.x * dt, this.walkBounds.minX, this.walkBounds.maxX)
      const ny = this.y + this.vel.y * dt
      if (ny >= this.groundY) {
        this.setPosition(nx, this.groundY)
        this.puppet.impact(this.vel.y)
        this.puppet.play('land')
        this.vel.set(0, 0)
        this.mode = 'ground'
        this.setDepth(this.y)
      } else {
        this.setPosition(nx, ny)
      }
    } else if (this.mode === 'walking' && this.walkTarget) {
      const dx = this.walkTarget.x - this.x
      const dy = this.walkTarget.y - this.y
      const dist = Math.hypot(dx, dy)
      const step = WALK_SPEED * dt
      if (Math.abs(dx) > 4) this.facing = dx < 0 ? -1 : 1
      this.sideways = dist > 0 ? Math.abs(dx) / dist : 0
      if (dist <= step) {
        const arrive = this.onArriveCb
        this.setPosition(this.walkTarget.x, this.walkTarget.y)
        this.groundY = this.walkTarget.y
        this.setDepth(this.y)
        this.stopWalk()
        arrive?.()
      } else {
        const nx = this.x + (dx / dist) * step
        const ny = this.y + (dy / dist) * step
        this.setPosition(nx, ny)
        this.groundY = ny
        this.setDepth(this.y)
      }
    }

    this.applyPerspectiveScale()

    // Soft contact shadow shrinks & fades naturally when lifted above ground
    const s = this.scaleY || 1
    const lift = Math.max(0, (this.groundY - this.y) / s)
    const shadowScale = Phaser.Math.Clamp(1 - lift / 360, 0.35, 1)
    this.shadow.setPosition(0, 6 + lift).setScale(shadowScale).setAlpha(0.24 * shadowScale)

    if (this.puppet.turns) {
      // Turn the body round: all the way when walking, part way when standing, to the child when lifted.
      // Walking up or down the map it keeps half looking at the child; the more sideways the walk, the further it turns.
      const turned = this.mode === 'walking' ? Math.max(YAW_STANDING, this.sideways) : this.airborne ? 0 : YAW_STANDING
      const want = this.facing * turned
      this.puppet.yaw += (want - this.puppet.yaw) * Math.min(1, dt * YAW_RATE)
      if (Math.abs(want - this.puppet.yaw) < 0.01) this.puppet.yaw = want
      this.rigLayer.scaleX = 1
    } else {
      // Art with no turn: flip the layer to face the walking direction.
      this.rigLayer.scaleX += (this.facing - this.rigLayer.scaleX) * Math.min(1, dt * 16)
    }

    // Smoothed horizontal acceleration drives springs (lantern antennae, ears, tail, dangling limbs)
    const vx = (this.x - this.prevX) / Math.max(dt, 1e-4)
    this.accX += ((vx - this.prevVx) / Math.max(dt, 1e-4) - this.accX) * Math.min(1, dt * 20)
    this.prevVx = vx
    this.prevX = this.x
    const dir = this.rigLayer.scaleX < 0 ? -1 : 1
    this.puppet.update(dt, { vx: vx * dir, ax: this.accX * dir, held: this.mode === 'held' || this.mode === 'flying' })
    this.syncHitZone()
    this.redraw()
  }

  private redraw(): void {
    const items = this.puppet.draw()
    const shown = new Set<string>()
    let orderChanged = false
    for (const item of items) {
      shown.add(item.slot)
      let img = this.images.get(item.slot)
      if (!img) {
        img = this.scene.add.image(0, 0, item.texture).setOrigin(item.ox, item.oy)
        img.setData('z', item.z)
        this.images.set(item.slot, img)
        this.rigLayer.add(img)
        orderChanged = true
      } else if (img.texture.key !== item.texture) {
        img.setTexture(item.texture)
      }
      if (img.getData('z') !== item.z) {
        // A part passed to the other side of the body.
        img.setData('z', item.z)
        orderChanged = true
      }
      img.setVisible(true)
      const d = decompose(item.m)
      img.setPosition(d.x, d.y).setRotation(d.rot * Phaser.Math.DEG_TO_RAD).setScale(d.sx, d.sy).setOrigin(item.ox, item.oy)
    }
    if (orderChanged) {
      const sorted = [...this.images.values()].sort((a, b) => (a.getData('z') as number) - (b.getData('z') as number))
      this.rigLayer.removeAll(false)
      this.rigLayer.add(sorted)
    }
    for (const [slot, img] of this.images) {
      if (!shown.has(slot)) img.setVisible(false)
    }
  }
}
