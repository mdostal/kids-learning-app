/**
 * In-game debug & playtest feedback UI:
 *  - Unobtrusive floating bottom-right HUD (Snap + Tray with live unsent badge)
 *  - Fast Quick Composer with live mini-screenshot preview + finger/mouse red circle markup
 *  - Feedback Tray for managing hundreds of reports, sending batches (JSON / Visual HTML)
 *    via native Web Share Sheet or file download, and sending/copying individual issues.
 *
 * Plain DOM over the game, like ParentArea and ViewTools; all pointer/mouse/touch/keyboard
 * events stop inside `#feedback-ui` so feedback taps never walk Nubbin.
 */
import {
  buildBundle,
  bundleFilename,
  CATEGORY_LABEL,
  FEEDBACK_CATEGORIES,
  FEEDBACK_SEVERITIES,
  formatItemMarkdown,
  itemLocation,
  renderHtmlReport,
  SEVERITY_LABEL,
  type FeedbackCategory,
  type FeedbackContext,
  type FeedbackItem,
  type FeedbackSeverity,
  type FeedbackStore,
} from '../core/feedback';
import { BUILD } from '../core/update';
import { pagePoint, pageRect } from './stayWide';

const NS = 'http://www.w3.org/2000/svg';

function svgIcon(paths: readonly string[]): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

const ICONS = {
  camera: [
    'M4 8a2 2 0 0 1 2-2h2.2l1.2-1.6A1 1 0 0 1 10.2 4h3.6a1 1 0 0 1 .8.4L15.8 6H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8z',
    'M12 16a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7z',
  ],
  tray: ['M4 6h16M4 12h16M4 18h10'],
  close: ['M6 6l12 12M18 6l-12 12'],
};

type Stroke = { points: { x: number; y: number }[] };
type TrayFilter = 'unsent' | 'all' | 'sent';

export interface FeedbackUiDeps {
  readonly store: FeedbackStore;
  readonly capture: () => Promise<{ screenshot: string; context: FeedbackContext }>;
  readonly initialHudVisible: boolean;
  readonly onCountChange?: (counts: { total: number; unsent: number }) => void;
}

