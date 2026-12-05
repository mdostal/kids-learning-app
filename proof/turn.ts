/**
 * PANT-1808 proof: three ways for the guide to turn round, side by side, on the painted map.
 *
 *   ?mode=compare  (default) one guide per way, each walking the same square: front, side, back, side
 *   ?mode=puppet   (b) today's flat puppet (PR 39's turn), n of them wandering
 *   ?mode=baked    (a) a 3D model rendered into 8-direction sprites, drawn by Phaser like any sprite
 *   ?mode=live     (c) a three.js layer over the Phaser canvas, the models drawn live
 *   &n=8           how many wander (not in compare)
 *   &spin=1        stand still and turn round slowly (for recordings of the turn itself)
 *   &renderer=canvas|webgl   Phaser's renderer (default: WebGL when there is one)
 *
 * Houses: in compare mode the left one is a sprite baked from the model with its shadow, the
 * right one is the live model with a real shadow that also falls on the live guide.
 *
 * Dev only: `npm run dev`, then /proof/turn.html. Not part of the app build.
 */
import Phaser from 'phaser'
import * as THREE from 'three'
import { parseRig } from '../src/puppet/schema'
import { Puppet } from '../src/puppet/puppet'
import { PuppetView } from '../src/puppet/phaser/PuppetView'
import { DEFAULT_SKIN, roundCreature } from '../src/lantern/rig'
import { LANTERN_ASSETS, LANTERN_ASSET_ROOT } from '../src/core/lantern/assets'
import { HOME_MAP } from '../src/core/lantern/homeMap'
import { addLights, buildGuide, buildHouse, groundFromScreen, mapCamera, poseGuide, shadowCatcher, yawFromScreen, type Guide } from './model'

const W = 1180
const H = 820
const DIRS = 8
const FRAMES = 8
const CELL_W = 240
const CELL_H = 240
/** Where the feet sit in a baked cell, from its top. */
const FOOT_Y = 205
/** The feet sit left of middle so the shadow, which falls right, stays inside the cell. */
const FOOT_X = 84
const HOUSE_W = 480
const HOUSE_H = 340
const HOUSE_FOOT = 250
const HOUSE_FOOT_X = 190
const SPEED = 160
const WALK_CYCLE = 0.64

type Mode = 'compare' | 'puppet' | 'baked' | 'live'
type Way = 'puppet' | 'baked' | 'live'

const params = new URLSearchParams(window.location.search)
const mode = (['compare', 'puppet', 'baked', 'live'].includes(params.get('mode') ?? '') ? params.get('mode') : 'compare') as Mode
const spin = params.get('spin') === '1'
const count = mode === 'compare' ? 3 : Math.max(1, Math.min(32, Number(params.get('n') ?? 8)))
const rendererParam = params.get('renderer')

interface Stats {
  mode: Mode
  n: number
  spin: boolean
  renderer: string
  /** Frames per second, one sample a second. */
  fps: number[]
  /** Mean ms per three.js render of the live layer, one sample a second. */
  liveMs: number[]
  atlas?: { width: number; height: number; pngBytes: number; webpBytes: number }
  houseSprite?: { width: number; height: number; pngBytes: number; webpBytes: number }
  bakeMs?: number
  ready: boolean
}
const stats: Stats = { mode, n: count, spin, renderer: '', fps: [], liveMs: [], ready: false }
;(window as unknown as { __proof: Stats }).__proof = stats

// ---------------------------------------------------------------------------
// Movement shared by every way, so they can be compared on the same path.

class Mover {
  x: number
  y: number
  vx = 0
  vy = 0
  moving = false
  phase = 0
  /** Ground heading the mover wants to face (radians, 0 faces the viewer). */
  heading = 0
  private tx: number
  private ty: number
  private wait = 0
  private corner = 0
  private t = 0

  constructor(
    x: number,
    y: number,
    private readonly path: 'wander' | 'square' | 'spin',
    private readonly rnd: () => number,
  ) {
    this.x = x
    this.y = y
    this.tx = x
    this.ty = y
    this.home = { x, y }
  }

