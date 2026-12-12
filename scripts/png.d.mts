/** Types for scripts/png.mjs (used by tests/unit/frameChecks.test.ts). */
export type Rgba = { width: number; height: number; data: Uint8ClampedArray };
export function decodePng(buf: Buffer): Rgba;
export function encodePng(img: Rgba): Buffer;