export interface FeedbackUiHandle {
  isHudVisible(): boolean;
  setHudVisible(visible: boolean): void;
  openSnap(): Promise<void>;
  openTray(): Promise<void>;
  destroy(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

/** Share via native Web Share Sheet (iPad/mobile AirDrop/Mail/Files) or fall back to browser file download. */
async function deliverFile(filename: string, content: string, mime: string, title: string): Promise<'shared' | 'downloaded'> {
  const blob = new Blob([content], { type: mime });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof File === 'function' && typeof nav.share === 'function') {
    try {
      const file = new File([blob], filename, { type: mime });
      if (!nav.canShare || nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title });
        return 'shared';
      }
    } catch (err) {
      // If the user explicitly dismissed the share sheet, still fall back only on non-AbortError.
      if (err instanceof DOMException && err.name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea copy fallback.
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Map pointer client coordinates onto the backing canvas pixel space, clamped to bounds. */
export function clientPointToCanvas(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number } {
  const sx = rect.width > 0 ? canvasWidth / rect.width : 1;
  const sy = rect.height > 0 ? canvasHeight / rect.height : 1;
  const x = Math.max(0, Math.min(canvasWidth, (clientX - rect.left) * sx));
  const y = Math.max(0, Math.min(canvasHeight, (clientY - rect.top) * sy));
  return { x, y };
}

/** Let DOM visibility changes paint before grabbing a fresh screenshot of the game underneath. */
function waitPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") {
      resolve();
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/** Mount the feedback HUD, Quick Composer, and Feedback Tray onto the document. */
export function mountFeedbackUi(host: HTMLElement, deps: FeedbackUiDeps): FeedbackUiHandle {
  const root = el('div', { id: 'feedback-ui' });
  // Keep every pointer, touch, mouse and key event away from Phaser underneath.
  for (const type of [
    'pointerdown',
    'pointerup',
    'pointermove',
    'touchstart',
    'touchmove',
    'touchend',
    'mousedown',
    'mouseup',
    'click',
    'keydown',
    'keyup',
  ]) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }

  let hudVisible = deps.initialHudVisible;
  let lastCategory: FeedbackCategory = 'visual';
  let lastSeverity: FeedbackSeverity = 'minor';
  let trayFilter: TrayFilter = 'unsent';
  let trayCatFilter: FeedbackCategory | '' = '';
  let clearSentConfirmUntil = 0;
  let snapping = false;
  let toastTimer = 0;

  // --- Floating bottom-right HUD ---
  const hud = el('div', { className: 'fb-hud' });
  hud.hidden = !hudVisible;

  const badge = el('span', { className: 'fb-badge', textContent: '0' });
  badge.dataset.fb = 'badge';
  badge.hidden = true;

  const trayBtn = el('button', { type: 'button', className: 'fb-fab fb-tray-btn' }, svgIcon(ICONS.tray), badge);
  trayBtn.dataset.fb = 'tray';
  trayBtn.setAttribute('aria-label', 'Open feedback tray');
  trayBtn.title = 'Open feedback tray';

  const snapBtn = el('button', { type: 'button', className: 'fb-fab fb-snap-btn' }, svgIcon(ICONS.camera));
  snapBtn.dataset.fb = 'snap';
  snapBtn.setAttribute('aria-label', 'Snap screenshot and comment (Shift+F)');
  snapBtn.title = 'Snap screenshot & comment (Shift+F)';

  hud.append(trayBtn, snapBtn);

  // --- Overlays: Composer, Tray Drawer, Zoom Lightbox, Toast ---
  const composerOverlay = el('div', { className: 'fb-overlay' });
  composerOverlay.dataset.fb = 'composer';
  composerOverlay.hidden = true;

  const drawerOverlay = el('div', { className: 'fb-overlay' });
  drawerOverlay.dataset.fb = 'drawer';
  drawerOverlay.hidden = true;

  const lightbox = el('div', { className: 'fb-lightbox' });
  lightbox.hidden = true;
  const lightboxImg = el('img', { alt: 'Feedback screenshot' });
  lightbox.append(lightboxImg);
  lightbox.addEventListener('click', () => (lightbox.hidden = true));

  const toast = el('div', { className: 'fb-toast' });
  toast.dataset.fb = 'toast';
  toast.hidden = true;

  root.append(hud, composerOverlay, drawerOverlay, lightbox, toast);
  host.append(root);

  function showToast(msg: string): void {
    toast.textContent = msg;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.hidden = true), 2400);
  }

  async function refreshCounts(): Promise<{ total: number; unsent: number }> {
    const counts = await deps.store.counts();
    badge.textContent = String(counts.unsent);
    badge.hidden = counts.unsent === 0;
    root.dataset.fbTotal = String(counts.total);
    root.dataset.fbUnsent = String(counts.unsent);
    deps.onCountChange?.(counts);
    return counts;
  }

  const offStore = deps.store.onChange(() => {
    void refreshCounts();
    if (!drawerOverlay.hidden) void renderDrawer();
  });
  void refreshCounts();