  private readonly home: { x: number; y: number }

  get target(): { x: number; y: number } {
    return { x: this.tx, y: this.ty }
  }

  update(dt: number): void {
    this.t += dt
    if (this.path === 'spin') {
      // A full turn every 8 seconds, standing.
      this.moving = false
      this.heading = (this.t / 8) * Math.PI * 2
      return
    }
    if (this.wait > 0) {
      this.wait -= dt
      this.moving = false
      this.vx = this.vy = 0
      return
    }
    const dx = this.tx - this.x
    const dy = this.ty - this.y
    const dist = Math.hypot(dx, dy)
    if (dist < 2) {
      this.next()
      return
    }
    const step = Math.min(dist, SPEED * dt)
    this.vx = (dx / dist) * SPEED
    this.vy = (dy / dist) * SPEED
    this.x += (dx / dist) * step
    this.y += (dy / dist) * step
    this.moving = true
    this.phase = (this.phase + dt / WALK_CYCLE) % 1
    this.heading = yawFromScreen(this.vx, this.vy)
  }

  private next(): void {
    if (this.path === 'square') {
      // Down, right, up, left: the model shows its front, side, back and other side.
      const s = 110
      const corners = [
        [0, s],
        [s, s],
        [s, -s],
        [-s, -s],
        [-s, s],
        [0, s],
      ]
      this.corner = (this.corner + 1) % corners.length
      const [cx, cy] = corners[this.corner]!
      this.tx = this.home.x + cx!
      this.ty = this.home.y + cy!
      this.wait = this.corner === 0 ? 1.2 : 0.25
      return
    }
    this.tx = 120 + this.rnd() * (W - 240)
    this.ty = 470 + this.rnd() * (H - 520)
    this.wait = 0.3 + this.rnd() * 1.2
  }
}

/** A small seeded random, so every run walks the same paths. */
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

// ---------------------------------------------------------------------------
// (a) Bake: render the model from 8 directions into a sprite atlas, at load.

function offscreenRenderer(w: number, h: number): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  r.setPixelRatio(1)
  r.setSize(w, h, false)
  r.setClearColor(0x000000, 0)
  r.shadowMap.enabled = true
  r.shadowMap.type = THREE.PCFSoftShadowMap
  return r
}

/** Put a model's feet at (footX, footY) of a w x h picture taken by mapCamera(w, h). */
function placeAt(obj: THREE.Object3D, w: number, h: number, footX: number, footY: number): void {
  const g = groundFromScreen(footX - w / 2, footY - h / 2)
  obj.position.set(g.x, 0, g.z)
}

function bakeGuide(): HTMLCanvasElement {
  const r = offscreenRenderer(CELL_W, CELL_H)
  const scene = new THREE.Scene()
  const sun = addLights(scene, 300)
  scene.add(shadowCatcher(2000))
  const g = buildGuide()
  placeAt(g.root, CELL_W, CELL_H, FOOT_X, FOOT_Y)
  sun.target.position.copy(g.root.position)
  sun.position.add(g.root.position)
  scene.add(g.root)
  const cam = mapCamera(CELL_W, CELL_H)
  const atlas = document.createElement('canvas')
  atlas.width = CELL_W * (FRAMES + 1)
  atlas.height = CELL_H * DIRS
  const ctx = atlas.getContext('2d')!
  for (let d = 0; d < DIRS; d++) {
    g.root.rotation.y = (d / DIRS) * Math.PI * 2
    for (let f = 0; f <= FRAMES; f++) {
      // Column 0 stands still; columns 1..8 are the walk.
      if (f === 0) poseGuide(g, 0, 0)
      else poseGuide(g, (f - 1) / FRAMES, 1)
      r.render(scene, cam)
      ctx.drawImage(r.domElement, f * CELL_W, d * CELL_H)
    }
  }
  r.dispose()
  r.forceContextLoss()
  return atlas
}

