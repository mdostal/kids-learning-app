/**
 * PANT-1808 proof only: a stand-in 3D guide and a stand-in house, built from
 * primitives in code. They are not the art: they exist to show what a real 3D
 * source gives the game (a true side and back view, light that stays put while
 * the body turns, shadows that fall the same way for houses and characters).
 * A real model would come from the art pipeline (generated, cleaned, rigged).
 *
 * Units are art px at 1x, y up, feet at the origin, facing +z (toward the viewer).
 */
import * as THREE from 'three'

const FUR = 0xe8b56e
const FUR_DARK = 0xd59a52
const SCARF = 0x5fa596
const GLOW = 0xffa84a
const EYE = 0x2a1d17
const BLUSH = 0xf08c7a

export interface Guide {
  root: THREE.Group
  /** Moves with the walk; the rest of the parts hang off it. */
  body: THREE.Group
  head: THREE.Group
  legL: THREE.Object3D
  legR: THREE.Object3D
  armL: THREE.Object3D
  armR: THREE.Object3D
  tail: THREE.Object3D
  antL: THREE.Object3D
  antR: THREE.Object3D
}

function fur(color = FUR): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 })
}

function blob(rx: number, ry: number, rz: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), mat)
  m.scale.set(rx, ry, rz)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

/** A limb that swings about its top: the pivot is the returned object. */
function limb(x: number, y: number, rx: number, ry: number, mat: THREE.Material): THREE.Object3D {
  const pivot = new THREE.Object3D()
  pivot.position.set(x, y, 0)
  const part = blob(rx, ry, rx, mat)
  part.position.y = -ry * 0.8
  pivot.add(part)
  return pivot
}

/** An antenna: a curved stalk with a glowing lantern bulb, bending outward. */
function antenna(side: 1 | -1): THREE.Object3D {
  const pivot = new THREE.Object3D()
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 6, 26, -2),
    new THREE.Vector3(side * 22, 44, -4),
    new THREE.Vector3(side * 38, 40, -2),
    new THREE.Vector3(side * 44, 26, 0),
  ])
  const stalk = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 3.2, 8, false), fur(FUR_DARK))
  stalk.castShadow = true
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(10, 20, 14),
    new THREE.MeshStandardMaterial({ color: GLOW, emissive: GLOW, emissiveIntensity: 0.55, roughness: 0.4 }),
  )
  bulb.position.set(side * 44, 17, 0)
  bulb.castShadow = true
  pivot.add(stalk, bulb)
  return pivot
}

export function buildGuide(): Guide {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const legL = limb(-18, 30, 12, 16, fur(FUR_DARK))
  const legR = limb(18, 30, 12, 16, fur(FUR_DARK))
  root.add(legL, legR)

  const torso = blob(44, 40, 38, fur())
  torso.position.y = 58
  body.add(torso)

  const armL = limb(-40, 74, 10, 18, fur())
  const armR = limb(40, 74, 10, 18, fur())
  armL.rotation.z = -0.35
  armR.rotation.z = 0.35
  body.add(armL, armR)

  const tail = new THREE.Object3D()
  tail.position.set(0, 46, -34)
  const tailBall = blob(14, 14, 14, fur(FUR_DARK))
  tailBall.position.z = -8
  tail.add(tailBall)
  body.add(tail)

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(36, 9, 12, 32), new THREE.MeshStandardMaterial({ color: SCARF, roughness: 1 }))
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = 92
  scarf.castShadow = true
  const scarfEnd = new THREE.Mesh(new THREE.BoxGeometry(18, 34, 8), scarf.material)
  scarfEnd.position.set(-14, 76, 36)
  scarfEnd.rotation.z = 0.12
  scarfEnd.castShadow = true
  body.add(scarf, scarfEnd)

  const head = new THREE.Group()
  head.position.y = 128
  body.add(head)
  const skull = blob(58, 46, 50, fur())
  head.add(skull)
  const tuft = blob(12, 10, 12, fur(FUR_DARK))
  tuft.position.set(0, 44, 6)
  head.add(tuft)

  const eyeMat = new THREE.MeshStandardMaterial({ color: EYE, roughness: 0.25 })
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff })
  for (const side of [-1, 1]) {
    const eye = blob(7, 10, 5, eyeMat)
    eye.position.set(side * 20, 2, 46)
    const glint = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), shine)
    glint.position.set(side * 20 + 2, 6, 50.5)
    const cheek = blob(9, 6, 3, new THREE.MeshStandardMaterial({ color: BLUSH, roughness: 1, transparent: true, opacity: 0.75 }))
    cheek.position.set(side * 34, -10, 38)
    cheek.castShadow = false
    head.add(eye, glint, cheek)
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(5, 1.6, 6, 12, Math.PI), eyeMat)
  mouth.position.set(0, -10, 49)
  mouth.rotation.z = Math.PI
  head.add(mouth)

  const antL = antenna(-1)
  antL.position.set(-16, 38, -8)
  const antR = antenna(1)
  antR.position.set(16, 38, -8)
  head.add(antL, antR)

  return { root, body, head, legL, legR, armL, armR, tail, antL, antR }
}