  /** Open the Quick Composer for either a fresh capture or editing an existing saved item. */
  function openComposer(draft: {
    editId?: string;
    screenshot: string;
    annotated: boolean;
    context: FeedbackContext;
    comment: string;
    category: FeedbackCategory;
    severity: FeedbackSeverity;
  }): void {
    let category: FeedbackCategory = draft.category;
    let severity: FeedbackSeverity = draft.severity;
    const strokes: Stroke[] = [];
    let drawing: Stroke | null = null;
    let baseImage: HTMLImageElement | null = null;

    let currentScreenshot = draft.screenshot;
    let currentContext = draft.context;
    let fullScreenDraw = false;

    const canvas = el('canvas', { className: 'fb-canvas' });
    canvas.dataset.fb = 'canvas';
    const syncCanvasSize = (w: number, h: number) => {
      canvas.width = w;
      canvas.height = h;
      // Keep the CSS box strictly matched to the bitmap ratio so pointer coords never drift into letterbox bars.
      canvas.style.aspectRatio = `${w} / ${h}`;
      canvas.style.setProperty('--fb-ar', String(h > 0 ? w / h : 640 / 445));
    };
    syncCanvasSize(640, 445);

    const redraw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (baseImage) {
        ctx.drawImage(baseImage, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = '#1e283b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.save();
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = Math.max(4, Math.round(canvas.width / 130));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 4;
      for (const s of strokes) {
        if (s.points.length === 0) continue;
        ctx.beginPath();
        const first = s.points[0]!;
        if (s.points.length === 1) {
          ctx.arc(first.x, first.y, ctx.lineWidth * 1.1, 0, Math.PI * 2);
          ctx.fillStyle = '#ff3b30';
          ctx.fill();
        } else {
          ctx.moveTo(first.x, first.y);
          for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i]!.x, s.points[i]!.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const loadBaseShot = (src: string) => {
      baseImage = null;
      if (!src) {
        redraw();
        return;
      }
      const img = new Image();
      img.onload = () => {
        syncCanvasSize(img.naturalWidth || 640, img.naturalHeight || 445);
        baseImage = img;
        redraw();
      };
      img.src = src;
    };
    loadBaseShot(currentScreenshot);

    const canvasPoint = (e: PointerEvent) => {
      const at = pagePoint(e, canvas);
      return clientPointToCanvas(at.x, at.y, pageRect(canvas), canvas.width, canvas.height);
    };

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test pointer.
      }
      drawing = { points: [canvasPoint(e)] };
      strokes.push(drawing);
      redraw();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      drawing.points.push(canvasPoint(e));
      redraw();
    });
    const endDraw = () => {
      drawing = null;
    };
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);

    const undoBtn = el('button', { type: 'button', className: 'fb-mini-btn', textContent: 'Undo mark' });
    undoBtn.dataset.fb = 'undo-mark';
    undoBtn.addEventListener('click', () => {
      strokes.pop();
      redraw();
    });
    const clearBtn = el('button', { type: 'button', className: 'fb-mini-btn', textContent: 'Clear marks' });
    clearBtn.dataset.fb = 'clear-marks';
    clearBtn.addEventListener('click', () => {
      strokes.length = 0;
      redraw();
    });

    const shotHint = el('span', { textContent: 'Draw on screenshot to circle issue' });
    const expandBtn = el('button', { type: 'button', className: 'fb-mini-btn', textContent: 'Full screen' });
    expandBtn.dataset.fb = 'expand-draw';
    const setFullScreenDraw = (on: boolean) => {
      fullScreenDraw = on;
      composerOverlay.classList.toggle('fb-annotating', on);
      expandBtn.textContent = on ? 'Done drawing' : 'Full screen';
      expandBtn.className = on ? 'fb-mini-btn fb-mini-primary' : 'fb-mini-btn';
      shotHint.textContent = on ? 'Draw directly on the game to circle issue' : 'Draw on screenshot to circle issue';
    };
    expandBtn.addEventListener('click', () => setFullScreenDraw(!fullScreenDraw));

    const catButtons = FEEDBACK_CATEGORIES.map((c) => {
      const b = el('button', { type: 'button', className: 'fb-chip', textContent: CATEGORY_LABEL[c] });
      b.dataset.fbCat = c;
      b.setAttribute('aria-pressed', String(c === category));
      b.addEventListener('click', () => {
        category = c;
        lastCategory = c;
        for (const other of catButtons) other.setAttribute('aria-pressed', String(other.dataset.fbCat === c));
      });
      return b;
    });

    const sevButtons = FEEDBACK_SEVERITIES.map((s) => {
      const b = el('button', { type: 'button', className: `fb-chip fb-sev-${s}`, textContent: SEVERITY_LABEL[s] });
      b.dataset.fbSev = s;
      b.setAttribute('aria-pressed', String(s === severity));
      b.addEventListener('click', () => {
        severity = s;
        lastSeverity = s;
        for (const other of sevButtons) other.setAttribute('aria-pressed', String(other.dataset.fbSev === s));
      });
      return b;
    });

