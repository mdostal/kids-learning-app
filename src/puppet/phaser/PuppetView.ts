import { dress } from '../../ui/runwayArt'
import type { Look } from '../../core/runway'

/**
 * Phaser adapter for a Puppet: one whole-body sprite inside a Container, plus a
 * generous invisible hit zone so small fingers can pick the character up.
 *
 * Supports both Full 3D Close-Up View and Isometric 3D Map View:
 *   - walkBounds: per-view walkable area (expanded in isometric map view)
 *   - perspectiveScale: optional depth-based scaling as character walks up/down trails
 *   - walkTo(x, y, onArrive): walks smoothly and fires onArrive when reaching a landmark
 *   - setSkin(skin): hot-swaps character skin on the shared skeleton seamlessly
 */
import Phaser from 'phaser'
import {
  PLUSH_CELL,
  PLUSH_SKINS,
  PLUSH_FRAME,
  PLUSH_OVER_HAT_ASSET,
  overHatFrame,
  plushHatAnchor,
  plushHatPlacement,
  plushLookOfKey,
  plushSpecFor,
  plushTextureKey,
  plushVariantForWorn,
  selectPlushPose,
  smoothWalkFrame,
  type PlushVariantName,
} from '../../core/lantern/plushSprites'
import { PUPPET_TOUCH } from '../../core/layout'
import { currentQualityTier } from '../../core/lantern/quality'
import { CLOSING_STEP_FRACTION, footForPlant, plantIndex, stepLean, stepPxFor, stridePhaseAt, WALK_SPEED } from '../../core/lantern/stride'
import { createCanvasTexture } from '../../scenes/canvasTexture'
import type { Puppet } from '../puppet'

let runwayId = 0

type State = 'ground' | 'walking' | 'held' | 'flying' | 'falling' | 'bouncing'

export interface WalkBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
  /** Optional perspective scale range [scaleAtMinY, scaleAtMaxY]. */
  scaleRange?: readonly [number, number]
}

const GRAVITY = 2600
const FOLLOW = 1 / 16
const HIT_W = PUPPET_TOUCH.width
const HIT_H = PUPPET_TOUCH.height
/** How far round the body stays turned while standing (1 is the full walking turn): it half looks at the child. */
const YAW_STANDING = 0.5
/** How fast the body turns (1/s): a full turn about takes a third of a second. */
const YAW_RATE = 9
/** Walk rate used for the step distance of skins without a plush spec (46 px per plant, as before). */
const DEFAULT_WALK_RATE = WALK_SPEED / (2 * 46)

const DEFAULT_BOUNDS: WalkBounds = { minX: 110, maxX: 1170, minY: 520, maxY: 725, scaleRange: [0.92, 1.04] }
const TEX_SOFT_SHADOW = 'puppet.shadow.soft'
const TEX_SOFT_GLOW = 'puppet.glow.soft'
/** A rider's soft contact shadow on the sled deck, under its seat (local px, before the puppet's scale). */
const SEAT_CONTACT_SHADOW = { w: 132, h: 20, alpha: 0.34 } as const

export function ensureSoftRadialTex(scene: Phaser.Scene, key: string, stops: readonly [number, string][]): void {
  if (scene.textures.exists(key)) return
  const tex = createCanvasTexture(scene, key, 128, 64)
  if (!tex) return
  const ctx = tex.getContext()
  ctx.save()
  ctx.translate(64, 32)
  ctx.scale(1, 0.5)
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 62)
  for (const [offset, color] of stops) g.addColorStop(offset, color)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, 62, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  tex.refresh()
}

export class PuppetView extends Phaser.GameObjects.Container {
  readonly puppet: Puppet
  readonly zone: Phaser.GameObjects.Zone
  groundY: number
  facing: 1 | -1 = 1
  walkBounds: WalkBounds = DEFAULT_BOUNDS
  /** Soft feathered directional winter-blue cast shadow (sun upper-left -> shadow lower-right). */
  private readonly castShadow: Phaser.GameObjects.Image
  /** Tight soft contact shadow right beneath the feet. */
  private readonly shadow: Phaser.GameObjects.Image
  /** Soft warm feathered lantern snow glow beneath Lantern Kin feet. */
  private readonly lanternGlow: Phaser.GameObjects.Image
  private readonly rigLayer: Phaser.GameObjects.Container
  /** Single cohesive 3D plushie sprite used whenever this skin has a plush atlas loaded. */
  private plushSprite: Phaser.GameObjects.Sprite | null = null
  /** A short squash on top of the perspective scale (an exit moment's flinch); 1 is none. */
  readonly beat = { sx: 1, sy: 1 }
  /** Optional full-body wearable model variant (e.g. Nubbin wearing real knitted mittens, Bramble wearing snow boots). */
  private plushVariant: PlushVariantName | null = null
  /** A child's knitted scarf layered over the plush model's original scarf. */
  private plushScarf: Phaser.GameObjects.Image | null = null
  /** Optional removable winter bobble hat layered on top of a cohesive plushie when dressed. */
  private costume?: Phaser.GameObjects.Image
  private costumeKey = 'runway-' + ++runwayId
  private costumeSignature = ''

