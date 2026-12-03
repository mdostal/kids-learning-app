/** Sampling keyframed clips. Pure. */
import type { Channel, Clip, Ease, Key } from './schema'

export function ease(kind: Ease, k: number): number {
  const t = Math.min(1, Math.max(0, k))
  switch (kind) {
    case 'linear':
      return t
    case 'in':
      return t * t
    case 'out':
      return 1 - (1 - t) * (1 - t)
    case 'inOut':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    case 'step':
      return t < 1 ? 0 : 1
    case 'back': {
      // overshoot, then settle (cartoon "pop")
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
  }
}

/** Value of a key track at time t. Before the first key: its value; after the last: the last value. Keys must be sorted by t. */
export function sampleKeys(keys: readonly Key[], t: number): number {
  const first = keys[0]
  if (!first) return 0
  if (t <= first[0]) return first[1]
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]!
    if (t <= b[0]) {
      const a = keys[i - 1]!
      const span = b[0] - a[0]
      const k = span <= 0 ? 1 : (t - a[0]) / span
      return a[1] + (b[1] - a[1]) * ease(b[2] ?? 'inOut', k)
    }
  }
  return keys[keys.length - 1]![1]
}

/** Clip-local time: loops wrap, one-shots hold their last frame. */
export function clipTime(clip: Pick<Clip, 'duration' | 'loop'>, elapsed: number): number {
  if (elapsed <= 0) return 0
  return clip.loop ? elapsed % clip.duration : Math.min(elapsed, clip.duration)
}

export type ChannelOffsets = Partial<Record<Channel, number>>

/** Every bone's channel values at clip time t (rot/x/y are offsets; sx/sy are multipliers). */
export function sampleClip(clip: Clip, t: number): Map<string, ChannelOffsets> {
  const out = new Map<string, ChannelOffsets>()
  for (const [bone, tracks] of Object.entries(clip.bones)) {
    const o: ChannelOffsets = {}
    for (const [ch, keys] of Object.entries(tracks) as [Channel, Key[] | undefined][]) {
      if (keys) o[ch] = sampleKeys(keys, t)
    }
    out.set(bone, o)
  }
  return out
}

/** The attachment a slot shows at clip time t (undefined when the clip has no key for it yet). */
export function sampleSlot(keys: readonly [number, string | null][], t: number): string | null | undefined {
  let cur: string | null | undefined
  for (const [kt, a] of keys) {
    if (kt <= t) cur = a
    else break
  }
  return cur
}