function bakeHouse(): HTMLCanvasElement {
  const r = offscreenRenderer(HOUSE_W, HOUSE_H)
  const scene = new THREE.Scene()
  const sun = addLights(scene, 500)
  scene.add(shadowCatcher(3000))
  const house = buildHouse()
  placeAt(house, HOUSE_W, HOUSE_H, HOUSE_FOOT_X, HOUSE_FOOT)
  sun.target.position.copy(house.position)
  sun.position.add(house.position)
  scene.add(house)
  r.render(scene, mapCamera(HOUSE_W, HOUSE_H))
  const out = document.createElement('canvas')
  out.width = HOUSE_W
  out.height = HOUSE_H
  out.getContext('2d')!.drawImage(r.domElement, 0, 0)
  r.dispose()
  r.forceContextLoss()
  return out
}

async function bytes(c: HTMLCanvasElement, type: string): Promise<number> {
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, type, 0.9))
  return blob?.size ?? 0
}

/** The direction cell (0..7) nearest a heading; cell d was baked at yaw d * 45 degrees. */
function dirCell(heading: number): number {
  const turn = heading / (Math.PI * 2)
  return (((Math.round(turn * DIRS) % DIRS) + DIRS) % DIRS)
}

// ---------------------------------------------------------------------------
// (c) Live: one three.js canvas over the Phaser canvas.

class LiveLayer {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = mapCamera(W, H)
  private readonly guides: { g: Guide; m: Mover; yaw: number }[] = []
  private ms = 0
  private frames = 0

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(W, H)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.domElement.className = 'live-layer'
    host.appendChild(this.renderer.domElement)
    addLights(this.scene, 900)
    this.scene.add(shadowCatcher(4000))
  }

  addGuide(m: Mover): void {
    const g = buildGuide()
    this.scene.add(g.root)
    this.guides.push({ g, m, yaw: m.heading })
  }

  addHouse(sx: number, sy: number): void {
    const house = buildHouse()
    const p = groundFromScreen(sx - W / 2, sy - H / 2)
    house.position.set(p.x, 0, p.z)
    this.scene.add(house)
  }

  update(dt: number, time: number): void {
    for (const it of this.guides) {
      // Turn smoothly toward the heading the short way round: a real turn, any angle.
      let d = it.m.heading - it.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      it.yaw += d * Math.min(1, dt * 9)
      it.g.root.rotation.y = it.yaw
      const p = groundFromScreen(it.m.x - W / 2, it.m.y - H / 2)
      it.g.root.position.set(p.x, 0, p.z)
      poseGuide(it.g, it.m.phase, it.m.moving ? 1 : 0, time)
    }
    const t0 = performance.now()
    this.renderer.render(this.scene, this.camera)
    this.ms += performance.now() - t0
    this.frames++
  }

  /** Mean render ms since the last call. */
  takeMs(): number {
    const v = this.frames ? this.ms / this.frames : 0
    this.ms = 0
    this.frames = 0
    return v
  }
}

// ---------------------------------------------------------------------------

class ProofScene extends Phaser.Scene {
  private movers: { m: Mover; way: Way; view?: Phaser.GameObjects.Sprite | PuppetView; yaw: number }[] = []
  private live: LiveLayer | null = null
  private time0 = 0
  private hud!: HTMLElement

  constructor() {
    super('proof')
  }

  preload(): void {
    // The page sits in proof/, the art at the site root.
    this.load.setPath(`../${LANTERN_ASSET_ROOT}`)
    const wanted = (key: string) => key === HOME_MAP.texture || key.startsWith('face3d.') || (key.startsWith('lantern.') && !key.startsWith('lantern.world.') && !key.startsWith('lantern.sign.'))
    for (const a of LANTERN_ASSETS) if (wanted(a.key)) this.load.image(a.key, a.file)
  }

