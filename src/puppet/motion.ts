/** Procedural motion: springs, seeded blinks, visemes from word timings. Pure and deterministic. */
import type { Viseme, WordTiming } from './schema'

// ─── damped spring (one angle) ──────────────────────────────────────────────

export interface SpringState {
  angle: number
  vel: number
}

export interface SpringParams {
  stiffness: number
  damping: number
  limit: number
}

/** Fixed sub-step so results don't depend on frame rate. */
export const SPRING_DT = 1 / 240

/** Advance a spring by dt seconds under an external drive (deg/s^2). Semi-implicit Euler, fixed sub-steps. */
export function stepSpring(s: SpringState, p: SpringParams, drive: number, dt: number): SpringState {
  let { angle, vel } = s
  let left = dt
  while (left > 1e-9) {
    const h = Math.min(SPRING_DT, left)
    vel += (-p.stiffness * angle - p.damping * vel + drive) * h
    angle += vel * h
    if (angle > p.limit) {
      angle = p.limit
      if (vel > 0) vel = 0
    } else if (angle < -p.limit) {
      angle = -p.limit
      if (vel < 0) vel = 0
    }
    left -= h
  }
  return { angle, vel }
}

// ─── seeded randomness ──────────────────────────────────────────────────────

/** mulberry32: a small, fast, seeded PRNG in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Blink start times in [0, until), spaced by a seeded draw from [min, max]. */
export function blinkTimes(seed: number, every: readonly [number, number], until: number): number[] {
  const r = rng(seed)
  const out: number[] = []
  let t = every[0] + r() * (every[1] - every[0])
  while (t < until) {
    out.push(t)
    t += every[0] + r() * (every[1] - every[0])
  }
  return out
}

/** Eye state at time t given blink start times: 'open' | 'half' | 'closed'. */
export function eyeAt(t: number, starts: readonly number[], length: number): 'open' | 'half' | 'closed' {
  for (const s of starts) {
    if (t < s) break
    const k = (t - s) / length
    if (k < 1) return k < 0.25 || k > 0.75 ? 'half' : 'closed'
  }
  return 'open'
}

// ─── visemes from words ─────────────────────────────────────────────────────

/** Letter (or digraph) -> mouth shape. A child-cartoon reduction of the usual visemes. */
function letterViseme(ch: string): Viseme {
  if ('ai'.includes(ch)) return 'A'
  if ('ey'.includes(ch)) return 'E'
  if ('ouw'.includes(ch)) return 'O'
  if ('mbp'.includes(ch)) return 'M'
  return 'E'
}

/**
 * Turn word timings into a mouth track: [[t, viseme], ...] sorted by t.
 * Each word's letters (silent letters dropped) share the word's time;
 * repeated shapes merge; the mouth rests between words and at the end.
 */
export function visemeTrack(words: readonly WordTiming[]): [number, Viseme][] {
  const out: [number, Viseme][] = []
  const push = (t: number, v: Viseme) => {
    const last = out[out.length - 1]
    if (last && last[1] === v) return
    if (last && Math.abs(last[0] - t) < 1e-9) out[out.length - 1] = [t, v]
    else out.push([t, v])
  }
  for (const w of words) {
    const letters = w.w
      .toLowerCase()
      .replace(/[^a-z]/g, '')
      .replace(/e$/, '') // silent final e
      .replace(/(.)\1+/g, '$1') // doubled letters sound once
    if (!letters || w.t1 <= w.t0) continue
    const step = (w.t1 - w.t0) / letters.length
    for (let i = 0; i < letters.length; i++) push(w.t0 + i * step, letterViseme(letters[i]!))
    push(w.t1, 'rest')
  }
  return out
}

/** Viseme at time t from a track (rest before the first key). */
export function visemeAt(track: readonly [number, Viseme][], t: number): Viseme {
  let v: Viseme = 'rest'
  for (const [kt, kv] of track) {
    if (kt <= t) v = kv
    else break
  }
  return v
}