/**
 * Pose the guide. `phase` runs 0..1 over one walk cycle; `walking` blends the
 * walk in (0 standing, 1 walking). The same numbers drive the live model and the bake.
 */
export function poseGuide(g: Guide, phase: number, walking: number, time = 0): void {
  const s = Math.sin(phase * Math.PI * 2)
  const c = Math.cos(phase * Math.PI * 2)
  const breathe = Math.sin(time * Math.PI * 2 / 2.4)
  g.body.position.y = walking * Math.abs(s) * 8 + (1 - walking) * breathe * 1.2
  g.body.rotation.z = walking * s * 0.05
  g.head.rotation.z = walking * -s * 0.05 + (1 - walking) * breathe * 0.03
  g.legL.rotation.x = walking * s * 0.55
  g.legR.rotation.x = walking * -s * 0.55
  g.armL.rotation.x = walking * -s * 0.5
  g.armR.rotation.x = walking * s * 0.5
  g.tail.rotation.y = walking * c * 0.35
  g.antL.rotation.z = walking * c * 0.08
  g.antR.rotation.z = walking * -c * 0.08
}

/** A roof shape: a triangle `depth` front to back and `height` tall, `width` along x, base at y 0. */
function prism(width: number, height: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-depth / 2, 0), new THREE.Vector2(depth / 2, 0), new THREE.Vector2(0, height)])
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
  geo.rotateY(Math.PI / 2)
  geo.translate(-width / 2, 0, 0)
  return geo
}

/** A small cottage: walls, a pitched roof with snow, a door and a lit window. */
export function buildHouse(): THREE.Group {
  const house = new THREE.Group()
  const wall = new THREE.Mesh(new THREE.BoxGeometry(200, 130, 150), new THREE.MeshStandardMaterial({ color: 0xc98f5c, roughness: 0.9 }))
  wall.position.y = 65
  const roof = new THREE.Mesh(prism(230, 70, 180), new THREE.MeshStandardMaterial({ color: 0x9a4b3b, roughness: 0.85 }))
  roof.position.y = 130
  const snow = new THREE.Mesh(prism(234, 44, 112), new THREE.MeshStandardMaterial({ color: 0xf6f8ff, roughness: 1 }))
  snow.position.y = 160
  const door = new THREE.Mesh(new THREE.BoxGeometry(44, 76, 4), new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 0.9 }))
  door.position.set(-40, 38, 76)
  const pane = new THREE.Mesh(
    new THREE.BoxGeometry(46, 40, 4),
    new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb84a, emissiveIntensity: 0.6 }),
  )
  pane.position.set(46, 74, 76)
  for (const m of [wall, roof, snow, door, pane]) {
    m.castShadow = true
    m.receiveShadow = true
    house.add(m)
  }
  // Turned a little, as the painted houses are, so the roof and a side wall show.
  house.rotation.y = -0.5
  return house
}

/** One light for everything, from the upper left and a little in front (the style bible's key light). */
export function addLights(scene: THREE.Scene, shadowSize: number): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a7a66, 1.5))
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4)
  sun.position.set(-380, 900, 300)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  const cam = sun.shadow.camera
  cam.left = -shadowSize
  cam.right = shadowSize
  cam.top = shadowSize
  cam.bottom = -shadowSize
  cam.near = 10
  cam.far = 3000
  sun.shadow.bias = -0.0015
  scene.add(sun, sun.target)
  return sun
}

/** A ground that shows only the shadows falling on it, so the painted ground shows through. */
export function shadowCatcher(size: number): THREE.Mesh {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity: 0.3 }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  return ground
}

/** The map is seen from above at this angle (degrees), like the painted map. */
export const PITCH_DEG = 35
const PITCH = (PITCH_DEG * Math.PI) / 180

/**
 * An orthographic camera looking down at the ground at PITCH, `w` by `h` px.
 * A ground point (X, 0, Z) lands on screen at x = X, y = Z * sin(pitch), from the middle.
 */
export function mapCamera(w: number, h: number): THREE.OrthographicCamera {
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 6000)
  const d = 2500
  cam.position.set(0, d * Math.sin(PITCH), d * Math.cos(PITCH))
  cam.lookAt(0, 0, 0)
  return cam
}

/** Screen offset from the middle (px) to the ground point under it. */
export function groundFromScreen(dx: number, dy: number): { x: number; z: number } {
  return { x: dx, z: dy / Math.sin(PITCH) }
}

/** The ground direction of a screen-space move, as the model's yaw (0 faces the viewer). */
export function yawFromScreen(vx: number, vy: number): number {
  return Math.atan2(vx, vy / Math.sin(PITCH))
}
