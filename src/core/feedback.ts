/**
 * Playtest debug & feedback capture (offline-first, on-device IndexedDB).
 *
 * Off by default for children. Enabled by:
 *   - `?debug=1` or `?feedback=1` in the address bar (remembered on this device;
 *     `?debug=0` or `?feedback=0` turns it off), OR
 *   - the "Feedback & playtest" toggle inside the Grown-ups' area (behind the gate).
 *
 * Every capture stores a small JPEG mini-screenshot (with optional red markup),
 * the tester's comment, category/severity, and automatic game context (scene,
 * world, zone, tile, activity, build, renderer, recent errors). IndexedDB easily
 * holds hundreds of reports (~30–45 KB each) with zero network traffic inside the
 * app; grown-ups export a single issue or a whole batch via the browser's native
 * Share Sheet / file download, and `npm run feedback:import` turns the bundle
 * into individual tracked issues with screenshots attached.
 */

export const FEEDBACK_KEY = 'kla.feedback.v1';
export const FEEDBACK_DB = 'kla-feedback';
export const FEEDBACK_STORE = 'items';
export const MAX_FEEDBACK_ITEMS = 1000;
export const MINI_SHOT_MAX_WIDTH = 640;

export const FEEDBACK_CATEGORIES = ['visual', 'bug', 'gameplay', 'audio', 'ui', 'idea'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<FeedbackCategory, string> = {
  visual: 'Visual',
  bug: 'Bug',
  gameplay: 'Gameplay',
  audio: 'Audio',
  ui: 'UI / Copy',
  idea: 'Idea',
};

export const FEEDBACK_SEVERITIES = ['minor', 'major', 'blocker'] as const;
export type FeedbackSeverity = (typeof FEEDBACK_SEVERITIES)[number];

export const SEVERITY_LABEL: Record<FeedbackSeverity, string> = {
  minor: 'Minor',
  major: 'Major',
  blocker: 'Blocker',
};

export interface FeedbackContext {
  readonly build: string;
  readonly url: string;
  readonly scene: string;
  readonly world?: string;
  readonly zone?: string;
  readonly worldTile?: string;
  readonly activity?: string;
  readonly village?: string;
  readonly villageSpot?: string;
  readonly look?: string;
  readonly mode?: string;
  readonly renderer?: string;
  readonly dpr?: string;
  readonly viewport: string;
  readonly stars?: string;
  readonly muted?: string;
  readonly music?: string;
  readonly view?: string;
  readonly userAgent: string;
  readonly recentErrors: readonly string[];
}

export interface FeedbackItem {
  readonly id: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly comment: string;
  readonly category: FeedbackCategory;
  readonly severity: FeedbackSeverity;
  /** Mini screenshot data URL (image/jpeg, max 640px wide), with any markup baked in. */
  readonly screenshot: string;
  /** Whether the tester drew red circles/marks onto the screenshot. */
  readonly annotated: boolean;
  readonly context: FeedbackContext;
  /** ISO timestamp when last exported/shared, or null if unsent. */
  readonly exportedAt: string | null;
}

export interface FeedbackBundle {
  readonly version: 1;
  readonly app: 'Ramble Hollow';
  readonly exportedAt: string;
  readonly build: string;
  readonly count: number;
  readonly items: readonly FeedbackItem[];
}

type KeyStore = { getItem(key: string): string | null; setItem(key: string, value: string): void };

/** Whether the floating feedback HUD shows: URL flag wins and is remembered, else stored choice. */
export function feedbackOn(search: string, store: KeyStore | null): boolean {
  const params = new URLSearchParams(search);
  const asked = params.get('feedback') ?? params.get('debug');
  if (asked === '1' || asked === '0') {
    setFeedbackEnabled(asked === '1', store);
    return asked === '1';
  }
  try {
    return store?.getItem(FEEDBACK_KEY) === '1';
  } catch {
    return false;
  }
}

/** Remember whether the floating feedback HUD is enabled on this device. */
export function setFeedbackEnabled(enabled: boolean, store: KeyStore | null): void {
  try {
    store?.setItem(FEEDBACK_KEY, enabled ? '1' : '0');
  } catch {
    // Private window or quota error: applies to this launch only.
  }
}

/** Proportions for a mini screenshot: preserves aspect ratio and never upscales. */
export function scaleSize(width: number, height: number, maxWidth = MINI_SHOT_MAX_WIDTH): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (w <= maxWidth) return { width: w, height: h };
  return { width: maxWidth, height: Math.max(1, Math.round((h * maxWidth) / w)) };
}