  wearRunway(look: Look = []): void {
    const signature = this.puppet.skin + JSON.stringify(look)
    if (signature === this.costumeSignature) return
    this.costumeSignature = signature
    this.costume?.destroy()
    this.costume = undefined
    const textures = this.scene.textures
    if (textures.exists(this.costumeKey)) textures.remove(this.costumeKey)
    if (!look.length) return
    const texture = createCanvasTexture(this.scene, this.costumeKey, 256, 320)
    if (!texture) return
    dress(texture.context, this.puppet.skin, look)
    texture.refresh()
    const image = this.scene.add.image(0, 0, this.costumeKey).setOrigin(PLUSH_CELL.originX, PLUSH_CELL.originY)
    this.rigLayer.add(image)
    this.costume = image
    image.once('destroy', () => {
      if (textures.exists(this.costumeKey)) textures.remove(this.costumeKey)
    })
  }

  private plushHat: Phaser.GameObjects.Image | null = null
  /** The antennae, ears or horns of this frame that poke out over the hat (cut from plush/over-hat.webp). */
  private plushOverHat: Phaser.GameObjects.Image | null = null
  private readonly showShadow: boolean
  /** Depth set by a sled rig while riding (PANT-2632 §5); null on foot. */
  private rideDepth: number | null = null
  private mode: State = 'ground'
  private bounceV = 0
  private bounceStretch = 0
  private bounceCrouch = false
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
  /** True while walking primarily north/away from the viewer so plushies show their scarf knot & tail. */
  private walkingNorth = false

  /** Walking pace as a share of the usual (0.8 while pulling the cocoa sled, PANT-2641). */
  speedScale = 1

  /** Lift off when dragged (rather than be carried) and, released, glide down to a landing point. */
  flyOnDrag = false
  /** Controlled by Adaptive Quality (Rich vs Lite): toggles warm lantern snow pools under Lantern Kin. */
  warmGlowEnabled = true
  /** Cached Adaptive Quality flag: enables optional 4-frame smooth walk strips in rich mode. */
  private readonly richWalk = currentQualityTier() === 'rich'
  /** Optional footfall listener invoked each time a walking character plants a step. */
  onStep?: (x: number, y: number, foot: -1 | 1, dirX: number, dirY: number) => void
  /** Unit screen direction of the current walk, so prints point the way the puppet walked. */
  private headX = 1
  private headY = 0
  /** Px walked since this walk began: drives the stride phase, the frame swap and the step events. */
  private strideDist = 0
  /** strideDist at the last foot plant. */
  private lastPlantDist = 0
  /** Forward-lean amount 0…1, eased in when a walk starts and out when it ends. */
  private lean = 0
  private glide: Phaser.Math.Vector2 | null = null
  private onLandCb: (() => void) | null = null

