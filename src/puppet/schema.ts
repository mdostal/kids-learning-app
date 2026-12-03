/**
 * Puppet rig format v2: a data-only 2D skeletal rig that agents write.
 *
 * Successor in spirit to flayr's c20 `rig.json` v1 (vector parts, dragon
 * channels, video-first). v2 is general and game-first:
 *
 *   skeleton   bones (setup pose, parent-first hierarchy) + slots (draw order,
 *              which bone a picture rides, which attachment shows by default)
 *   skins      named attachment sets: every cast member is a skin on ONE
 *              shared skeleton, so every clip works for every character
 *   clips      keyframed channel offsets from the setup pose (rot, x, y, sx,
 *              sy) plus slot attachment switches (eyes, mouths, hands)
 *   springs    procedural secondary motion (ears, tail, dangling limbs) driven
 *              by how the character is moved — the part keyframes can't do
 *   blink      seeded random blinks on eye slots
 *   mouth      viseme -> attachment map, driven by word timings
 *
 * Everything is plain JSON, validated here, so an agent can author, diff and
 * review it as text. Pure module: no DOM, no Phaser.
 */
import { z } from 'zod'

export const PUPPET_VERSION = 2 as const

export const CHANNELS = ['rot', 'x', 'y', 'sx', 'sy'] as const
export type Channel = (typeof CHANNELS)[number]

export const EASES = ['linear', 'in', 'out', 'inOut', 'step', 'back'] as const
export type Ease = (typeof EASES)[number]

export const VISEMES = ['rest', 'A', 'E', 'O', 'M'] as const
export type Viseme = (typeof VISEMES)[number]

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,47}$/, 'an id: a letter, then letters, digits, _ . or - (max 48)')
const num = z.number().finite()

/** [t, value] or [t, value, ease into this key]. */
const keySchema = z.union([z.tuple([num.min(0), num]), z.tuple([num.min(0), num, z.enum(EASES)])])
export type Key = z.infer<typeof keySchema>

const boneSchema = z.object({
  id,
  parent: id.optional(),
  x: num,
  y: num,
  rot: num.default(0),
  sx: num.default(1),
  sy: num.default(1),
})

const slotSchema = z.object({
  id,
  bone: id,
  /** Draw order: lower is further back. */
  z: z.number().int(),
  /** Attachment name shown in the setup pose (null = empty). */
  attachment: id.nullable(),
})

const attachmentSchema = z.object({
  texture: z.string().min(1).max(120),
  /** Placement in the bone's space. */
  x: num.default(0),
  y: num.default(0),
  rot: num.default(0),
  sx: num.default(1),
  sy: num.default(1),
  /** Texture origin, 0..1 (0.5, 0.5 = centre). */
  ox: z.number().min(0).max(1).default(0.5),
  oy: z.number().min(0).max(1).default(0.5),
})

const channelTracks = z.object(Object.fromEntries(CHANNELS.map((c) => [c, z.array(keySchema).min(1).optional()])) as Record<Channel, z.ZodOptional<z.ZodArray<typeof keySchema>>>).strict()

const clipSchema = z.object({
  duration: z.number().positive().max(60),
  loop: z.boolean().default(false),
  bones: z.record(id, channelTracks).default({}),
  /** slot -> [[t, attachment | null], ...] */
  slots: z.record(id, z.array(z.tuple([num.min(0), id.nullable()])).min(1)).default({}),
})

const springSchema = z.object({
  bone: id,
  /** Pull back to rest (1/s^2). */
  stiffness: z.number().positive().max(2000),
  /** Velocity damping (1/s). */
  damping: z.number().min(0).max(200),
  /** Degrees of swing per (px/s^2) of horizontal acceleration of the puppet. */
  inertia: num,
  /** Extra drive while held (dangling is livelier). */
  heldGain: z.number().min(0).max(10).default(1.5),
  /** Max swing either way (degrees). */
  limit: z.number().positive().max(180),
})

const blinkSchema = z.object({
  slots: z.array(id).min(1),
  open: id,
  half: id,
  closed: id,
  /** Seconds between blinks: [min, max]. */
  every: z.tuple([z.number().positive(), z.number().positive()]),
  /** Length of one blink (s). */
  length: z.number().positive().max(1).default(0.16),
})

/**
 * Turning to face left or right as a round body would, not as a flat card
 * flipped over. The art is one front view; each bone listed here says where
 * it sits around the body, and the runtime moves it as the body turns: parts
 * on the front (eyes, mouth) slide toward the way the puppet faces, parts on
 * the sides (arms) pass in front of or behind the body, a tail swings round
 * the back.
 */
const turnSchema = z.object({
  /** How far the body turns to face fully left or right, in degrees. 0 would never turn. */
  angle: z.number().positive().max(80),
  /**
   * The skins that turn this way; all of them when not set. A skin whose art
   * cannot (a nose painted on the head, which the eyes would slide away from)
   * is left out: it stays as drawn and the view flips it over instead.
   */
  skins: z.array(id).min(1).optional(),
  bones: z.record(
    id,
    z.object({
      /** How far in front (+) or behind (-) of its parent's middle the bone sits, in art px. */
      depth: num.default(0),
      /** How much the part narrows as it turns away from the viewer: 0 never, 1 like a flat sticker on a ball. */
      flatten: z.number().min(0).max(1).default(0),
      /** A part that trails behind (a tail): it is hidden when the puppet faces the viewer and mirrors with the side it faces. */
      trails: z.boolean().default(false),
      /** Draw order for this bone's slots while it is on the far side of the body. */
      farZ: z.number().int().optional(),
    }),
  ),
})