    const textarea = el('textarea', {
      className: 'fb-textarea',
      rows: 3,
      value: draft.comment,
      placeholder: 'What needs fixing? (Dictate or type · Cmd+Enter saves, or leave blank for quick snap)',
    });
    textarea.dataset.fb = 'comment';

    const closeComposer = () => {
      composerOverlay.classList.remove('fb-annotating');
      composerOverlay.hidden = true;
      composerOverlay.replaceChildren();
    };

    const save = async () => {
      saveBtn.disabled = true;
      const hasNewMarks = strokes.length > 0;
      const screenshot = hasNewMarks ? canvas.toDataURL('image/jpeg', 0.8) : currentScreenshot;
      const annotated = draft.annotated || hasNewMarks;
      if (draft.editId) {
        await deps.store.update(draft.editId, {
          comment: textarea.value,
          category,
          severity,
          screenshot,
          annotated,
        });
        closeComposer();
        showToast('Updated issue');
      } else {
        await deps.store.add({
          comment: textarea.value,
          category,
          severity,
          screenshot,
          annotated,
          context: currentContext,
        });
        const counts = await refreshCounts();
        closeComposer();
        showToast(`Saved (#${counts.unsent} unsent)`);
      }
    };

    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void save();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeComposer();
      }
    });

    const saveBtn = el('button', {
      type: 'button',
      className: 'fb-btn fb-btn-primary',
      textContent: draft.editId ? 'Save changes' : 'Save & keep playing',
    });
    saveBtn.dataset.fb = 'save';
    saveBtn.addEventListener('click', () => void save());

    const cancelBtn = el('button', { type: 'button', className: 'fb-btn', textContent: 'Cancel' });
    cancelBtn.dataset.fb = 'cancel';
    cancelBtn.addEventListener('click', closeComposer);

    const ctxPill = el('span', {
      className: 'fb-ctx-pill',
      textContent: `${itemLocation(currentContext)} · ${currentContext.renderer ?? '?'} · ${currentContext.build}`,
    });
    const errBadge =
      currentContext.recentErrors.length > 0
        ? el('span', { className: 'fb-err-pill', textContent: `${currentContext.recentErrors.length} err` })
        : '';

    let retakeBtn: HTMLButtonElement | string = '';
    if (!draft.editId) {
      const btn = el('button', { type: 'button', className: 'fb-mini-btn', textContent: 'Retake' });
      btn.dataset.fb = 'retake';
      btn.addEventListener('click', async () => {
        if (snapping) return;
        snapping = true;
        const wasFull = fullScreenDraw;
        composerOverlay.hidden = true;
        drawerOverlay.hidden = true;
        lightbox.hidden = true;
        hud.hidden = true;
        try {
          await waitPaint();
          const fresh = await deps.capture();
          currentScreenshot = fresh.screenshot;
          currentContext = fresh.context;
          strokes.length = 0;
          ctxPill.textContent = `${itemLocation(currentContext)} · ${currentContext.renderer ?? '?'} · ${currentContext.build}`;
          loadBaseShot(currentScreenshot);
        } finally {
          hud.hidden = !hudVisible;
          composerOverlay.hidden = false;
          setFullScreenDraw(wasFull);
          snapping = false;
        }
      });
      retakeBtn = btn;
    }

    const card = el(
      'div',
      { className: 'fb-card fb-composer-card' },
      el(
        'div',
        { className: 'fb-head' },
        el('strong', { textContent: draft.editId ? 'Edit feedback' : 'Log feedback' }),
        ctxPill,
        errBadge,
      ),
      el(
        'div',
        { className: 'fb-shot-wrap' },
        el('div', { className: 'fb-shot-stage' }, canvas),
        el('div', { className: 'fb-shot-bar' }, shotHint, retakeBtn, expandBtn, undoBtn, clearBtn),
      ),
      el('div', { className: 'fb-chips', role: 'group', 'aria-label': 'Category' } as Partial<HTMLDivElement>, ...catButtons),
      el('div', { className: 'fb-chips', role: 'group', 'aria-label': 'Severity' } as Partial<HTMLDivElement>, ...sevButtons),
      textarea,
      el('div', { className: 'fb-actions' }, cancelBtn, saveBtn),
    );

    composerOverlay.classList.remove('fb-annotating');
    composerOverlay.replaceChildren(card);
    composerOverlay.hidden = false;
    window.setTimeout(() => textarea.focus(), 20);
  }

  async function openSnap(): Promise<void> {
    if (snapping) return;
    snapping = true;
    // Briefly hide our own HUD & overlays and let the browser paint so nothing covers the live game snapshot.
    const prevDrawer = drawerOverlay.hidden;
    drawerOverlay.hidden = true;
    composerOverlay.hidden = true;
    lightbox.hidden = true;
    hud.hidden = true;
    try {
      await waitPaint();
      const { screenshot, context } = await deps.capture();
      openComposer({
        screenshot,
        annotated: false,
        context,
        comment: '',
        category: lastCategory,
        severity: lastSeverity,
      });
    } finally {
      hud.hidden = !hudVisible;
      if (composerOverlay.hidden) drawerOverlay.hidden = prevDrawer;
      snapping = false;
    }
  }

  async function renderDrawer(): Promise<void> {
    const all = await deps.store.list();
    const unsent = all.filter((i) => !i.exportedAt);
    const sent = all.filter((i) => !!i.exportedAt);
    const visible = all.filter((i) => {
      if (trayFilter === 'unsent' && i.exportedAt) return false;
      if (trayFilter === 'sent' && !i.exportedAt) return false;
      if (trayCatFilter && i.category !== trayCatFilter) return false;
      return true;
    });

    const closeBtn = el('button', { type: 'button', className: 'fb-icon-btn' }, svgIcon(ICONS.close));
    closeBtn.dataset.fb = 'close-drawer';
    closeBtn.setAttribute('aria-label', 'Close feedback tray');
    closeBtn.addEventListener('click', () => (drawerOverlay.hidden = true));

    const snapNowBtn = el('button', { type: 'button', className: 'fb-btn fb-btn-primary', textContent: '+ Snap now' });
    snapNowBtn.dataset.fb = 'drawer-snap';
    snapNowBtn.addEventListener('click', () => void openSnap());

    const exportBatch = async (subset: readonly FeedbackItem[], format: 'json' | 'html') => {
      if (subset.length === 0) {
        showToast('Nothing to export');
        return;
      }
      const nowIso = new Date().toISOString();
      const bundle = buildBundle(subset, nowIso, BUILD);
      const filename = bundleFilename(subset, nowIso, format);
      const content = format === 'json' ? JSON.stringify(bundle, null, 2) : renderHtmlReport(bundle);
      const mime = format === 'json' ? 'application/json' : 'text/html';
      const how = await deliverFile(filename, content, mime, `Ramble Hollow Feedback (${subset.length})`);
      if (format === 'json') {
        await deps.store.markExported(
          subset.map((i) => i.id),
          nowIso,
        );
      }
      showToast(`${how === 'shared' ? 'Shared' : 'Saved'} ${subset.length} item${subset.length === 1 ? '' : 's'}`);
    };

    const exportUnsentBtn = el('button', {
      type: 'button',
      className: 'fb-btn fb-btn-primary',
      textContent: `Send unsent JSON (${unsent.length})`,
      disabled: unsent.length === 0,
    });
    exportUnsentBtn.dataset.fb = 'export-unsent';
    exportUnsentBtn.addEventListener('click', () => void exportBatch(unsent, 'json'));

    const exportAllBtn = el('button', {
      type: 'button',
      className: 'fb-btn',
      textContent: `All JSON (${all.length})`,
      disabled: all.length === 0,
    });
    exportAllBtn.dataset.fb = 'export-all';
    exportAllBtn.addEventListener('click', () => void exportBatch(all, 'json'));

    const exportHtmlBtn = el('button', {
      type: 'button',
      className: 'fb-btn',
      textContent: `Visual HTML (${visible.length})`,
      disabled: visible.length === 0,
    });
    exportHtmlBtn.dataset.fb = 'export-html';
    exportHtmlBtn.addEventListener('click', () => void exportBatch(visible, 'html'));

    const confirmingClear = Date.now() < clearSentConfirmUntil;
    const clearSentBtn = el('button', {
      type: 'button',
      className: `fb-btn${confirmingClear ? ' fb-btn-danger' : ''}`,
      textContent: confirmingClear ? `Tap again to clear ${sent.length} sent` : `Clear sent (${sent.length})`,
      disabled: sent.length === 0,
    });
    clearSentBtn.dataset.fb = 'clear-sent';
    clearSentBtn.addEventListener('click', async () => {
      if (Date.now() < clearSentConfirmUntil) {
        clearSentConfirmUntil = 0;
        const n = await deps.store.clearExported();
        showToast(`Cleared ${n} sent item${n === 1 ? '' : 's'}`);
      } else {
        clearSentConfirmUntil = Date.now() + 4000;
        void renderDrawer();
      }
    });

    const filterTabs = (
      [
        ['unsent', `Unsent (${unsent.length})`],
        ['all', `All (${all.length})`],
        ['sent', `Sent (${sent.length})`],
      ] as const
    ).map(([key, label]) => {
      const b = el('button', { type: 'button', className: 'fb-chip', textContent: label });
      b.dataset.fbFilter = key;
      b.setAttribute('aria-pressed', String(trayFilter === key));
      b.addEventListener('click', () => {
        trayFilter = key;
        void renderDrawer();
      });
      return b;
    });

    const catSelect = el('select', { className: 'fb-select' });
    catSelect.setAttribute('aria-label', 'Filter by category');
    catSelect.append(el('option', { value: '', textContent: 'All types' }));
    for (const c of FEEDBACK_CATEGORIES) {
      catSelect.append(el('option', { value: c, textContent: CATEGORY_LABEL[c], selected: trayCatFilter === c }));
    }
    catSelect.addEventListener('change', () => {
      trayCatFilter = (catSelect.value || '') as FeedbackCategory | '';
      void renderDrawer();
    });

    const listEl = el('div', { className: 'fb-list' });
    listEl.dataset.fb = 'list';

    if (visible.length === 0) {
      listEl.append(
        el('p', {
          className: 'fb-empty',
          textContent:
            all.length === 0
              ? 'No feedback saved yet. Tap the camera button while playing to snap a mini screenshot and add a comment.'
              : 'No items match this filter.',
        }),
      );
    } else {
      for (const item of visible) {
        const thumb = item.screenshot
          ? el('img', { className: 'fb-thumb', src: item.screenshot, alt: `Screenshot for ${itemLocation(item.context)}` })
          : el('div', { className: 'fb-thumb fb-thumb-empty', textContent: 'No image' });
        if (item.screenshot) {
          thumb.addEventListener('click', () => {
            lightboxImg.src = item.screenshot;
            lightbox.hidden = false;
          });
        }

        const editBtn = el('button', { type: 'button', className: 'fb-mini-btn', textContent: 'Edit' });
        editBtn.dataset.fbAction = 'edit';
        editBtn.addEventListener('click', () => {
          drawerOverlay.hidden = true;
          openComposer({
            editId: item.id,
            screenshot: item.screenshot,
            annotated: item.annotated,
            context: item.context,
            comment: item.comment,
            category: item.category,
            severity: item.severity,
          });
        });

        const copyBtn = el('button', { type: 'button', className: 'fb-mini-btn', textContent: 'Copy MD' });
        copyBtn.dataset.fbAction = 'copy';
        copyBtn.addEventListener('click', async () => {
          const ok = await copyText(formatItemMarkdown(item));
          showToast(ok ? 'Copied issue Markdown' : 'Copy failed');
        });

        const sendOneBtn = el('button', { type: 'button', className: 'fb-mini-btn', textContent: 'Send 1' });
        sendOneBtn.dataset.fbAction = 'send-one';
        sendOneBtn.addEventListener('click', () => void exportBatch([item], 'json'));

        const saveImgBtn = el('button', {
          type: 'button',
          className: 'fb-mini-btn',
          textContent: 'Image',
          disabled: !item.screenshot,
        });
        saveImgBtn.dataset.fbAction = 'image';
        saveImgBtn.addEventListener('click', () => {
          if (item.screenshot) downloadDataUrl(item.screenshot, `${item.id}.jpg`);
        });

        const delBtn = el('button', { type: 'button', className: 'fb-mini-btn fb-mini-danger', textContent: 'Delete' });
        delBtn.dataset.fbAction = 'delete';
        delBtn.addEventListener('click', () => void deps.store.remove(item.id));

        const row = el(
          'article',
          { className: `fb-item${item.exportedAt ? ' fb-item-sent' : ''}` },
          thumb,
          el(
            'div',
            { className: 'fb-item-body' },
            el(
              'div',
              { className: 'fb-item-meta' },
              el('span', { className: 'fb-pill', textContent: CATEGORY_LABEL[item.category] }),
              el('span', { className: `fb-pill fb-sev-${item.severity}`, textContent: SEVERITY_LABEL[item.severity] }),
              el('span', { className: 'fb-loc-pill', textContent: itemLocation(item.context) }),
              item.exportedAt ? el('span', { className: 'fb-sent-pill', textContent: 'Sent' }) : '',
            ),
            el('p', { className: 'fb-item-comment', textContent: item.comment || '(no comment yet — tap Edit)' }),
            el('div', { className: 'fb-item-sub', textContent: `${item.createdAt.slice(0, 19).replace('T', ' ')} · ${item.context.build}` }),
            el('div', { className: 'fb-item-actions' }, editBtn, copyBtn, sendOneBtn, saveImgBtn, delBtn),
          ),
        );
        row.dataset.fbId = item.id;
        listEl.append(row);
      }
    }

    const card = el(
      'div',
      { className: 'fb-card fb-drawer-card' },
      el(
        'div',
        { className: 'fb-head' },
        el('strong', { textContent: `Playtest Feedback (${unsent.length} unsent · ${all.length} total)` }),
        snapNowBtn,
        closeBtn,
      ),
      el('div', { className: 'fb-export-bar' }, exportUnsentBtn, exportAllBtn, exportHtmlBtn, clearSentBtn),
      el('div', { className: 'fb-filter-bar' }, ...filterTabs, catSelect),
      listEl,
      el('p', {
        className: 'fb-foot',
        textContent:
          'Stored on this device only until you export or share. Import bundles into individual tickets with: npm run feedback:import <file.json> -- --multica',
      }),
    );

    drawerOverlay.replaceChildren(card);
    drawerOverlay.hidden = false;
  }

  snapBtn.addEventListener('click', () => void openSnap());
  trayBtn.addEventListener('click', () => void renderDrawer());

  // Desktop keyboard shortcut: Shift+F triggers instant snap while feedback HUD is enabled.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !composerOverlay.hidden && composerOverlay.classList.contains('fb-annotating')) {
      e.preventDefault();
      (composerOverlay.querySelector('[data-fb="expand-draw"]') as HTMLButtonElement | null)?.click();
      return;
    }
    if (!hudVisible || !composerOverlay.hidden) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      void openSnap();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  return {
    isHudVisible: () => hudVisible,
    setHudVisible: (visible: boolean) => {
      hudVisible = visible;
      hud.hidden = !visible;
    },
    openSnap,
    openTray: renderDrawer,
    destroy: () => {
      offStore();
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(toastTimer);
      root.remove();
    },
  };
}
