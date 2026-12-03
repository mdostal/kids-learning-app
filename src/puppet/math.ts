/** 2D affine maths in canvas order [a, b, c, d, e, f]. Angles in degrees at the API edge. */
export type Mat = [number, number, number, number, number, number]

export const DEG = Math.PI / 180

export const identity = (): Mat => [1, 0, 0, 1, 0, 0]

export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]

/** translate · rotate(deg) · scale — the local transform of a bone or attachment. */
export function trs(x: number, y: number, rotDeg: number, sx: number, sy: number): Mat {
  const r = rotDeg * DEG
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [c * sx, s * sx, -s * sy, c * sy, x, y]
}

export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]

/**
 * Split a matrix into position, rotation (deg) and scale for engines whose
 * sprites have no skew (Phaser Image). Skew is dropped; rigs keep
 * non-uniform scale on leaf attachments or on bones without rotated children.
 */
export function decompose(m: Mat): { x: number; y: number; rot: number; sx: number; sy: number } {
  const sx = Math.hypot(m[0], m[1])
  const rot = Math.atan2(m[1], m[0])
  const det = m[0] * m[3] - m[1] * m[2]
  const sy = sx === 0 ? 0 : det / sx
  return { x: m[4], y: m[5], rot: rot / DEG, sx, sy }
}
