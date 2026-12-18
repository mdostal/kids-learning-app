/** Types for scripts/vercel-safe.mjs (used by tests/unit/vercelSafe.test.ts). */
export const PROJECT: string;
export const SCOPE: string;
export function linkState(projectJson: unknown): 'ok' | 'link' | 'refuse';
export function redactTokens(text: string): string;
