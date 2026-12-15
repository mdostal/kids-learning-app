/**
 * The "round creature" body plan: ONE skeleton + clip library shared by the
 * whole cast. Each cast member is a skin (its own textures) on this rig, so
 * every clip works for every character (docs/lantern/cast.md, "One body plan").
 *
 * Coordinates are art px at 1x, y down, root at the feet. A new character
 * is a new skin (its own texture keys), never a new rig.
 */
import type { RigInput } from '../puppet/schema'

export const DEFAULT_SKIN = 'lantern' as const
export const CAST_SKINS = ['lantern', 'nubbin', 'wick', 'glim', 'pipkin', 'puff', 'sprout', 'plum', 'pip', 'bramble', 'panda', 'ember'] as const
export type CastSkin = (typeof CAST_SKINS)[number]

/**
 * Every part picture is stored at GUIDE_TEXELS texture px per art px (written by
 * tools/lantern/guide/parts.py and tools/lantern/cast/parts.py), so every
 * attachment draws at 1 / GUIDE_TEXELS. At the guide's largest in-app size on a
 * 2x screen that is about one texture px per screen px: never stretched, never
 * shrunk enough to break up (PANT-2038).
 */
export const GUIDE_TEXELS = 2
const S = 1 / GUIDE_TEXELS

function shared3dFaces(eyeY = -2, mouthY = -4, eyeStyle: 'bead' | 'large' = 'bead') {
  const face3d = (slotName: string, tex: string, y = 0) => [slotName, { texture: `face3d.${tex}`, sx: S, sy: S, y }] as const
  const eyePrefix = eyeStyle === 'large' ? 'eye_large' : 'eye'
  // All eye pictures share one size and middle, so a blink changes the shape, never the place.
  return Object.fromEntries([
    face3d('eye.open', `${eyePrefix}_open`, eyeY),
    face3d('eye.half', `${eyePrefix}_half`, eyeY),
    face3d('eye.closed', `${eyePrefix}_closed`, eyeY),
    face3d('eye.happy', `${eyePrefix}_happy`, eyeY),
    face3d('eye.wide', `${eyePrefix}_wide`, eyeY),
    face3d('mouth.rest', 'mouth_rest', mouthY),
    face3d('mouth.A', 'mouth_A', mouthY + 2),
    face3d('mouth.E', 'mouth_E', mouthY + 1),
    face3d('mouth.O', 'mouth_O', mouthY + 2),
    face3d('mouth.M', 'mouth_M', mouthY + 1),
  ])
}

/** Shared body-plan skin builder for the Family A friends and redrawn Nubbin (PANT-2142). */
function plushFriendSkin(
  id: 'nubbin' | 'puff' | 'sprout' | 'plum' | 'pip',
  eyeStyle: 'bead' | 'large',
  ear: { x: number; y: number; ox?: number; oy: number; rot?: number },
) {
  const earOx = ear.ox ?? 0.72;
  const earRot = ear.rot ?? 0;
  return {
    body: { texture: `${id}.body`, y: -32, sx: S, sy: S },
    belly: null,
    head: { texture: `${id}.head`, y: -52, sx: S, sy: S },
    earL: { texture: `${id}.earL`, x: ear.x, y: ear.y, ox: earOx, oy: ear.oy, sx: S, sy: S, rot: earRot },
    earR: { texture: `${id}.earR`, x: -ear.x, y: ear.y, ox: 1 - earOx, oy: ear.oy, sx: S, sy: S, rot: -earRot },
    armL: { texture: `${id}.armL`, x: 16, y: 0, ox: 0.63, oy: 0.15, sx: S, sy: S },
    armR: { texture: `${id}.armR`, x: -16, y: 0, ox: 0.37, oy: 0.15, sx: S, sy: S },
    legL: { texture: `${id}.legL`, y: -10, ox: 0.5, oy: 0.13, sx: S, sy: S },
    legR: { texture: `${id}.legR`, y: -10, ox: 0.5, oy: 0.13, sx: S, sy: S },
    tail: { texture: `${id}.tail`, x: 10, y: 12, ox: 0.84, oy: 0.52, sx: S, sy: S },
    cheekL: null,
    cheekR: null,
    scarf: null,
    ...shared3dFaces(-2, -4, eyeStyle),
  }
}

/**
 * Default Hero #1 ('lantern'): real 3D rendered plush parts sliced via
 * `dostal-tools art slice-parts` into public/assets/lantern/characters/lantern/
 * paired with the shared 3D Pixar-style face stickers in public/assets/lantern/faces/.
 */
