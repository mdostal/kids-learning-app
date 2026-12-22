/** Types for tools/story/spend.mjs (used by tests/unit/story.test.ts). */
export interface Commit {
  sha?: string;
  day: string;
  author: string;
  coAuthors?: string[];
  added: number;
  removed: number;
}
export interface Usage {
  day: string;
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m?: number;
  cacheWrite1h?: number;
  fast?: boolean;
}
export interface Deployment {
  day: string;
  target?: string;
  state?: string;
}
export interface TokenCounts {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}
export interface SpendDay {
  date: string;
  commits: number;
  linesAdded: number;
  linesRemoved: number;
  mergedPrs: number;
  makers: Record<string, number>;
  prBranches: Record<string, number>;
  tokens: Record<string, TokenCounts & { replies: number }>;
  tokenTotals: TokenCounts;
  replies: number;
  usdEstimate: number;
  deployments: { total: number; production: number; preview: number; error: number };
  imageGenerations: number;
}
export interface Spend {
  version: 1;
  generated: string;
  notes: string[];
  sources: Record<string, string>;
  prices: { checked: string; source: string; unpricedModels: string[] };
  totals: {
    days: number;
    from: string | null;
    to: string | null;
    commits: number;
    linesAdded: number;
    linesRemoved: number;
    mergedPrs: number;
    deployments: number;
    productionDeployments: number;
    imageGenerations: number;
    replies: number;
    fastReplies: number;
    tokens: TokenCounts;
    tokensByModel: Record<string, TokenCounts & { replies: number }>;
    usdEstimate: number;
    makers: Record<string, number>;
    prBranches: Record<string, number>;
    imageModels: Record<string, number>;
  };
  days: SpendDay[];
}

export const PRICES: { checked: string; source: string; models: Record<string, Record<string, unknown>> };
export const GIT_FORMAT: string;
export function priceRow(model: string): Record<string, unknown> | null;
export function priceUsage(model: string, u: Partial<Usage>): number | null;
export function classifyCommit(c: { author: string; coAuthors?: string[] }): string[];
export function classifyBranch(branch: string): string;
export function parseGitLog(text: string): (Commit & { sha: string; coAuthors: string[] })[];
export function usageFromLines(lines: string[], seen?: Set<string>): Usage[];
export function transcriptMatches(folderName: string, head: string, project?: string): boolean;
export function parseVercelLs(text: string): { rows: { ageMs: number; state: string; target: string }[]; next: number | null };
export function datePages(pages: { rows: { ageMs: number; state: string; target: string }[]; next: number | null }[], now: number): Deployment[];
export function normDay(value: unknown): string;
export function imagesFromProvenance(input: {
  manifest?: { files?: Record<string, Record<string, unknown>> } | null;
  metas?: Record<string, unknown>[];
  addedOn?: Record<string, string>;
}): { day: string; model: string }[];
export function buildSpend(input: {
  commits?: Commit[];
  prs?: { mergedAt: string; headRefName?: string }[];
  usage?: Usage[];
  deployments?: Deployment[];
  images?: { day: string; model: string }[];
  sources?: Record<string, string>;
  generated?: string;
}): Spend;
export function toCsv(spend: Spend): string;