/** Lightweight in-memory ring buffer of recent page/promise errors (attached to feedback captures). */
export class ErrorLog {
  private readonly entries: string[] = [];

  constructor(private readonly max = 12) {}

  record(message: string): void {
    const clean = message.trim().replace(/\s+/g, ' ').slice(0, 240);
    if (!clean) return;
    this.entries.push(clean);
    if (this.entries.length > this.max) this.entries.shift();
  }

  recent(): string[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries.length = 0;
  }
}

/** Compact, human-readable location label from auto-captured scene context. */
export function itemLocation(ctx: FeedbackContext): string {
  const parts: string[] = [];
  if (ctx.activity && ctx.activity !== 'none') {
    parts.push(ctx.world && ctx.world !== 'none' ? `${ctx.world}/${ctx.activity}` : ctx.activity);
  } else if (ctx.village && ctx.village !== 'none') {
    parts.push(ctx.villageSpot && ctx.villageSpot !== 'none' ? `${ctx.village} (${ctx.villageSpot})` : ctx.village);
  } else if (ctx.world && ctx.world !== 'none') {
    parts.push(ctx.zone && ctx.zone !== 'none' ? `${ctx.world} · ${ctx.zone}` : ctx.world);
  } else {
    parts.push(ctx.scene || 'unknown');
  }
  if (ctx.worldTile && ctx.worldTile !== 'none' && (!ctx.activity || ctx.activity === 'none')) {
    parts.push(ctx.worldTile);
  }
  return parts.join(' · ');
}

/** Concise one-line issue title suitable for Multica / GitHub / chat triage. */
export function itemTitle(item: Pick<FeedbackItem, 'category' | 'comment' | 'context'>): string {
  const cat = CATEGORY_LABEL[item.category];
  const loc = itemLocation(item.context);
  const firstLine = item.comment.trim().split(/\r?\n/)[0]?.trim() ?? '';
  const summary = firstLine ? (firstLine.length > 72 ? `${firstLine.slice(0, 71)}…` : firstLine) : 'Screenshot note (no comment yet)';
  return `[${cat}][${loc}] ${summary}`;
}

/** Format a single feedback item as copyable Markdown for individual issue reporting. */
export function formatItemMarkdown(item: FeedbackItem): string {
  const ctx = item.context;
  const lines = [
    `### ${itemTitle(item)}`,
    '',
    `- **ID:** \`${item.id}\``,
    `- **Category:** ${CATEGORY_LABEL[item.category]} · **Severity:** ${SEVERITY_LABEL[item.severity]}`,
    `- **Location:** \`${itemLocation(ctx)}\` (scene: \`${ctx.scene}\`)`,
    `- **Build:** \`${ctx.build}\` · **Renderer:** \`${ctx.renderer ?? 'unknown'}\` · **Viewport:** \`${ctx.viewport}\`${ctx.dpr ? ` @${ctx.dpr}x` : ''}`,
    `- **Captured:** ${item.createdAt}`,
  ];
  if (ctx.mode) lines.push(`- **Mode:** \`${ctx.mode}\`${ctx.look ? ` · **Look:** \`${ctx.look}\`` : ''}${ctx.view ? ` · **View:** \`${ctx.view}\`` : ''}`);
  if (ctx.music || ctx.muted) lines.push(`- **Audio:** muted=\`${ctx.muted ?? '?'}\` music=\`${ctx.music ?? '?'}\``);
  lines.push('', '#### Comment', '', item.comment.trim() || '_(no comment written — see screenshot)_');
  if (ctx.recentErrors.length > 0) {
    lines.push('', '#### Recent console/page errors', '', ...ctx.recentErrors.map((e) => `- \`${e}\``));
  }
  return lines.join('\n');
}