function lanternSkin() {
  return {
    body: { texture: 'lantern.body', y: -32, sx: S, sy: S },
    belly: null,
    head: { texture: 'lantern.head', y: -52, sx: S, sy: S },
    earL: { texture: 'lantern.earL', x: 18, y: 12, ox: 0.89, oy: 0.96, sx: S, sy: S },
    earR: { texture: 'lantern.earR', x: -18, y: 12, ox: 0.11, oy: 0.96, sx: S, sy: S },
    armL: { texture: 'lantern.armL', x: 15, y: 0, ox: 0.63, oy: 0.15, sx: S, sy: S },
    armR: { texture: 'lantern.armR', x: -15, y: 0, ox: 0.37, oy: 0.15, sx: S, sy: S },
    legL: { texture: 'lantern.legL', y: -10, ox: 0.5, oy: 0.13, sx: S, sy: S },
    legR: { texture: 'lantern.legR', y: -10, ox: 0.5, oy: 0.13, sx: S, sy: S },
    tail: { texture: 'lantern.tail', x: 10, y: 14, ox: 0.88, oy: 0.55, sx: S, sy: S },
    cheekL: null,
    cheekR: null,
    scarf: { texture: 'lantern.scarf', y: -49, ox: 0.5, oy: 0.34, sx: S, sy: S },
    ...shared3dFaces(-2, -4),
  }
}

/**
 * Bramble the Red Fox ('bramble', Family B — Pine Forest): real 3D rendered
 * fuzzy baby fox parts sliced via `dostal-tools art slice-parts`.
 */
function brambleSkin() {
  return {
    body: { texture: 'bramble.body', y: -32, sx: S, sy: S },
    belly: null,
    head: { texture: 'bramble.head', y: -46, sx: S, sy: S },
    earL: { texture: 'bramble.earL', x: 13, y: 27, ox: 0.68, oy: 0.85, sx: S, sy: S, rot: 2 },
    earR: { texture: 'bramble.earR', x: -13, y: 27, ox: 0.32, oy: 0.85, sx: S, sy: S, rot: -2 },
    armL: { texture: 'bramble.armL', x: 20, y: 2, ox: 0.72, oy: 0.16, sx: S, sy: S, rot: -5 },
    armR: { texture: 'bramble.armR', x: -20, y: 2, ox: 0.28, oy: 0.16, sx: S, sy: S, rot: 5 },
    legL: { texture: 'bramble.legL', y: -8, ox: 0.5, oy: 0.14, sx: S, sy: S },
    legR: { texture: 'bramble.legR', y: -8, ox: 0.5, oy: 0.14, sx: S, sy: S },
    tail: { texture: 'bramble.tail', x: 16, y: 10, ox: 0.11, oy: 0.45, sx: -S, sy: S },
    cheekL: null,
    cheekR: null,
    scarf: null,
    ...shared3dFaces(-4, 8),
  }
}

