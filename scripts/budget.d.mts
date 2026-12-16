/** Types for scripts/budget.mjs (used by tests/unit/budget.test.ts). */
export interface Tally {
  files: number;
  bytes: number;
  arrival: Record<string, number>;
}

export const BUDGET: { maxBytes: number; maxArrivalBytesPerHub: number };
export function precacheUrls(sw: string): string[];
export function tally(files: readonly { url: string; bytes: number }[]): Tally;
export function budgetProblems(t: Tally): string[];
export function mb(bytes: number): string;
