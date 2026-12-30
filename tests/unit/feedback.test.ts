import { describe, expect, it, vi } from 'vitest';
import {
  buildBundle,
  bundleFilename,
  ErrorLog,
  FEEDBACK_KEY,
  feedbackOn,
  FeedbackStore,
  formatItemMarkdown,
  itemLocation,
  itemTitle,
  memoryFeedbackBackend,
  renderHtmlReport,
  scaleSize,
  setFeedbackEnabled,
  type FeedbackContext,
} from '../../src/core/feedback';
import { HOLD_MS } from '../../src/core/gate';
import { Progress } from '../../src/core/progress';
import { ParentArea } from '../../src/parent/parentArea';
import { clientPointToCanvas } from '../../src/ui/feedbackPanel';

function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

function sampleContext(over: Partial<FeedbackContext> = {}): FeedbackContext {
  return {
    build: '8bfec8c',
    url: '/?debug=1',
    scene: 'home',
    worldTile: 'c0r1',
    look: 'lantern',
    mode: 'easy',
    renderer: 'webgl',
    dpr: '2',
    viewport: '1180x820',
    stars: '3',
    muted: '0',
    music: 'village',
    userAgent: 'TestBrowser',
    recentErrors: [],
    ...over,
  };
}

describe('feedback mode activation', () => {
  it('stays off by default, enables with ?debug=1 or ?feedback=1, remembers, and turns off with =0', () => {
    const store = memStore();
    expect(feedbackOn('', store)).toBe(false);
    expect(feedbackOn('?debug=1', store)).toBe(true);
    expect(store.m.get(FEEDBACK_KEY)).toBe('1');
    expect(feedbackOn('', store)).toBe(true);
    expect(feedbackOn('?debug=0', store)).toBe(false);
    expect(feedbackOn('', store)).toBe(false);
    expect(feedbackOn('?feedback=1', store)).toBe(true);
    expect(feedbackOn('?feedback=0', store)).toBe(false);
    setFeedbackEnabled(true, store);
    expect(feedbackOn('', store)).toBe(true);
    // Throwing storage (private mode): URL still decides.
    const broken = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    expect(feedbackOn('?debug=1', broken)).toBe(true);
    expect(feedbackOn('', broken)).toBe(false);
    expect(feedbackOn('', null)).toBe(false);
  });
});

describe('mini-screenshot sizing and error ring buffer', () => {
  it('scales down preserving aspect ratio and never upscales', () => {
    expect(scaleSize(2360, 1640, 640)).toEqual({ width: 640, height: 445 });
    expect(scaleSize(640, 445, 640)).toEqual({ width: 640, height: 445 });
    expect(scaleSize(320, 200, 640)).toEqual({ width: 320, height: 200 });
  });

  it('caps recent errors to the newest entries', () => {
    const log = new ErrorLog(3);
    log.record('first');
    log.record('second');
    log.record('third');
    log.record('fourth');
    expect(log.recent()).toEqual(['second', 'third', 'fourth']);
    log.clear();
    expect(log.recent()).toEqual([]);
  });
});

describe('FeedbackStore: CRUD, hundreds of items, and export tracking', () => {
  it('stores, updates, marks exported, clears sent, and handles hundreds of captures', async () => {
    let t = 1_700_000_000_000;
    const store = new FeedbackStore(memoryFeedbackBackend(), () => new Date((t += 1000)), () => 0.5);
    const changes = vi.fn();
    const off = store.onChange(changes);

    const a = await store.add({
      comment: '  Trees smeared near join  ',
      category: 'visual',
      severity: 'major',
      screenshot: 'data:image/jpeg;base64,/9j/4AAQ',
      annotated: true,
      context: sampleContext(),
    });
    expect(a.comment).toBe('Trees smeared near join');
    expect(a.exportedAt).toBeNull();

    const b = await store.add({
      comment: 'Tap missed on ABC train',
      category: 'bug',
      severity: 'blocker',
      screenshot: 'data:image/jpeg;base64,/9j/4AAQ',
      annotated: false,
      context: sampleContext({ scene: 'activity', world: 'letters', activity: 'abc-train' }),
    });
    expect(await store.counts()).toEqual({ total: 2, unsent: 2 });
    const list = await store.list();
    expect(list.map((i) => i.id)).toEqual([b.id, a.id]); // newest first

    await store.update(a.id, { comment: 'Updated tree smear note', severity: 'blocker' });
    const updated = (await store.list()).find((i) => i.id === a.id)!;
    expect(updated.comment).toBe('Updated tree smear note');
    expect(updated.severity).toBe('blocker');

    await store.markExported([a.id], '2026-12-13T16:00:00.000Z');
    expect(await store.counts()).toEqual({ total: 2, unsent: 1 });
    expect(await store.clearExported()).toBe(1);
    expect(await store.counts()).toEqual({ total: 1, unsent: 1 });

    // Stress check: 250 additional captures during a long playtest session.
    for (let i = 0; i < 250; i++) {
      await store.add({
        comment: `Issue #${i + 1}`,
        category: 'visual',
        severity: 'minor',
        screenshot: 'data:image/jpeg;base64,/9j/4AAQ',
        annotated: false,
        context: sampleContext(),
      });
    }
    expect(await store.counts()).toEqual({ total: 251, unsent: 251 });
    off();
    expect(changes).toHaveBeenCalled();
  });
});

