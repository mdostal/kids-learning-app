export declare const DEFAULT_MULTICA_PROJECT: string;
export declare const DEFAULT_GITHUB_REPO: string;

export interface ImportedContext {
  scene?: string;
  world?: string;
  zone?: string;
  worldTile?: string;
  activity?: string;
  village?: string;
  look?: string;
  view?: string;
  build?: string;
  renderer?: string;
  dpr?: number;
  viewport?: string;
  mode?: string;
  muted?: string;
  music?: string;
  url?: string;
  userAgent?: string;
  recentErrors?: string[];
}

export interface ImportedItem {
  id: string;
  createdAt?: string;
  category: string;
  severity: string;
  comment: string;
  screenshot?: string;
  width?: number;
  height?: number;
  annotated?: boolean;
  sentAt?: string | null;
  context?: ImportedContext;
}

export interface ParsedBundle {
  version: number;
  exportedAt: string;
  build: string;
  items: ImportedItem[];
}

export interface UnpackedRecord {
  index: number;
  item: ImportedItem;
  title: string;
  location: string;
  imagePath: string | null;
  relImage: string | null;
  body: string;
}

export declare function severityToPriority(severity: string): string;
export declare function itemLocation(ctx?: ImportedContext): string;
export declare function itemTitle(item: ImportedItem): string;
export declare function parseBundle(rawText: string, sourceName?: string): ParsedBundle;
export declare function decodeDataUrl(dataUrl: string): { ext: string; bytes: Buffer } | null;
export declare function formatIssueBody(item: ImportedItem, imagePath?: string | null): string;
export declare function buildMulticaArgs(
  item: ImportedItem,
  imagePath: string | null,
  opts?: { project?: string; status?: string; parent?: string },
): string[];
export declare function collectInputFiles(inputs: string[]): string[];
export declare function unpackBundles(bundleFiles: string[], outDir: string): UnpackedRecord[];