/** Build a versioned JSON export bundle (works for 1 individual issue or hundreds). */
export function buildBundle(items: readonly FeedbackItem[], exportedAt: string, build: string): FeedbackBundle {
  return {
    version: 1,
    app: 'Ramble Hollow',
    exportedAt,
    build,
    count: items.length,
    items: [...items],
  };
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
}

/** Deterministic filename for a single-issue or multi-issue export. */
export function bundleFilename(items: readonly FeedbackItem[], exportedAt: string, ext: 'json' | 'html' = 'json'): string {
  const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-');
  if (items.length === 1) {
    const one = items[0]!;
    const tag = slug(itemLocation(one.context)) || 'issue';
    return `ramble-hollow-issue-${stamp}-${tag}.${ext}`;
  }
  return `ramble-hollow-feedback-${stamp}-${items.length}-items.${ext}`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Self-contained offline HTML review gallery for any exported batch (1 to 500+ items).
 * Uses zero external URLs or scripts so it opens anywhere offline and keeps kids-safety rules clean.
 */
export function renderHtmlReport(bundle: FeedbackBundle): string {
  const cards = bundle.items
    .map((item, idx) => {
      const loc = itemLocation(item.context);
      const md = formatItemMarkdown(item);
      const img = item.screenshot
        ? `<img src="${escapeHtml(item.screenshot)}" alt="Screenshot ${idx + 1}" loading="lazy" />`
        : '<div class="no-img">No screenshot</div>';
      const errs =
        item.context.recentErrors.length > 0
          ? `<details class="errs"><summary>${item.context.recentErrors.length} error(s)</summary><pre>${escapeHtml(item.context.recentErrors.join('\n'))}</pre></details>`
          : '';
      return `<article class="card" data-cat="${escapeHtml(item.category)}" data-sev="${escapeHtml(item.severity)}" data-search="${escapeHtml(`${loc} ${item.comment} ${item.category} ${item.severity}`.toLowerCase())}">
  <div class="shot">${img}</div>
  <div class="body">
    <div class="meta">
      <span class="num">#${idx + 1}</span>
      <span class="pill cat-${escapeHtml(item.category)}">${escapeHtml(CATEGORY_LABEL[item.category])}</span>
      <span class="pill sev-${escapeHtml(item.severity)}">${escapeHtml(SEVERITY_LABEL[item.severity])}</span>
      <span class="loc">${escapeHtml(loc)}</span>
    </div>
    <p class="comment">${escapeHtml(item.comment.trim() || '(no comment)')}</p>
    <div class="sub">${escapeHtml(item.createdAt)} · build ${escapeHtml(item.context.build)} · ${escapeHtml(item.context.renderer ?? '?')} · ${escapeHtml(item.context.viewport)}</div>
    ${errs}
    <div class="actions">
      <button type="button" class="copy-md" data-md="${escapeHtml(md)}">Copy Markdown</button>
    </div>
  </div>
</article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Ramble Hollow Feedback (${bundle.count} items)</title>
  <style>
    body { margin: 0; font: 15px/1.45 system-ui, -apple-system, sans-serif; background: #f7f2e7; color: #223047; }
    header { position: sticky; top: 0; z-index: 5; background: #2b3a55; color: #fff6e3; padding: 14px 20px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }
    header h1 { margin: 0; font-size: 18px; }
    .filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .filters input, .filters select { font: inherit; padding: 6px 10px; border-radius: 8px; border: 0; }
    main { max-width: 1180px; margin: 18px auto; padding: 0 16px 40px; display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; }
    .card { background: #fff; border: 2px solid #d9ccb2; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; }
    .card[hidden] { display: none; }
    .shot { background: #1e283b; aspect-ratio: 1180/820; display: grid; place-items: center; overflow: hidden; }
    .shot img { width: 100%; height: 100%; object-fit: contain; cursor: zoom-in; }
    .body { padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 12px; }
    .num { font-weight: 700; opacity: 0.7; }
    .pill { padding: 2px 8px; border-radius: 999px; font-weight: 700; background: #eef1f6; }
    .sev-major { background: #ffe4b5; color: #7a4100; }
    .sev-blocker { background: #ffd4d4; color: #8c1919; }
    .loc { font-family: ui-monospace, monospace; background: #f3ede0; padding: 2px 6px; border-radius: 6px; }
    .comment { margin: 0; white-space: pre-wrap; }
    .sub { font-size: 12px; opacity: 0.7; margin-top: auto; }
    .errs pre { margin: 6px 0 0; font-size: 11px; white-space: pre-wrap; background: #fff0f0; padding: 6px; border-radius: 6px; }
    .actions { display: flex; gap: 8px; }
    .actions button { font: inherit; font-size: 13px; padding: 6px 12px; border-radius: 8px; border: 2px solid #2b3a55; background: #fff6e3; cursor: pointer; }
    #lb { position: fixed; inset: 0; background: rgba(15, 22, 34, 0.88); display: none; place-items: center; z-index: 20; padding: 20px; }
    #lb.open { display: grid; }
    #lb img { max-width: 96vw; max-height: 92vh; border-radius: 10px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Ramble Hollow Feedback — ${bundle.count} item${bundle.count === 1 ? '' : 's'}</h1>
      <div style="font-size:12px;opacity:.8">Exported ${escapeHtml(bundle.exportedAt)} · build ${escapeHtml(bundle.build)}</div>
    </div>
    <div class="filters">
      <input id="q" type="search" placeholder="Filter comment or scene…" />
      <select id="cat"><option value="">All categories</option>${FEEDBACK_CATEGORIES.map((c) => `<option value="${c}">${CATEGORY_LABEL[c]}</option>`).join('')}</select>
      <select id="sev"><option value="">All severities</option>${FEEDBACK_SEVERITIES.map((s) => `<option value="${s}">${SEVERITY_LABEL[s]}</option>`).join('')}</select>
    </div>
  </header>
  <main>${cards}</main>
  <div id="lb"><img alt="Zoomed screenshot" /></div>
  <script>
    const q = document.getElementById('q'), cat = document.getElementById('cat'), sev = document.getElementById('sev');
    function filter() {
      const term = q.value.trim().toLowerCase(), c = cat.value, s = sev.value;
      document.querySelectorAll('.card').forEach((el) => {
        const ok = (!c || el.dataset.cat === c) && (!s || el.dataset.sev === s) && (!term || el.dataset.search.includes(term));
        el.hidden = !ok;
      });
    }
    q.oninput = cat.onchange = sev.onchange = filter;
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-md');
      if (btn) {
        navigator.clipboard?.writeText(btn.dataset.md || '');
        const old = btn.textContent; btn.textContent = 'Copied!'; setTimeout(() => (btn.textContent = old), 1200);
        return;
      }
      const img = e.target.closest('.shot img');
      if (img) { const lb = document.getElementById('lb'); lb.querySelector('img').src = img.src; lb.classList.add('open'); }
    });
    document.getElementById('lb').onclick = (e) => e.currentTarget.classList.remove('open');
  </script>
</body>
</html>
`;
}

export interface FeedbackBackend {
  all(): Promise<FeedbackItem[]>;
  put(item: FeedbackItem): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

/** In-memory backend for unit tests and browsers without IndexedDB. */
export function memoryFeedbackBackend(): FeedbackBackend {
  const rows = new Map<string, FeedbackItem>();
  return {
    all: async () => [...rows.values()].map((r) => structuredClone(r)),
    put: async (item) => {
      rows.set(item.id, structuredClone(item));
    },
    delete: async (id) => {
      rows.delete(id);
    },
    clear: async () => {
      rows.clear();
    },
  };
}

function idbReq<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** IndexedDB backend: easily holds hundreds of mini screenshots without hitting localStorage quotas. */
export function indexedDbFeedbackBackend(factory: IDBFactory | undefined = globalThis.indexedDB): FeedbackBackend | null {
  if (!factory) return null;
  let opened: Promise<IDBDatabase> | null = null;
  const db = (): Promise<IDBDatabase> => {
    opened ??= new Promise((resolve, reject) => {
      const r = factory.open(FEEDBACK_DB, 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(FEEDBACK_STORE)) {
          r.result.createObjectStore(FEEDBACK_STORE, { keyPath: 'id' });
        }
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return opened;
  };
  const tx = async (mode: IDBTransactionMode) => (await db()).transaction(FEEDBACK_STORE, mode).objectStore(FEEDBACK_STORE);
  return {
    all: async () => idbReq((await tx('readonly')).getAll()),
    put: async (item) => {
      await idbReq((await tx('readwrite')).put(item));
    },
    delete: async (id) => {
      await idbReq((await tx('readwrite')).delete(id));
    },
    clear: async () => {
      await idbReq((await tx('readwrite')).clear());
    },
  };
}

export interface NewFeedbackInput {
  readonly comment: string;
  readonly category: FeedbackCategory;
  readonly severity: FeedbackSeverity;
  readonly screenshot: string;
  readonly annotated: boolean;
  readonly context: FeedbackContext;
}

/** Feedback queue stored on the device, with change listeners for the floating badge and ParentArea. */
export class FeedbackStore {
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly backend: FeedbackBackend,
    private readonly now: () => Date = () => new Date(),
    private readonly rng: () => number = Math.random,
  ) {}

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  /** All saved items, newest first. */
  async list(): Promise<FeedbackItem[]> {
    const all = await this.backend.all();
    return all.sort((a, b) => (b.createdAt === a.createdAt ? b.id.localeCompare(a.id) : b.createdAt.localeCompare(a.createdAt)));
  }

  async counts(): Promise<{ total: number; unsent: number }> {
    const all = await this.backend.all();
    const unsent = all.filter((i) => !i.exportedAt).length;
    return { total: all.length, unsent };
  }

  async add(input: NewFeedbackInput): Promise<FeedbackItem> {
    const all = await this.backend.all();
    if (all.length >= MAX_FEEDBACK_ITEMS) {
      // Drop the oldest already-exported item first, else oldest overall, so playtesting never blocks.
      const sorted = [...all].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const victim = sorted.find((i) => i.exportedAt !== null) ?? sorted[0];
      if (victim) await this.backend.delete(victim.id);
    }
    const iso = this.now().toISOString();
    const rand = Math.floor(this.rng() * 0xffffff)
      .toString(36)
      .padStart(5, '0');
    const item: FeedbackItem = {
      id: `fb-${this.now().getTime().toString(36)}-${rand}`,
      createdAt: iso,
      updatedAt: iso,
      comment: input.comment.trim(),
      category: input.category,
      severity: input.severity,
      screenshot: input.screenshot,
      annotated: input.annotated,
      context: input.context,
      exportedAt: null,
    };
    await this.backend.put(item);
    this.notify();
    return item;
  }

  async update(
    id: string,
    patch: Partial<Pick<FeedbackItem, 'comment' | 'category' | 'severity' | 'screenshot' | 'annotated'>>,
  ): Promise<FeedbackItem | null> {
    const all = await this.backend.all();
    const cur = all.find((i) => i.id === id);
    if (!cur) return null;
    const next: FeedbackItem = {
      ...cur,
      ...patch,
      comment: patch.comment !== undefined ? patch.comment.trim() : cur.comment,
      updatedAt: this.now().toISOString(),
    };
    await this.backend.put(next);
    this.notify();
    return next;
  }

  async markExported(ids: readonly string[], exportedAt = this.now().toISOString()): Promise<void> {
    const set = new Set(ids);
    const all = await this.backend.all();
    for (const item of all) {
      if (!set.has(item.id)) continue;
      await this.backend.put({ ...item, exportedAt });
    }
    this.notify();
  }

  async remove(id: string): Promise<void> {
    await this.backend.delete(id);
    this.notify();
  }

  async clearExported(): Promise<number> {
    const all = await this.backend.all();
    let removed = 0;
    for (const item of all) {
      if (!item.exportedAt) continue;
      await this.backend.delete(item.id);
      removed += 1;
    }
    if (removed > 0) this.notify();
    return removed;
  }

  async clearAll(): Promise<void> {
    await this.backend.clear();
    this.notify();
  }
}

/** The device's feedback store: IndexedDB when available, otherwise memory. */
export function deviceFeedbackStore(): FeedbackStore {
  return new FeedbackStore(indexedDbFeedbackBackend() ?? memoryFeedbackBackend());
}