  async create(): Promise<void> {
    stats.renderer = this.game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas'
    this.hud = document.getElementById('hud')!
    const map = this.add.image(W / 2, H / 2, HOME_MAP.texture)
    map.setScale(Math.max(W / map.width, H / map.height))

    const ways: Way[] = mode === 'compare' ? ['puppet', 'baked', 'live'] : Array.from({ length: count }, () => mode as Way)
    const needsBake = ways.includes('baked') || mode !== 'live'
    const needsLive = ways.includes('live') || (mode === 'compare')

    if (needsBake) {
      const t0 = performance.now()
      const atlas = bakeGuide()
      stats.bakeMs = Math.round(performance.now() - t0)
      const tex = this.textures.addCanvas('guide3d', atlas)!
      for (let d = 0; d < DIRS; d++) for (let f = 0; f <= FRAMES; f++) tex.add(d * (FRAMES + 1) + f, 0, f * CELL_W, d * CELL_H, CELL_W, CELL_H)
      stats.atlas = { width: atlas.width, height: atlas.height, pngBytes: await bytes(atlas, 'image/png'), webpBytes: await bytes(atlas, 'image/webp') }
      const house = bakeHouse()
      this.textures.addCanvas('house3d', house)
      stats.houseSprite = { width: house.width, height: house.height, pngBytes: await bytes(house, 'image/png'), webpBytes: await bytes(house, 'image/webp') }
    }
    if (needsLive) this.live = new LiveLayer(document.getElementById('stage')!)

    // Houses: the baked sprite on the left, the live model on the right (compare); one of them otherwise.
    const houseLeft = { x: 250, y: 610 }
    const houseRight = { x: 960, y: 640 }
    if (mode === 'compare' || mode === 'baked' || mode === 'puppet') {
      this.add.image(houseLeft.x, houseLeft.y, 'house3d').setOrigin(HOUSE_FOOT_X / HOUSE_W, HOUSE_FOOT / HOUSE_H).setDepth(houseLeft.y)
    }
    if (this.live && (mode === 'compare' || mode === 'live')) this.live.addHouse(houseRight.x, houseRight.y)

    const rnd = seeded(7)
    const rig = parseRig(roundCreature)
    ways.forEach((way, i) => {
      const x = mode === 'compare' ? 380 + i * 210 : spin ? 120 + ((i + 0.5) * (W - 240)) / count : 120 + rnd() * (W - 240)
      const y = mode === 'compare' ? 560 : spin ? 640 : 470 + rnd() * (H - 520)
      const m = new Mover(x, y, spin ? 'spin' : mode === 'compare' ? 'square' : 'wander', seeded(100 + i))
      const entry: (typeof this.movers)[number] = { m, way, yaw: 0 }
      if (way === 'puppet') {
        const pv = new PuppetView(this, x, y, new Puppet(rig, DEFAULT_SKIN, { seed: 11 + i }), { interactive: false, bounds: { minX: 0, maxX: W, minY: 0, maxY: H } })
        pv.setDepth(y)
        entry.view = pv
      } else if (way === 'baked') {
        entry.view = this.add.sprite(x, y, 'guide3d', 0).setOrigin(FOOT_X / CELL_W, FOOT_Y / CELL_H).setDepth(y)
      } else {
        this.live!.addGuide(m)
      }
      this.movers.push(entry)
    })
    if (mode === 'compare') {
      const labels = ['(b) flat puppet', '(a) baked 3D, 8 ways', '(c) live 3D layer']
      labels.forEach((t, i) => this.add.text(380 + i * 210, 380, t, { fontFamily: 'sans-serif', fontSize: '18px', color: '#234', backgroundColor: '#ffffffcc', padding: { x: 6, y: 3 } }).setOrigin(0.5).setDepth(5000))
      this.add.text(houseLeft.x, 720, 'house: baked sprite', { fontFamily: 'sans-serif', fontSize: '16px', color: '#234', backgroundColor: '#ffffffcc', padding: { x: 6, y: 3 } }).setOrigin(0.5).setDepth(5000)
      this.add.text(houseRight.x, 760, 'house: live model', { fontFamily: 'sans-serif', fontSize: '16px', color: '#234', backgroundColor: '#ffffffcc', padding: { x: 6, y: 3 } }).setOrigin(0.5).setDepth(5000)
    }

    // Sample on the wall clock, counting frames Phaser actually rendered: Phaser's own
    // clock runs on a smoothed, capped delta, so on very slow frames a 1 s timer drifts.
    let frames = 0
    let since = performance.now()
    this.game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      frames++
      this.live?.update(this.lastDt, this.time0)
    })
    window.setInterval(() => {
      const now = performance.now()
      stats.fps.push(Math.round((frames * 10000) / (now - since)) / 10)
      frames = 0
      since = now
      if (this.live) stats.liveMs.push(Math.round(this.live.takeMs() * 100) / 100)
      this.drawHud()
    }, 1000)
    stats.ready = true
    this.drawHud()
  }

  private lastDt = 0

  override update(_t: number, deltaMs: number): void {
    if (!stats.ready) return
    const dt = Math.min(deltaMs / 1000, 1 / 20)
    this.lastDt = dt
    this.time0 += dt
    for (const it of this.movers) {
      if (it.way === 'puppet') this.drivePuppet(it.view as PuppetView, it.m, dt)
      else {
        it.m.update(dt)
        if (it.way === 'baked') {
          const s = it.view as Phaser.GameObjects.Sprite
          s.setPosition(it.m.x, it.m.y).setDepth(it.m.y)
          const col = it.m.moving ? 1 + Math.floor(it.m.phase * FRAMES) : 0
          s.setFrame(dirCell(it.m.heading) * (FRAMES + 1) + col)
        }
      }
    }
  }

  /** The puppet walks itself (PuppetView, at its own speed); the mover only picks where to, and when. */
  private drivePuppet(pv: PuppetView, m: Mover, dt: number): void {
    m.update(dt)
    if (spin) {
      // The flat puppet cannot turn in place: it steps a little left, then right, every 2 s.
      const side = Math.floor(this.time0 / 2) % 2 === 0 ? -1 : 1
      if (side !== this.puppetSide.get(pv)) {
        this.puppetSide.set(pv, side)
        pv.walkTo(m.x + side * 24, m.y)
      }
    } else {
      const key = `${m.target.x},${m.target.y}`
      if (key !== this.puppetGoal.get(pv)) {
        this.puppetGoal.set(pv, key)
        pv.walkTo(m.target.x, m.target.y)
      }
    }
    pv.tick(dt)
  }

  private readonly puppetSide = new Map<PuppetView, number>()
  private readonly puppetGoal = new Map<PuppetView, string>()

  private drawHud(): void {
    const last = stats.fps.slice(-5)
    const fps = last.length ? (last.reduce((a, b) => a + b, 0) / last.length).toFixed(1) : '-'
    const a = stats.atlas
    const h = stats.houseSprite
    const kb = (n: number) => `${Math.round(n / 1024)} KB`
    this.hud.innerHTML = [
      `<b>PANT-1808 turn proof</b> · mode <b>${mode}</b> · ${count} guide(s) · ${stats.renderer}`,
      `fps (5 s): <b>${fps}</b>${this.live ? ` · live layer render ${stats.liveMs.slice(-1)[0] ?? '-'} ms/frame` : ''}`,
      a ? `baked atlas ${a.width}x${a.height}: png ${kb(a.pngBytes)}, webp ${kb(a.webpBytes)} · bake ${stats.bakeMs} ms` : '',
      h ? `house sprite ${h.width}x${h.height}: png ${kb(h.pngBytes)}, webp ${kb(h.webpBytes)}` : '',
      ['compare', 'puppet', 'baked', 'live'].map((m) => `<a href="?mode=${m}">${m}</a>`).join(' · ') + ' · <a href="?mode=compare&spin=1">spin</a>',
    ]
      .filter(Boolean)
      .join('<br>')
  }
}

new Phaser.Game({
  type: rendererParam === 'canvas' ? Phaser.CANVAS : rendererParam === 'webgl' ? Phaser.WEBGL : Phaser.AUTO,
  parent: 'stage',
  width: W,
  height: H,
  backgroundColor: '#dfeefa',
  scale: { mode: Phaser.Scale.NONE },
  audio: { noAudio: true },
  scene: ProofScene,
})