const mouthSchema = z.object({
  slot: id,
  visemes: z.object(Object.fromEntries(VISEMES.map((v) => [v, id])) as Record<Viseme, typeof id>),
})

export const rigSchema = z
  .object({
    puppetVersion: z.literal(PUPPET_VERSION),
    name: z.string().max(80),
    bones: z.array(boneSchema).min(1).max(64),
    slots: z.array(slotSchema).min(1).max(96),
    skins: z.record(id, z.record(id, attachmentSchema.nullable())),
    clips: z.record(id, clipSchema).default({}),
    springs: z.array(springSchema).default([]),
    blink: blinkSchema.optional(),
    mouth: mouthSchema.optional(),
    turn: turnSchema.optional(),
  })
  .superRefine((rig, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
    const bones = new Map<string, (typeof rig.bones)[number]>()
    rig.bones.forEach((b, i) => {
      if (bones.has(b.id)) issue(['bones', i, 'id'], `duplicate bone "${b.id}"`)
      bones.set(b.id, b)
    })
    rig.bones.forEach((b, i) => {
      if (b.parent !== undefined && !bones.has(b.parent)) issue(['bones', i, 'parent'], `unknown parent bone "${b.parent}"`)
      let cur = b.parent
      for (let steps = 0; cur !== undefined; steps++) {
        if (cur === b.id || steps > rig.bones.length) {
          issue(['bones', i, 'parent'], `bone "${b.id}" is part of a cycle`)
          break
        }
        cur = bones.get(cur)?.parent
      }
    })
    if (rig.bones.filter((b) => b.parent === undefined).length !== 1) issue(['bones'], 'exactly one root bone (no parent)')

    const slots = new Set<string>()
    const used = new Set<string>()
    rig.slots.forEach((s, i) => {
      if (slots.has(s.id)) issue(['slots', i, 'id'], `duplicate slot "${s.id}"`)
      slots.add(s.id)
      if (!bones.has(s.bone)) issue(['slots', i, 'bone'], `unknown bone "${s.bone}"`)
      if (s.attachment) used.add(s.attachment)
    })
    for (const [cid, clip] of Object.entries(rig.clips)) {
      for (const b of Object.keys(clip.bones)) if (!bones.has(b)) issue(['clips', cid, 'bones', b], `unknown bone "${b}"`)
      for (const [s, keys] of Object.entries(clip.slots)) {
        if (!slots.has(s)) issue(['clips', cid, 'slots', s], `unknown slot "${s}"`)
        for (const [, a] of keys) if (a) used.add(a)
      }
    }
    rig.springs.forEach((s, i) => {
      if (!bones.has(s.bone)) issue(['springs', i, 'bone'], `unknown bone "${s.bone}"`)
    })
    for (const b of Object.keys(rig.turn?.bones ?? {})) if (!bones.has(b)) issue(['turn', 'bones', b], `unknown bone "${b}"`)
    for (const s of rig.turn?.skins ?? []) if (!(s in rig.skins)) issue(['turn', 'skins'], `unknown skin "${s}"`)
    if (rig.blink) {
      rig.blink.slots.forEach((s) => slots.has(s) || issue(['blink', 'slots'], `unknown slot "${s}"`))
      used.add(rig.blink.open).add(rig.blink.half).add(rig.blink.closed)
      if (rig.blink.every[0] > rig.blink.every[1]) issue(['blink', 'every'], 'min must not exceed max')
    }
    if (rig.mouth) {
      if (!slots.has(rig.mouth.slot)) issue(['mouth', 'slot'], `unknown slot "${rig.mouth.slot}"`)
      for (const a of Object.values(rig.mouth.visemes)) used.add(a)
    }
    const skinIds = Object.keys(rig.skins)
    if (skinIds.length === 0) issue(['skins'], 'at least one skin')
    for (const sid of skinIds) {
      for (const a of used) if (!(a in rig.skins[sid]!)) issue(['skins', sid], `skin "${sid}" has no attachment "${a}"`)
    }
  })

export type Rig = z.infer<typeof rigSchema>
export type RigInput = z.input<typeof rigSchema>
export type Bone = Rig['bones'][number]
export type Slot = Rig['slots'][number]
export type Attachment = NonNullable<Rig['skins'][string][string]>
export type Clip = Rig['clips'][string]
export type Spring = Rig['springs'][number]

export class RigError extends Error {
  override name = 'RigError'
}

/** Validate a rig; throws RigError naming the first problem. */
export function parseRig(input: unknown): Rig {
  const r = rigSchema.safeParse(input)
  if (r.success) return r.data
  const first = r.error.issues[0]
  throw new RigError(`${first?.path.join('.') || 'rig'}: ${first?.message ?? 'invalid'}`)
}

export interface WordTiming {
  w: string
  t0: number
  t1: number
}
