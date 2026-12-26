/** Types for scripts/budget.mjs (used by tests/unit/budget.test.ts). */
export interface KindTotal {
  files: number;
  bytes: number;
}

export interface Tally {
  files: number;
  bytes: number;
  arrival: Record<string, number>;
  /** The first download by kind: 'voice', 'place pictures', 'map tiles', 'code'... (KINDS). */
  kinds: Record<string, KindTotal>;
}

export const BUDGET: { maxBytes: number; maxArrivalBytesPerHub: number };
export const KINDS: string[];
export function precacheUrls(sw: string): string[];
export function kindOf(url: string): string;
export function tally(files: readonly { url: string; bytes: number }[]): Tally;
export function budgetReport(t: Tally): string[];
export function budgetProblems(t: Pick<Tally, 'files' | 'bytes' | 'arrival'>): string[];
export function mb(bytes: number): string;