describe('formatting and offline exports', () => {
  it('builds readable titles, individual Markdown, JSON bundles, and escaped self-contained HTML', async () => {
    const store = new FeedbackStore(memoryFeedbackBackend(), () => new Date('2026-12-13T15:30:00.000Z'), () => 0.25);
    const item = await store.add({
      comment: 'Door label overlaps <script>alert(1)</script> sign',
      category: 'ui',
      severity: 'major',
      screenshot: 'data:image/jpeg;base64,/9j/4AAQ',
      annotated: true,
      context: sampleContext({ scene: 'activity', world: 'letters', activity: 'abc-train', recentErrors: ['TypeError: boom'] }),
    });

    expect(itemLocation(item.context)).toBe('letters/abc-train');
    expect(itemTitle(item)).toBe('[UI / Copy][letters/abc-train] Door label overlaps <script>alert(1)</script> sign');

    const md = formatItemMarkdown(item);
    expect(md).toContain('### [UI / Copy][letters/abc-train]');
    expect(md).toContain('**Build:** `8bfec8c`');
    expect(md).toContain('TypeError: boom');

    const singleBundle = buildBundle([item], '2026-12-13T16:00:00.000Z', '8bfec8c');
    expect(singleBundle.count).toBe(1);
    expect(bundleFilename([item], '2026-12-13T16:00:00.000Z')).toBe('ramble-hollow-issue-2026-12-13-16-00-00-letters-abc-train.json');
    expect(bundleFilename([item, item], '2026-12-13T16:00:00.000Z', 'html')).toBe('ramble-hollow-feedback-2026-12-13-16-00-00-2-items.html');

    const html = renderHtmlReport(singleBundle);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('data:image/jpeg;base64,/9j/4AAQ');
    expect(html).not.toMatch(/https?:\/\//);
  });
});

describe('ParentArea feedback integration', () => {
  it('lets a grown-up toggle the floating feedback button and open the tray behind the gate', async () => {
    document.body.innerHTML = '<div id="game"></div>';
    const host = document.getElementById('game')!;
    const store = memStore();
    const progress = new Progress(store);
    const sound = { muted: false, setMuted: vi.fn() };
    const clock = { t: 0 };
    let enabled = false;
    const openTray = vi.fn();

    const area = new ParentArea(host, {
      progress,
      sound,
      now: () => clock.t,
      rng: () => 0.3,
      feedback: {
        enabled: () => enabled,
        setEnabled: (on) => (enabled = on),
        openTray,
        counts: async () => ({ total: 5, unsent: 3 }),
      },
    });

    area.open();
    const holdBtn = document.querySelector<HTMLElement>('#parent .p-hold')!;
    holdBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    clock.t += HOLD_MS;
    holdBtn.dispatchEvent(new Event('pointerup', { bubbles: true }));
    const [, a, b, c] = /What is (\d+) \+ (\d+) \+ (\d+)\?/.exec(document.querySelector('#parent .p-sum')!.textContent!)!;
    for (const d of String(Number(a) + Number(b) + Number(c))) {
      [...document.querySelectorAll<HTMLButtonElement>('#parent .p-num-key')].find((x) => x.textContent === d)!.click();
    }

    document.querySelector<HTMLButtonElement>('#parent [data-tab="device"]')!.click();
    await Promise.resolve();
    const fbOn = document.querySelector<HTMLButtonElement>('#parent .p-feedback [data-feedback="on"]')!;
    expect(fbOn.getAttribute('aria-pressed')).toBe('false');
    fbOn.click();
    expect(enabled).toBe(true);
    await Promise.resolve();

    const openBtn = document.querySelector<HTMLButtonElement>('#parent button[data-view="feedback"]')!;
    expect(openBtn.textContent).toContain('3 unsent');
    openBtn.click();
    expect(area.isOpen).toBe(false);
    expect(openTray).toHaveBeenCalledTimes(1);
  });
});

describe('annotation canvas coordinate mapping', () => {
  it('maps client points proportionally and clamps to canvas bounds', () => {
    const rect = { left: 100, top: 50, width: 320, height: 222.5 };
    expect(clientPointToCanvas(100, 50, rect, 640, 445)).toEqual({ x: 0, y: 0 });
    expect(clientPointToCanvas(260, 161.25, rect, 640, 445)).toEqual({ x: 320, y: 222.5 });
    expect(clientPointToCanvas(500, 400, rect, 640, 445)).toEqual({ x: 640, y: 445 });
    expect(clientPointToCanvas(10, 10, rect, 640, 445)).toEqual({ x: 0, y: 0 });
  });
});
