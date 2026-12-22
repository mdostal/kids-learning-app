/** Types for tools/devmap/apply.mjs (used by tests/unit/devmapApply.test.ts). */
export interface ApplyResult {
  /** The summary lines, as printed. */
  summary: string[];
  /** Repo-relative files written (or, in a dry run, that would be). */
  changedFiles: string[];
  /** Set when the export is already listed in devMapBaked.json `bakes` (and `force` was not given). */
  alreadyBaked?: boolean;
  /** devMapBaked.json `props` as written (or, in a dry run, as it would be): each prop's place, spin, size and ground turn. */
  props?: Record<string, { x: number; y: number; rotation?: number; scale?: number; ground?: number }>;
}

export function applyExport(
  file: string,
  opts?: { dry?: boolean; date?: string | null; force?: boolean; log?: (line: string) => void },
): Promise<ApplyResult>;
