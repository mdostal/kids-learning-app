/** Types for scripts/frame-checks.mjs (used by tests/unit/frameChecks.test.ts). */
import type { Rgba } from './png.mjs';

export type Tear = { kind: 'edge' | 'band'; y: number; rows: number; coverage: number };
export const TEAR: { edge: number; coverage: number; agree: number; bandLuma: number; bandSpread: number; bandRows: number; bandMaxShare: number };
export function luma(img: Rgba): Float32Array;
export function crop(img: Rgba, box: { x: number; y: number; w: number; h: number }): Rgba;
export function findTears(img: Rgba, opts?: Partial<typeof TEAR>): Tear[];
export const FRAME_EDGES: Record<string, number[]>;
export function realTears(tears: Tear[], step: string, scale?: number): Tear[];
export function spread(img: Rgba): number;
export function isBlank(img: Rgba, maxSpread?: number): boolean;
export function motion(a: Rgba, b: Rgba, step?: number): number;
export function guideCompare(ref: Rgba, app: Rgba, shift?: number): { diff: number; sharp: number; offset: [number, number]; pixels: number };
