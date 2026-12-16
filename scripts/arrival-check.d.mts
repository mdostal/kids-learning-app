/** Types for scripts/arrival-check.mjs (used by tests/unit/arrivalCheck.test.ts). */
import type { Rgba } from './png.mjs';

export const LIMITS: { maxBytes: number; minS: number; maxS: number; profile: string; level: number; maxMae: number; minSsim: number; border: number };
export function probeProblems(p: { codec?: string; profile?: string; level?: number; duration: number; bytes: number }): string[];
export function mae(a: Rgba, b: Rgba, border?: number): number;
export function ssim(a: Rgba, b: Rgba, border?: number): number;