  constructor(scene: Phaser.Scene, x: number, y: number, puppet: Puppet, opts?: { interactive?: boolean; bounds?: WalkBounds; flyOnDrag?: boolean; shadow?: boolean }) {
    super(scene, x, y)
    this.puppet = puppet
    this.groundY = y
    this.prevX = x
    this.showShadow = opts?.shadow !== false
    if (opts?.bounds) this.walkBounds = opts.bounds
    if (opts?.flyOnDrag) this.flyOnDrag = true
    if (puppet.turns) puppet.yaw = YAW_STANDING
    puppet.setBase('idle')

    ensureSoftRadialTex(scene, TEX_SOFT_SHADOW, [
      [0, 'rgba(30, 52, 92, 0.72)'],
      [0.48, 'rgba(38, 66, 114, 0.34)'],
      [0.82, 'rgba(46, 78, 128, 0.08)'],
      [1, 'rgba(46, 78, 128, 0)'],
    ])
    ensureSoftRadialTex(scene, TEX_SOFT_GLOW, [
      [0, 'rgba(255, 214, 122, 0.72)'],
      [0.45, 'rgba(255, 198, 96, 0.34)'],
      [0.8, 'rgba(255, 184, 82, 0.08)'],
      [1, 'rgba(255, 184, 82, 0)'],
    ])

    this.lanternGlow = scene.add.image(0, 6, TEX_SOFT_GLOW).setDisplaySize(220, 72).setAlpha(0.32)
    this.castShadow = scene.add.image(20, 10, TEX_SOFT_SHADOW).setDisplaySize(176, 48).setRotation(0.14).setAlpha(0.42)
    this.shadow = scene.add.image(2, 5, TEX_SOFT_SHADOW).setDisplaySize(118, 32).setAlpha(0.56)
    this.rigLayer = scene.add.container(0, 0)
    if (!this.showShadow) {
      this.lanternGlow.setVisible(false)
      this.castShadow.setVisible(false)
      this.shadow.setVisible(false)
    }
    this.add([this.lanternGlow, this.castShadow, this.shadow, this.rigLayer])
    scene.add.existing(this)

    this.zone = scene.add.zone(x, y - HIT_H / 2 + 10, HIT_W, HIT_H)
    if (opts?.interactive !== false) {
      this.zone.setInteractive({ draggable: true, useHandCursor: true })
      this.zone.on('dragstart', () => {
        if (this.rideDepth === null) this.pickUp()
      })
      // The zone is dragged by its middle; the feet are half a (scaled) zone below that.
      this.zone.on('drag', (_p: Phaser.Input.Pointer, dx: number, dy: number) => this.target.set(dx, dy + (HIT_H / 2 - 10) * (this.scaleY || 1)))
      this.zone.on('dragend', () => {
        if (this.mode === 'held') this.drop()
      })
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

  /** Switch to a full-body wearable model variant (e.g. 'mittens', 'winter', 'boots'), or null for base model. */
  setPlushVariant(variant: PlushVariantName | null): void {
    if (this.plushVariant === variant) return
    this.plushVariant = variant
    this.redraw()
  }

  /** Active wearable plush model variant name, if any. */
  get activePlushVariant(): PlushVariantName | null {
    return this.plushVariant
  }

  /**
   * The model variant to draw: one a story set explicitly, else the one the Dress-up layers call for
   * (hat, scarf and mittens = winter; mittens = mittens).
   */
  private effectivePlushVariant(spec: NonNullable<ReturnType<typeof plushSpecFor>>): PlushVariantName | null {
    if (this.plushVariant) return this.plushVariant
    // The winter model has its own baked hat. Keep the removable print or knit hat visible.
    const hat = this.puppet.coverOf('hat')
    const worn = {
      hat: !!hat && !hat.texture.startsWith('loom.hat.') && !hat.texture.startsWith('knit.hat.'),
      mittens: this.puppet.coverOf('mittenR') !== null,
    }
    return plushVariantForWorn(spec, worn)
  }

  /** True while the puppet is held, flying or falling (it cannot walk until it lands). */
  get airborne(): boolean {
    return this.mode === 'held' || this.mode === 'flying' || this.mode === 'falling'
  }

  /** True while a scene drives a bounce (PANT-2656): it walks again only after `endBounce`. */
  get bouncing(): boolean {
    return this.mode === 'bouncing'
  }

  /**
   * One frame of a bounce the scene drives (PANT-2656, plan §3.2): the ground point under the
   * guide, the feet `lift` px above it, the upward speed `v` (−1..1, 0 on Lite) and the
   * profile's stretch `k`. With `crouch` it squashes for take-off instead of stretching.
   */
  bounceFrame(x: number, groundY: number, lift: number, v: number, stretch: number, crouch: boolean): void {
    if (this.rideDepth !== null || this.mode === 'held' || this.mode === 'flying' || this.mode === 'falling') return
    if (this.mode === 'walking') this.stopWalk()
    this.mode = 'bouncing'
    this.bounceV = v
    this.bounceStretch = stretch
    this.bounceCrouch = crouch
    this.groundY = groundY
    this.setPosition(x, groundY - lift)
    this.setDepth(groundY)
  }

  /** The bounce is over: stand on the ground point again, with a little landing settle. */
  endBounce(): void {
    if (this.mode !== 'bouncing') return
    this.mode = 'ground'
    this.bounceV = 0
    this.bounceCrouch = false
    this.setPosition(this.x, this.groundY)
    this.setDepth(this.y)
    this.puppet.play('land')
  }

  /**
   * Hold the puppet in its first pose, turned `yaw` (0 = to the viewer), so a screenshot of it can
   * be compared pixel for pixel with the test bed's (PANT-2038, scripts/guide-check.mjs).
   */
  freeze(yaw = 0): void {
    this.frozen = true
    this.stopWalk()
    this.facing = 1
    this.walkingNorth = false
    this.puppet.yaw = this.puppet.turns ? yaw : 0
    this.rigLayer.scaleX = 1
    this.redraw()
  }

  /** Let a frozen puppet move again. */
  thaw(): void {
    this.frozen = false
  }

  /**
   * What is drawn now, in a few words: the picture's frame, its turn, its stretch and its lift. For the tests:
   * a puppet that is held still says the same thing every time, one that moves does not.
   */
  shown(): string {
    const s = this.plushSprite
    return s?.visible ? `${s.frame.name}:${s.rotation.toFixed(2)}:${s.scaleX.toFixed(2)}:${s.scaleY.toFixed(2)}:${s.y.toFixed(0)}` : 'none'
  }

  /** The world box round the shown parts in `slots` (every part when empty), or null when none is shown. */
  partBounds(slots: readonly string[] = []): Phaser.Geom.Rectangle | null {
    if (this.plushSprite && this.plushSprite.visible) {
      const b = this.plushSprite.getBounds()
      if (slots.length === 0) return b
      // Eye-box query from HomeScene.markParts() for cohesive plushie portraits/checks
      if (slots.includes('eyeL') || slots.includes('eyeR')) {
        return new Phaser.Geom.Rectangle(
          b.x + b.width * 0.34,
          b.y + b.height * 0.36,
          b.width * 0.32,
          b.height * 0.11,
        )
      }
      return b
    }
    return null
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

  /** True while sitting on a sled rig. */
  get riding(): boolean {
    return this.rideDepth !== null
  }

  /**
   * Sit on a sled rig (PANT-2632 plan §5): the rig owns the position, tilt and depth, so the
   * puppet stops walking, faces downhill and keeps the depth it is given instead of its own y.
   */
  mountRide(depth: number): void {
    this.stopWalk()
    this.facing = 1
    this.rideDepth = depth
    this.setDepth(depth)
    this.puppet.play('seat')
  }

  /** Move with the rig: position, tilt (degrees) and depth, set every frame of the ride. */
  rideTo(x: number, y: number, angleDeg: number, depth: number): void {
    this.rideDepth = depth
    this.setPosition(x, y).setAngle(angleDeg).setDepth(depth)
    this.groundY = y
    this.syncHitZone()
  }

  /** Step off the sled onto the ground at (x, y), upright and walkable again. */
  dismount(x: number, y: number): void {
    this.rideDepth = null
    this.puppet.stop('seat')
    this.setAngle(0)
    this.placeInView(x, y, this.walkBounds)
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

  private walkQueue: Phaser.Math.Vector2[] = []

  /** Where the puppet is walking to now (screen px), or null when it is not walking to a point. */
  get walkingTo(): { x: number; y: number } | null {
    return this.walkTarget ? { x: this.walkTarget.x, y: this.walkTarget.y } : null
  }

  /** Walk smoothly across the ground to (x, y) and optionally invoke onArrive. */
  walkTo(x: number, y = this.groundY, onArrive?: () => void): void {
    this.walkPath([{ x, y }], onArrive)
  }

  /**
   * Walk continuously through a sequence of trail waypoints without resetting
   * stride phase or flashing idle at intermediate nodes.
   */
  walkPath(points: readonly { x: number; y: number }[], onArrive?: () => void): void {
    if (this.rideDepth !== null || this.mode === 'held' || this.mode === 'flying' || this.mode === 'falling' || this.mode === 'bouncing') return
    const clamped = points.map(
      (p) =>
        new Phaser.Math.Vector2(
          Phaser.Math.Clamp(p.x, this.walkBounds.minX, this.walkBounds.maxX),
          Phaser.Math.Clamp(p.y, this.walkBounds.minY, this.walkBounds.maxY),
        ),
    )
    // Drop leading waypoints we are already standing on
    while (clamped.length > 0 && Math.hypot(clamped[0]!.x - this.x, clamped[0]!.y - this.y) < 14) {
      clamped.shift()
    }
    if (clamped.length === 0) {
      this.stopWalk()
      onArrive?.()
      return
    }
    this.walkTarget = clamped.shift()!
    this.walkQueue = clamped
    this.onArriveCb = onArrive ?? null
    if (this.mode !== 'walking') this.resetStride()
    this.mode = 'walking'
    this.puppet.setBase('walk', 0.14)
  }

  /** Stop walking immediately and return to idle. */
  stopWalk(): void {
    this.walkTarget = null
    this.walkQueue = []
    this.onArriveCb = null
    this.resetStride()
    if (this.mode === 'walking') {
      this.mode = 'ground'
      this.puppet.setBase('idle', 0.16)
    }
  }

  /** Drive velocity directly (e.g. keyboard arrows / WASD). */
  moveByInput(dx: number, dy: number, dt: number): void {
    if (this.rideDepth !== null || this.mode === 'held' || this.mode === 'flying' || this.mode === 'falling' || this.mode === 'bouncing') return
    if (dx === 0 && dy === 0) {
      if (this.mode === 'walking' && !this.walkTarget) {
        this.closeStride()
        this.resetStride()
        this.mode = 'ground'
        this.puppet.setBase('idle', 0.16)
      }
      return
    }
    this.walkTarget = null
    this.walkQueue = []
    this.onArriveCb = null
    if (this.mode !== 'walking') this.resetStride()
    this.mode = 'walking'
    this.puppet.setBase('walk', 0.14)
    const len = Math.hypot(dx, dy) || 1
    const nx = Phaser.Math.Clamp(this.x + (dx / len) * WALK_SPEED * this.speedScale * dt, this.walkBounds.minX, this.walkBounds.maxX)
    const ny = Phaser.Math.Clamp(this.y + (dy / len) * (WALK_SPEED * this.speedScale * 0.72) * dt, this.walkBounds.minY, this.walkBounds.maxY)
    if (Math.abs(dx) > 0.01) this.facing = dx < 0 ? -1 : 1
    this.walkingNorth = dy < -Math.abs(dx) * 0.45
    const moved = Math.hypot(nx - this.x, ny - this.y)
    if (moved > 0) {
      this.headX = (nx - this.x) / moved
      this.headY = (ny - this.y) / moved
    }
    this.groundY = ny
    this.setPosition(nx, ny)
    this.setDepth(this.y)
    this.advanceStride(moved)
  }

  /** Step distance for the current skin (plan §2: WALK_SPEED / (2 × walkRate)). */
  get stepPx(): number {
    return stepPxFor(plushSpecFor(this.puppet.skin)?.walkRate ?? DEFAULT_WALK_RATE)
  }

  private resetStride(): void {
    this.strideDist = 0
    this.lastPlantDist = 0
  }

  /** Walk `moved` px further along the stride, firing onStep exactly where each foot plants (lift = 0). */
  private advanceStride(moved: number): void {
    const stepPx = this.stepPx
    const before = plantIndex(this.strideDist, stepPx)
    this.strideDist += moved
    const after = plantIndex(this.strideDist, stepPx)
    for (let k = before + 1; k <= after; k++) {
      this.lastPlantDist = k * stepPx
      this.onStep?.(this.x, this.y, footForPlant(k), this.headX, this.headY)
    }
  }

  /** On arrival, plant the trailing foot with one closing print if the last plant was a while ago. */
  private closeStride(): void {
    const stepPx = this.stepPx
    if (this.strideDist - this.lastPlantDist < CLOSING_STEP_FRACTION * stepPx) return
    const k = plantIndex(this.strideDist, stepPx) + 1
    this.lastPlantDist = this.strideDist
    this.onStep?.(this.x, this.y, footForPlant(k), this.headX, this.headY)
  }

  tap(): void {
    this.stopWalk()
    this.puppet.play('cheer')
  }

  private pickUp(): void {
    this.walkTarget = null
    this.walkQueue = []
    this.onArriveCb = null
    this.resetStride()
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
      this.setScale(this.beat.sx, this.beat.sy)
      return
    }
    const span = Math.max(1, this.walkBounds.maxY - this.walkBounds.minY)
    const t = Phaser.Math.Clamp((this.groundY - this.walkBounds.minY) / span, 0, 1)
    const s = Phaser.Math.Linear(range[0], range[1], t)
    this.setScale(s * this.beat.sx, s * this.beat.sy)
  }

  /**
   * The hit zone lives in the scene, not in this container, so it goes with the view: a view drawn once into a
   * picture (the guide's portrait, the walker badge) left a stray tap target at the scene's top-left corner.
   */
  override destroy(fromScene?: boolean): void {
    this.zone?.destroy()
    super.destroy(fromScene)
  }

  private syncHitZone(): void {
    const s = this.scaleX || 1
    this.zone.setSize(HIT_W * s, HIT_H * s)
    this.zone.setPosition(this.x, this.y - (HIT_H * s) / 2 + 10 * s)
  }

  /** Advance physics + animation by dt seconds and redraw. */
  tick(dt: number): void {
    if (this.frozen || !this.scene || !this.active) return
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
      let remaining = WALK_SPEED * this.speedScale * dt
      while (remaining > 0 && this.walkTarget) {
        const dx = this.walkTarget.x - this.x
        const dy = this.walkTarget.y - this.y
        const dist = Math.hypot(dx, dy)
        if (Math.abs(dx) > 14) this.facing = dx < 0 ? -1 : 1
        this.sideways = dist > 0 ? Math.abs(dx) / dist : 0
        this.walkingNorth = dy < -Math.abs(dx) * 0.45
        if (dist > 0) {
          this.headX = dx / dist
          this.headY = dy / dist
        }
        if (dist <= remaining) {
          this.setPosition(this.walkTarget.x, this.walkTarget.y)
          this.groundY = this.walkTarget.y
          this.setDepth(this.y)
          this.advanceStride(dist)
          remaining -= dist
          if (this.walkQueue.length > 0) {
            this.walkTarget = this.walkQueue.shift()!
            continue
          }
          const arrive = this.onArriveCb
          this.closeStride()
          this.stopWalk()
          arrive?.()
          break
        } else {
          const nx = this.x + (dx / dist) * remaining
          const ny = this.y + (dy / dist) * remaining
          this.setPosition(nx, ny)
          this.groundY = ny
          this.setDepth(this.y)
          this.advanceStride(remaining)
          remaining = 0
        }
      }
    } else if (this.mode === 'ground') {
      // Keep depth aligned whenever ground tweens or followers nudge position
      const want = this.rideDepth ?? this.y
      if (this.depth !== want && this.depth < 9000) this.setDepth(want)
    }

    this.lean = this.airborne ? 0 : stepLean(this.lean, this.mode === 'walking', dt)
    this.applyPerspectiveScale()

    // Directional winter-blue cast shadow + contact shadow + warm lantern snow pool
    const s = this.scaleY || 1
    if (this.rideDepth !== null) this.groundY = this.y
    const lift = Math.max(0, (this.groundY - this.y) / s)
    const shadowScale = Phaser.Math.Clamp(1 - lift / 360, 0.35, 1)
    if (this.showShadow && this.rideDepth !== null) {
      // On a sled the sled's own shadow is the one on the snow: the rider keeps only a small soft
      // contact shadow on the deck under its seat, and no cast shadow or lantern pool of its own.
      this.castShadow.setVisible(false)
      this.lanternGlow.setVisible(false)
      this.shadow.setPosition(0, -2).setDisplaySize(SEAT_CONTACT_SHADOW.w, SEAT_CONTACT_SHADOW.h).setAlpha(SEAT_CONTACT_SHADOW.alpha)
    } else if (this.showShadow) {
      this.castShadow
        .setVisible(true)
        .setPosition(20 + lift * 0.14, 10 + lift)
        .setDisplaySize(176 * shadowScale, 48 * shadowScale)
        .setAlpha(0.46 * shadowScale)
      this.shadow
        .setPosition(2, 5 + lift)
        .setDisplaySize(118 * shadowScale, 32 * shadowScale)
        .setAlpha(0.58 * shadowScale)
      const spec = plushSpecFor(this.puppet.skin)
      if (spec?.hasLanternGlow && this.warmGlowEnabled) {
        const pulse = 0.28 + Math.sin(this.puppet.time * 2.4) * 0.05
        this.lanternGlow
          .setVisible(true)
          .setAlpha(pulse * shadowScale)
          .setPosition(0, 6 + lift)
          .setDisplaySize(220 * shadowScale, 72 * shadowScale)
      } else {
        this.lanternGlow.setVisible(false)
      }
    }

    if (this.puppet.turns) {
      // Turn the body round: all the way when walking, part way when standing, to the child when lifted.
      // Walking up or down the map it keeps half looking at the child; the more sideways the walk, the further it turns.
      const turned = this.mode === 'walking' ? Math.max(YAW_STANDING, this.sideways) : this.airborne ? 0 : YAW_STANDING
      const want = this.facing * turned
      this.puppet.yaw += (want - this.puppet.yaw) * Math.min(1, dt * YAW_RATE)
      if (Math.abs(want - this.puppet.yaw) < 0.01) this.puppet.yaw = want
      this.rigLayer.scaleX = 1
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

  private coat?: string

  /** The studio provides a single pose. Keep the walk, bounce and facing transforms. */
  useTailoredCoat(key: string): void {
    this.coat = key
    this.redraw()
  }

  private redraw(): void {
    if (!this.scene || !this.active) return
    const spec = plushSpecFor(this.puppet.skin)
    const textures = this.scene.textures
    if (spec) {
      const wanted = plushTextureKey(spec, this.effectivePlushVariant(spec))
      if (textures.exists(wanted)) return this.redrawPlush(spec, wanted)
      if (textures.exists(spec.key)) return this.redrawPlush(spec, spec.key)
      // Keep the same friend in spare clothing if the base sheet failed to load.
      const spare = Object.values(spec.variants ?? {}).find(v => textures.exists(v.key))
      if (spare) return this.redrawPlush(spec, spare.key)
    }
    // A complete stand-in keeps its own pose and hat anchors. Never assemble body parts.
    const standIn = PLUSH_SKINS.find(s => textures.exists(s.key))
    if (standIn) return this.redrawPlush(standIn, standIn.key)
    this.costume?.setVisible(false)
    this.plushSprite?.setVisible(false)
    this.plushHat?.setVisible(false)
    this.plushScarf?.setVisible(false)
    this.plushOverHat?.setVisible(false)
  }

  /** The appendage pixels of this cell, over the hat, with the plush sprite's own transform (same foot origin). */
  private drawOverHat(
    piece: { readonly ax: number; readonly ay: number; readonly w: number; readonly h: number; readonly x: number; readonly y: number } | null,
    pose: { offsetY: number; rotRad: number; scaleX: number; scaleY: number; flipX: number },
  ): void {
    const textures = this.scene.textures
    if (!piece || !textures.exists(PLUSH_OVER_HAT_ASSET.key)) {
      this.plushOverHat?.setVisible(false)
      return
    }
    const name = overHatFrame(piece)
    const tex = textures.get(PLUSH_OVER_HAT_ASSET.key)
    if (!tex.has(name)) tex.add(name, 0, piece.ax, piece.ay, piece.w, piece.h)
    if (!this.plushOverHat) {
      // Made after the hat, so it is drawn over it in the rig layer.
      this.plushOverHat = this.scene.add.image(0, 0, PLUSH_OVER_HAT_ASSET.key, name)
      this.rigLayer.add(this.plushOverHat)
    }
    this.plushOverHat
      .setFrame(name)
      .setVisible(true)
      .setOrigin(-piece.x / piece.w, -piece.y / piece.h)
      .setPosition(0, pose.offsetY)
      .setRotation(pose.rotRad)
      .setScale(PLUSH_CELL.artScale * pose.scaleX * pose.flipX, PLUSH_CELL.artScale * pose.scaleY)
  }

  private redrawPlush(spec: NonNullable<ReturnType<typeof plushSpecFor>>, baseKey: string): void {
    const action = this.puppet.currentAction
    const stridePhase = this.mode === 'walking' ? stridePhaseAt(this.strideDist, this.stepPx) : undefined
    const pose = this.frozen
      ? { frame: 0, flipX: 1 as const, offsetY: 0, scaleX: 1, scaleY: 1, rotRad: 0 }
      : selectPlushPose({
          spec,
          time: this.puppet.time,
          // A take-off crouch is the ground pose's crouch (it comes after the bouncing branch).
          mode: this.mode === 'bouncing' && this.bounceCrouch ? 'ground' : this.mode,
          action: this.mode === 'bouncing' && this.bounceCrouch ? 'crouch' : (action?.clip ?? null),
          actionTime: action?.elapsed ?? 0,
          speaking: this.puppet.speaking,
          blinking: this.puppet.blinking,
          walkingNorth: this.walkingNorth,
          vx: this.prevVx,
          facing: this.facing,
          stridePhase,
          lean: this.lean,
          bounceV: this.bounceV,
          bounceStretch: this.bounceStretch,
          look: plushLookOfKey(spec, baseKey),
          seatArt: spec.seat !== undefined && this.scene.textures.exists(spec.seat.key),
        })

    // In rich quality mode, swap to the 4-frame smooth walk strip during standard horizontal walks
    const useWalkStrip =
      !this.frozen &&
      this.richWalk &&
      this.mode === 'walking' &&
      !this.walkingNorth &&
      !action &&
      baseKey === spec.key &&
      spec.walkStrip !== undefined &&
      this.scene.textures.exists(spec.walkStrip.key)
    const onSeat = pose.texture === 'seat' && spec.seat !== undefined
    const texKey = this.coat ?? (useWalkStrip ? spec.walkStrip!.key : onSeat ? spec.seat!.key : baseKey)
    const animatedFrame = useWalkStrip
      ? smoothWalkFrame(stridePhase ?? this.puppet.time * spec.walkRate * Math.PI * 2, spec.walkStrip!.frames)
      : pose.frame
    const drawFrame = this.coat ? '__BASE' : animatedFrame

    if (!this.plushSprite) {
      this.plushSprite = this.scene.add
        .sprite(0, 0, texKey, drawFrame)
        .setOrigin(PLUSH_CELL.originX, PLUSH_CELL.originY)
      this.rigLayer.add(this.plushSprite)
    } else if (this.plushSprite.texture.key !== texKey) {
      this.plushSprite.setTexture(texKey, drawFrame)
    }

    this.rigLayer.scaleX = 1
    this.plushSprite
      .setVisible(true)
      .setFrame(drawFrame)
      .setPosition(0, pose.offsetY)
      .setRotation(pose.rotRad)
      .setScale(PLUSH_CELL.artScale * pose.scaleX * pose.flipX, PLUSH_CELL.artScale * pose.scaleY)
    if (this.costume) {
      this.rigLayer.bringToTop(this.costume)
      this.costume.setVisible(true).setPosition(0, pose.offsetY).setRotation(pose.rotRad)
        .setScale(this.plushSprite.scaleX, this.plushSprite.scaleY)
        .setCrop(0, 0, PLUSH_CELL.width, PLUSH_CELL.height * (1 - (pose.cropBottom || 0)))
    }
    if (pose.cropBottom) {
      this.plushSprite.setCrop(0, 0, PLUSH_CELL.width, PLUSH_CELL.height * (1 - pose.cropBottom))
    } else if (this.plushSprite.isCropped) {
      this.plushSprite.setCrop()
    }

    // Dress-up hat on a model without one knitted on: fitted to this frame's head (tools/lantern/plush/hat_fit.py),
    // cuff as wide as the head and just above the eyes, with the antennae, ears and horns drawn back over it.
    const hat = this.puppet.coverOf('hat')
    const anchor = onSeat
      ? spec.seatHatAnchor?.[pose.frame]
      : useWalkStrip
        ? (spec.walkHatAnchor?.[animatedFrame] ?? plushHatAnchor(spec, PLUSH_FRAME.walkA))
        : plushHatAnchor(spec, pose.frame)
    const hatKnittedOn = baseKey === spec.variants?.winter?.key
    if (hat && anchor && !hatKnittedOn && this.scene.textures.exists(hat.texture)) {
      const fit = plushHatPlacement(anchor)
      // Studio patterns have their own canvas origin and scale, not the winter hat cuff.
      const knitHat = hat.texture.startsWith('knit.hat.')
      if (!this.plushHat) {
        this.plushHat = this.scene.add.image(0, 0, hat.texture)
        this.rigLayer.add(this.plushHat)
      } else if (this.plushHat.texture.key !== hat.texture) {
        this.plushHat.setTexture(hat.texture)
      }
      // The anchor rides the sprite's scale, flip and tilt around the foot origin.
      const sx = PLUSH_CELL.artScale * pose.scaleX * pose.flipX
      const sy = PLUSH_CELL.artScale * pose.scaleY
      const lx = anchor.x * sx
      const ly = anchor.y * sy
      const cos = Math.cos(pose.rotRad)
      const sin = Math.sin(pose.rotRad)
      this.plushHat
        .setVisible(true)
        .setOrigin(knitHat ? hat.ox : fit.originX, knitHat ? hat.oy : fit.originY)
        .setPosition(lx * cos - ly * sin, pose.offsetY + lx * sin + ly * cos)
        .setRotation(pose.rotRad + anchor.rot * (Math.PI / 180) * pose.flipX)
        .setScale(
          knitHat ? hat.sx * pose.scaleX * pose.flipX : fit.scaleX * sx,
          knitHat ? hat.sy * pose.scaleY : fit.scaleY * sy,
        )
      // Only the winter picture contains an inside cuff to crop; clear it when switching to a studio pattern.
      if (knitHat) this.plushHat.setCrop()
      else this.plushHat.setCrop(0, 0, this.plushHat.width, fit.cropY)
      this.drawOverHat(anchor.over, pose)
    } else {
      this.plushHat?.setVisible(false)
      this.plushOverHat?.setVisible(false)
    }

    // A plush's original scarf is baked into its atlas. Wrap the new knit over it.
    const scarf = this.puppet.coverOf('scarf')
    if (scarf?.texture.startsWith('knit.scarf.') && anchor) {
      if (!this.plushScarf) {
        this.plushScarf = this.scene.add.image(0, 0, scarf.texture).setOrigin(scarf.ox, scarf.oy)
        this.rigLayer.add(this.plushScarf)
      } else if (this.plushScarf.texture.key !== scarf.texture) {
        this.plushScarf.setTexture(scarf.texture)
      }
      const x = anchor.x * PLUSH_CELL.artScale * pose.scaleX * pose.flipX
      const y = (anchor.y * 0.55) * PLUSH_CELL.artScale * pose.scaleY
      const cos = Math.cos(pose.rotRad)
      const sin = Math.sin(pose.rotRad)
      this.plushScarf.setVisible(true)
        .setPosition(x * cos - y * sin, pose.offsetY + x * sin + y * cos)
        .setRotation(pose.rotRad)
        .setScale(scarf.sx * pose.scaleX * pose.flipX, scarf.sy * pose.scaleY)
    } else {
      this.plushScarf?.setVisible(false)
    }

    if (this.showShadow && this.rideDepth === null) {
      if (spec.hasLanternGlow && this.warmGlowEnabled) {
        this.lanternGlow.setVisible(true).setAlpha(0.28)
      } else {
        this.lanternGlow.setVisible(false)
      }
    }
  }
}