export const roundCreature: RigInput = {
  puppetVersion: 2,
  name: 'round-creature',
  bones: [
    { id: 'root', x: 0, y: 0 },
    { id: 'body', parent: 'root', x: 0, y: -40 },
    { id: 'head', parent: 'body', x: 0, y: -73 },
    { id: 'earL', parent: 'head', x: -38, y: -92, rot: -12 },
    { id: 'earR', parent: 'head', x: 38, y: -92, rot: 12 },
    { id: 'eyeL', parent: 'head', x: -24, y: -55 },
    { id: 'eyeR', parent: 'head', x: 24, y: -55 },
    { id: 'mouth', parent: 'head', x: 0, y: -26 },
    { id: 'armL', parent: 'body', x: -54, y: -66, rot: 14 },
    { id: 'armR', parent: 'body', x: 54, y: -66, rot: -14 },
    { id: 'legL', parent: 'root', x: -22, y: -38 },
    { id: 'legR', parent: 'root', x: 22, y: -38 },
    // The tail sits behind the body: the turn swings it out to the side the puppet has its back to.
    { id: 'tail', parent: 'body', x: 0, y: -14 },
    // The scarf has its own bone so it can turn a little with the chest.
    { id: 'scarf', parent: 'body', x: 0, y: 0 },
  ],
  slots: [
    { id: 'tail', bone: 'tail', z: 0, attachment: 'tail' },
    { id: 'legL', bone: 'legL', z: 1, attachment: 'legL' },
    { id: 'legR', bone: 'legR', z: 1, attachment: 'legR' },
    { id: 'body', bone: 'body', z: 3, attachment: 'body' },
    { id: 'belly', bone: 'body', z: 4, attachment: 'belly' },
    { id: 'armL', bone: 'armL', z: 5, attachment: 'armL' },
    { id: 'armR', bone: 'armR', z: 5, attachment: 'armR' },
    { id: 'earL', bone: 'earL', z: 6, attachment: 'earL' },
    { id: 'earR', bone: 'earR', z: 6, attachment: 'earR' },
    // The scarf goes round the neck: over the body and arms, under the chin.
    { id: 'scarf', bone: 'scarf', z: 6, attachment: 'scarf' },
    { id: 'hat', bone: 'head', z: 12, attachment: null },
    { id: 'mittenL', bone: 'armL', z: 8, attachment: null },
    { id: 'mittenR', bone: 'armR', z: 8, attachment: null },
    { id: 'head', bone: 'head', z: 7, attachment: 'head' },
    { id: 'cheekL', bone: 'head', z: 9, attachment: 'cheekL' },
    { id: 'cheekR', bone: 'head', z: 9, attachment: 'cheekR' },
    { id: 'eyeL', bone: 'eyeL', z: 10, attachment: 'eye.open' },
    { id: 'eyeR', bone: 'eyeR', z: 10, attachment: 'eye.open' },
    { id: 'mouth', bone: 'mouth', z: 10, attachment: 'mouth.rest' },
  ],
  skins: {
    lantern: lanternSkin(),
    nubbin: plushFriendSkin('nubbin', 'large', { x: -19, y: 28, ox: 0.58, oy: 0.22, rot: 10 }),
    wick: lanternSkin(),
    glim: lanternSkin(),
    pipkin: { ...lanternSkin(), ...shared3dFaces(-2, -4, 'large') },
    puff: plushFriendSkin('puff', 'large', { x: 10, y: 18, oy: 0.84 }),
    sprout: plushFriendSkin('sprout', 'bead', { x: 14, y: 20, oy: 0.88 }),
    plum: plushFriendSkin('plum', 'large', { x: 12, y: 18, oy: 0.88 }),
    pip: plushFriendSkin('pip', 'bead', { x: 14, y: 20, oy: 0.86 }),
    bramble: brambleSkin(),
    panda: { ...brambleSkin(), ...shared3dFaces(-4, 8, 'large') },
    ember: { ...brambleSkin(), ...shared3dFaces(-4, 8, 'large') },
  },
  clips: {
    idle: {
      duration: 2.4,
      loop: true,
      bones: {
        body: { sy: [[0, 1], [1.2, 1.035], [2.4, 1]], sx: [[0, 1], [1.2, 0.985], [2.4, 1]] },
        head: { rot: [[0, -2], [1.2, 2.5], [2.4, -2]], y: [[0, 0], [1.2, -2], [2.4, 0]] },
        armL: { rot: [[0, 0], [1.2, 4], [2.4, 0]] },
        armR: { rot: [[0, 0], [1.2, -4], [2.4, 0]] },
      },
    },
    walk: {
      duration: 0.64,
      loop: true,
      bones: {
        root: { y: [[0, 0], [0.16, -9, 'out'], [0.32, 0, 'in'], [0.48, -9, 'out'], [0.64, 0, 'in']] },
        body: { rot: [[0, -3], [0.32, 3], [0.64, -3]], sy: [[0, 0.97], [0.16, 1.03], [0.32, 0.97], [0.48, 1.03], [0.64, 0.97]] },
        head: { rot: [[0, 3], [0.32, -3], [0.64, 3]], y: [[0, 1], [0.16, -2], [0.32, 1], [0.48, -2], [0.64, 1]] },
        legL: { rot: [[0, -26], [0.32, 26], [0.64, -26]], y: [[0, -4], [0.16, 0], [0.32, -2], [0.48, -6], [0.64, -4]] },
        legR: { rot: [[0, 26], [0.32, -26], [0.64, 26]], y: [[0, -2], [0.16, -6], [0.32, -4], [0.48, 0], [0.64, -2]] },
        armL: { rot: [[0, 24], [0.32, -24], [0.64, 24]] },
        armR: { rot: [[0, -24], [0.32, 24], [0.64, -24]] },
      },
    },
    held: {
      duration: 0.9,
      loop: true,
      bones: {
        armL: { rot: [[0, 70], [0.45, 85], [0.9, 70]] },
        armR: { rot: [[0, -70], [0.45, -85], [0.9, -70]] },
        legL: { rot: [[0, 12], [0.45, -6], [0.9, 12]] },
        legR: { rot: [[0, -6], [0.45, 12], [0.9, -6]] },
        head: { rot: [[0, -4], [0.45, 4], [0.9, -4]] },
      },
      slots: { eyeL: [[0, 'eye.wide']], eyeR: [[0, 'eye.wide']], mouth: [[0, 'mouth.O']] },
    },
    // Lifted off the ground by the finger: arms out like wings, legs trailing, a happy look.
    fly: {
      duration: 0.8,
      loop: true,
      bones: {
        root: { y: [[0, 0], [0.4, -7, 'out'], [0.8, 0, 'in']] },
        body: { rot: [[0, 8], [0.4, 3], [0.8, 8]], sy: [[0, 1.03], [0.4, 1], [0.8, 1.03]] },
        head: { rot: [[0, -7], [0.4, -2], [0.8, -7]] },
        armL: { rot: [[0, 125], [0.4, 145], [0.8, 125]] },
        armR: { rot: [[0, -125], [0.4, -145], [0.8, -125]] },
        legL: { rot: [[0, -16], [0.4, -30], [0.8, -16]] },
        legR: { rot: [[0, 20], [0.4, 34], [0.8, 20]] },
      },
      slots: { eyeL: [[0, 'eye.happy']], eyeR: [[0, 'eye.happy']], mouth: [[0, 'mouth.E']] },
    },
    wave: {
      duration: 1.7,
      bones: {
        armR: { rot: [[0, 0], [0.25, -150, 'back'], [0.5, -118], [0.75, -150], [1.0, -118], [1.25, -150], [1.7, 0, 'inOut']] },
        head: { rot: [[0, 0], [0.3, 7], [1.3, 7], [1.7, 0]] },
        body: { rot: [[0, 0], [0.3, -3], [1.3, -3], [1.7, 0]] },
      },
      slots: { mouth: [[0.1, 'mouth.E'], [1.4, 'mouth.rest']], eyeL: [[0.1, 'eye.happy'], [1.5, 'eye.open']], eyeR: [[0.1, 'eye.happy'], [1.5, 'eye.open']] },
    },
    cheer: {
      duration: 1.3,
      bones: {
        root: { y: [[0, 0], [0.12, 6], [0.42, -70, 'out'], [0.72, 0, 'in'], [0.82, 4], [0.95, 0]], sy: [[0, 1], [0.12, 0.86], [0.3, 1.08], [0.72, 1], [0.8, 0.88], [1.0, 1]] },
        armL: { rot: [[0, 0], [0.2, 150, 'back'], [1.0, 150], [1.3, 0]] },
        armR: { rot: [[0, 0], [0.2, -150, 'back'], [1.0, -150], [1.3, 0]] },
        legL: { rot: [[0.3, 0], [0.45, 18], [0.7, 0]] },
        legR: { rot: [[0.3, 0], [0.45, -18], [0.7, 0]] },
      },
      slots: { mouth: [[0.1, 'mouth.A'], [1.15, 'mouth.rest']], eyeL: [[0.1, 'eye.happy'], [1.2, 'eye.open']], eyeR: [[0.1, 'eye.happy'], [1.2, 'eye.open']] },
    },
    land: {
      duration: 0.55,
      bones: {
        armL: { rot: [[0, 40], [0.25, -10], [0.55, 0]] },
        armR: { rot: [[0, -40], [0.25, 10], [0.55, 0]] },
      },
      slots: { eyeL: [[0, 'eye.closed'], [0.3, 'eye.happy'], [0.5, 'eye.open']], eyeR: [[0, 'eye.closed'], [0.3, 'eye.happy'], [0.5, 'eye.open']], mouth: [[0, 'mouth.M'], [0.3, 'mouth.E'], [0.5, 'mouth.rest']] },
    },
    talk: {
      duration: 1.6,
      loop: true,
      bones: {
        head: { rot: [[0, 0], [0.4, 4], [0.8, -2], [1.2, 3], [1.6, 0]] },
        armR: { rot: [[0, 0], [0.5, -35], [1.1, -25], [1.6, 0]] },
      },
    },
    // Chilly friend moment (Story 1, PANT-2382): a gentle shivery wiggle, hugging one paw.
    shiver: {
      duration: 1.1,
      bones: {
        body: { rot: [[0, 0], [0.15, -5], [0.3, 5], [0.45, -5], [0.6, 5], [0.75, -3], [0.95, 2], [1.1, 0]], sy: [[0, 1], [0.3, 0.96], [0.75, 0.97], [1.1, 1]] },
        head: { rot: [[0, 0], [0.15, 4], [0.3, -4], [0.45, 4], [0.6, -4], [1.1, 0]] },
        armL: { rot: [[0, 0], [0.2, -32], [0.85, -32], [1.1, 0]] },
        armR: { rot: [[0, 0], [0.2, 42], [0.85, 42], [1.1, 0]] },
      },
      slots: { eyeL: [[0.1, 'eye.wide'], [0.95, 'eye.open']], eyeR: [[0.1, 'eye.wide'], [0.95, 'eye.open']], mouth: [[0.1, 'mouth.O'], [0.95, 'mouth.rest']] },
    },
    // Riding behind the guide on the sled (Story 1, PANT-2382): tucked legs, happy face.
    seat: {
      duration: 0.9,
      loop: true,
      bones: {
        body: { rot: [[0, -6], [0.45, -2], [0.9, -6]], sy: [[0, 0.96], [0.45, 1], [0.9, 0.96]] },
        head: { rot: [[0, 4], [0.45, -2], [0.9, 4]] },
        armL: { rot: [[0, 35], [0.45, 45], [0.9, 35]] },
        armR: { rot: [[0, -35], [0.45, -45], [0.9, -35]] },
        legL: { rot: [[0, -52], [0.45, -46], [0.9, -52]] },
        legR: { rot: [[0, 52], [0.45, 46], [0.9, 52]] },
      },
      slots: { eyeL: [[0, 'eye.happy']], eyeR: [[0, 'eye.happy']], mouth: [[0, 'mouth.E']] },
    },
  },
  springs: [
    { bone: 'earL', stiffness: 180, damping: 7, inertia: -0.03, heldGain: 1.6, limit: 40 },
    { bone: 'earR', stiffness: 180, damping: 7, inertia: -0.03, heldGain: 1.6, limit: 40 },
    { bone: 'tail', stiffness: 120, damping: 5, inertia: -0.04, heldGain: 1.4, limit: 50 },
    { bone: 'legL', stiffness: 90, damping: 6, inertia: 0.035, heldGain: 2.2, limit: 45 },
    { bone: 'legR', stiffness: 85, damping: 6, inertia: 0.035, heldGain: 2.2, limit: 45 },
    { bone: 'armL', stiffness: 110, damping: 7, inertia: 0.02, heldGain: 1.8, limit: 35 },
    { bone: 'armR', stiffness: 105, damping: 7, inertia: 0.02, heldGain: 1.8, limit: 35 },
  ],
  // The art is a front view. Facing left or right turns the body about 36 degrees: the face slides
  // that way and the far eye narrows, the near arm crosses in front and the far arm goes behind,
  // and the tail swings out behind (tests/unit/puppet.test.ts).
  // Bramble's nose is painted on his head, so his face cannot slide yet: he stays as drawn.
  turn: {
    angle: 36,
    skins: ['lantern', 'nubbin', 'puff', 'sprout', 'plum', 'pip'],
    bones: {
      // The head leads the turn; the eyes keep clear of the head's edge (the far eye's rim stays about 11 px inside).
      head: { depth: 16 },
      eyeL: { depth: 42, flatten: 0.65 },
      eyeR: { depth: 42, flatten: 0.65 },
      mouth: { depth: 44, flatten: 0.4 },
      // The antennae sit a little behind the middle, so they slide against the face.
      earL: { depth: -16 },
      earR: { depth: -16 },
      armL: { depth: 0, farZ: 2 },
      armR: { depth: 0, farZ: 2 },
      legL: { depth: 0 },
      legR: { depth: 0 },
      scarf: { depth: 14 },
      // 85.065 * sin(36 degrees) = 50: where the tail is drawn for a skin that does not turn (the fox).
      tail: { depth: -85.065, trails: true },
    },
  },
  blink: { slots: ['eyeL', 'eyeR'], open: 'eye.open', half: 'eye.half', closed: 'eye.closed', every: [2.2, 5.5], length: 0.16 },
  mouth: { slot: 'mouth', visemes: { rest: 'mouth.rest', A: 'mouth.A', E: 'mouth.E', O: 'mouth.O', M: 'mouth.M' } },
}
