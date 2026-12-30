import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test, waitFor } from './test';
import { recordSpeech } from './helpers';

/**
 * The founder's 12-20 asks for the Voice Studio (src/ui/voiceStudio/voiceStudioPage.ts):
 * no data lost on the v1 → v2 upgrade, a visible autosave (and loud when a save fails), the Sound
 * Audit's clips brought in as his takes, and the phonics run opening where he left off.
 */
// The founder records in Firefox: this spec also runs there (its fake mic comes from prefs, not a permission).
test.use({ permissions: async ({ browserName }, use) => use(browserName === 'chromium' ? ['microphone'] : []) });

const guide = JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines as Record<string, { text: string }>;
const plain = Object.entries(guide)
  .filter(([, l]) => !l.text.includes('{'))
  .slice(0, 3)
  .map(([k, l]) => ({ id: `guide.${k}`, text: l.text }));

const ready = (page: Page) => expect(page.locator('#voice-studio')).toHaveAttribute('data-ready', '1', { timeout: waitFor(30_000) });

/** On a page of the same origin that does not run the app: puts records in an IndexedDB, made at `version` with `stores`. */
async function seedDb(page: Page, db: { name: string; version: number; stores: Record<string, { keyPath: string; index?: string; rows: unknown[] }> }): Promise<void> {
  await page.evaluate(
    ({ name, version, stores }) =>
      new Promise<void>((resolve, reject) => {
        // The words hash (src/core/voicePack.ts textHash) and a short tone as a WAV blob, made here.
        const hash = (t: string) => {
          let h = 0x811c9dc5;
          for (const b of new TextEncoder().encode(t)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
          return h.toString(16).padStart(8, '0');
        };
        const wav = () => {
          const rate = 16000;
          const n = Math.round(rate * 0.6);
          const buf = new DataView(new ArrayBuffer(44 + n * 2));
          const str = (o: number, s: string) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
          str(0, 'RIFF');
          buf.setUint32(4, 36 + n * 2, true);
          str(8, 'WAVEfmt ');
          buf.setUint32(16, 16, true);
          buf.setUint16(20, 1, true);
          buf.setUint16(22, 1, true);
          buf.setUint32(24, rate, true);
          buf.setUint32(28, rate * 2, true);
          buf.setUint16(32, 2, true);
          buf.setUint16(34, 16, true);
          str(36, 'data');
          buf.setUint32(40, n * 2, true);
          for (let i = 0; i < n; i++) buf.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 330 * i) / rate) * 12000), true);
          return new Blob([buf.buffer], { type: 'audio/wav' });
        };
        // Rows may say { $hash: text } and { $wav: true }: filled in here.
        const fill = (row: Record<string, unknown>) => {
          const out: Record<string, unknown> = { ...row };
          if (typeof row.$hashOf === 'string') {
            out.hash = hash(row.$hashOf);
            out.key = `${row.$keyPrefix ?? ''}${row.id as string}#${out.hash as string}`;
          }
          if (row.$wav) out.blob = wav();
          delete out.$hashOf;
          delete out.$keyPrefix;
          delete out.$wav;
          return out;
        };
        const open = indexedDB.open(name, version);
        open.onupgradeneeded = () => {
          for (const [s, def] of Object.entries(stores)) {
            if (open.result.objectStoreNames.contains(s)) continue;
            const os = open.result.createObjectStore(s, { keyPath: def.keyPath });
            if (def.index) os.createIndex(def.index, def.index);
          }
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const d = open.result;
          const names = Object.keys(stores);
          const tx = d.transaction(names, 'readwrite');
          for (const s of names) for (const r of stores[s]!.rows) tx.objectStore(s).put(fill(r as Record<string, unknown>));
          tx.oncomplete = () => {
            d.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    db,
  );
}

/** A take row the way the v1 store saved it: no voice, key `<id>#<hash>`. */
const v1Take = (id: string, text: string, recordedAt = '2026-12-19T18:30:00.000Z') => ({ $hashOf: text, id, text, $wav: true, mime: 'audio/wav', ext: 'wav', durationMs: 600, recordedAt });

test('his v1 takes and marks are all still his after the upgrade, with the saved count showing', async ({ page }) => {
  test.slow();
  await page.goto('./robots.txt');
  await seedDb(page, {
    name: 'kla-voice-studio',
    version: 1,
    stores: {
      takes: { keyPath: 'key', index: 'id', rows: plain.map((l) => v1Take(l.id, l.text)) },
      marks: { keyPath: 'id', rows: [{ id: plain[1]!.id, verdict: 'redo', note: 'too fast, warmer', updatedAt: '2026-12-19T18:31:00.000Z' }] },
    },
  });
  await page.goto('./?voiceStudio=1');
  await ready(page);
  await expect(page.getByTestId('vs-save')).toHaveAttribute('data-state', 'saved');
  await expect(page.getByTestId('vs-save-text')).toContainText(`${plain.length} takes saved in this browser · last saved`);
  await page.getByTestId('vs-search').fill('guide.');
  for (const l of plain) await expect(page.locator(`.vs-row[data-line-id="${l.id}"]`)).toHaveAttribute('data-state', 'recorded');
  await expect(page.locator(`.vs-row[data-line-id="${plain[1]!.id}"]`)).toHaveClass(/v-redo/);
  await page.locator(`.vs-row[data-line-id="${plain[1]!.id}"]`).click();
  await expect(page.getByTestId('vs-note')).toHaveValue('too fast, warmer');
  await expect(page.getByTestId('vs-totals')).toContainText(/^founder: [1-9]/);
});

test('a take store it cannot open is said loudly, with an export of everything in it (never an empty studio)', async ({ page }) => {
  await page.goto('./robots.txt');
  // A newer version than this page knows (as after a rollback): the open fails with VersionError.
  await seedDb(page, { name: 'kla-voice-studio', version: 3, stores: { takes: { keyPath: 'key', index: 'id', rows: plain.map((l) => v1Take(l.id, l.text)) } } });
  await page.goto('./?voiceStudio=1');
  await ready(page);
  await expect(page.getByTestId('vs-db-error')).toBeVisible();
  await expect(page.getByTestId('vs-db-error')).toContainText('Nothing has been deleted');
  await expect(page.getByTestId('vs-list')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByTestId('vs-rescue-export').click();
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/^ramble-hollow-voice-studio-rescue-.*\.zip$/);
  const zip = readFileSync(await d.path());
  expect(zip.includes(Buffer.from('all-takes/takes.json'))).toBe(true);
  expect(zip.includes(Buffer.from('manifest.json'))).toBe(true);
  await expect(page.getByTestId('vs-db-error')).toContainText(`Exported ${plain.length} takes`);
});

test('autosave: the status counts each take, a failed save turns red with an export, typed notes and directions keep, leaving mid-take asks first', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  // A switch that makes saving a take fail (a full disk), to see the red status.
  await page.addInitScript(() => {
    const w = window as unknown as { __failTakes?: boolean };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      if (w.__failTakes && this.name === 'takes') throw new DOMException('The disk is full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  const deck = page.getByTestId('vs-deck');
  const save = page.getByTestId('vs-save');
  const pending = () => page.evaluate(() => (window as unknown as { __vsPending: () => number }).__vsPending());
  await page.goto('./?voiceStudio=1');
  await ready(page);
  await expect(page.getByTestId('vs-save-text')).toHaveText('0 takes saved in this browser');
  const pick = async (id: string) => {
    await page.getByTestId('vs-search').fill(id);
    await page.locator(`.vs-row[data-line-id="${id}"]`).click();
    await expect(deck).toHaveAttribute('data-line-id', id);
  };
  await pick(plain[0]!.id);

  // A take: saved on stop, counted from the database, with the time.
  await page.getByTestId('vs-record').click();
  await page.getByTestId('vs-mic-ok').click();
  await expect(page.getByTestId('vs-record')).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  // Leaving while recording asks first.
  let asked = '';
  page.once('dialog', (dlg) => {
    asked = dlg.type();
    void dlg.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => asked, { timeout: waitFor(5_000) }).toBe('beforeunload');
  await page.waitForTimeout(800);
  await page.keyboard.press('Space');
  await expect(deck).toHaveAttribute('data-state', 'recorded', { timeout: waitFor(15_000) });
  await expect(page.getByTestId('vs-save-text')).toContainText(/^1 take saved in this browser · last saved \d/);
  expect(await pending()).toBe(0);

  // A note and his own direction save as he types (no button), and come back after a reload.
  await page.getByTestId('vs-note').fill('softer at the end');
  await page.getByTestId('vs-my-direction').fill('Like greeting a friend at the door');
  await expect.poll(pending, { timeout: waitFor(5_000) }).toBe(0);
  await page.reload();
  await ready(page);
  await pick(plain[0]!.id);
  await expect(page.getByTestId('vs-note')).toHaveValue('softer at the end');
  await expect(page.getByTestId('vs-my-direction')).toHaveValue('Like greeting a friend at the door');
  await expect(page.getByTestId('vs-direction')).toContainText('✎ Yours: Like greeting a friend at the door');
  await expect(page.getByTestId('vs-save-text')).toContainText('1 take saved in this browser');

  // A take that does not reach the database: red, says so, offers the export (and the export clears it).
  await page.evaluate(() => ((window as unknown as { __failTakes: boolean }).__failTakes = true));
  await pick(plain[1]!.id);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('vs-record')).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  await page.waitForTimeout(800);
  await page.keyboard.press('Space');
  await expect(save).toHaveClass(/bad/, { timeout: waitFor(15_000) });
  await expect(save).toHaveAttribute('data-state', 'error');
  await expect(page.getByTestId('vs-save-text')).toContainText('NOT saved');
  await expect(page.getByTestId('vs-save-text')).toContainText('The disk is full');
  const download = page.waitForEvent('download');
  await page.getByTestId('vs-save-export').click();
  expect((await download).suggestedFilename()).toMatch(/^ramble-hollow-founder-takes-/);
  await expect(save).not.toHaveClass(/bad/);
});

test('his Sound Audit clips come in as founder takes for the phoneme lines, in one click', async ({ page }) => {
  test.slow();
  await page.goto('./robots.txt');
  // As src/ui/soundAuditClipStore.ts saves them: kla-sound-audit / clips, keyed by the phoneme row id.
  await seedDb(page, {
    name: 'kla-sound-audit',
    version: 1,
    stores: {
      clips: {
        keyPath: 'id',
        rows: [
          { id: 'sh', $wav: true, mime: 'audio/wav', ext: 'wav', durationMs: 600, recordedAt: '2026-12-19T19:00:00.000Z' },
          { id: 'ch', $wav: true, mime: 'audio/wav', ext: 'wav', durationMs: 600, recordedAt: '2026-12-19T19:01:00.000Z' },
          { id: 'not-a-sound', $wav: true, mime: 'audio/wav', ext: 'wav', durationMs: 600, recordedAt: '2026-12-19T19:02:00.000Z' },
        ],
      },
    },
  });
  await page.goto('./?voiceStudio=1');
  await ready(page);
  const bring = page.getByTestId('vs-audit-import');
  await expect(bring).toHaveText(/\(2\)/);
  await bring.click();
  await expect(page.getByTestId('vs-toast')).toContainText('Brought in 2 Sound Audit clips as founder takes');
  await expect(bring).toHaveCount(0);
  await expect(page.getByTestId('vs-save-text')).toContainText('2 takes saved in this browser');
  await page.getByTestId('vs-search').fill('letters.phoneme.sh');
  const row = page.locator('.vs-row[data-line-id="letters.phoneme.sh"]');
  await expect(row).toHaveAttribute('data-state', 'recorded');
  await expect(row.locator('.t-audit')).toBeVisible();
  // Kept, and not offered again.
  await page.reload();
  await ready(page);
  await expect(page.getByTestId('vs-save-text')).toContainText('2 takes saved in this browser');
  await expect(bring).toHaveCount(0);
});

test('the phonics list and run open where he left off (the digraphs), with Start at to pick a unit', async ({ page }) => {
  test.slow();
  await page.goto('./?voiceStudio=1');
  await ready(page);
  await page.getByTestId('vs-group-phonics').click();
  // Every phonics line of units 1-6, in the list's teaching order.
  const before = await page.evaluate(() => {
    const out: { id: string; text: string }[] = [];
    for (const n of document.querySelectorAll('[data-testid="vs-list"] > *')) {
      if (n.classList.contains('vs-list-head') && /^Unit 7/.test(n.textContent ?? '')) break;
      const id = (n as HTMLElement).dataset.lineId;
      if (id) out.push({ id, text: n.querySelector('.vs-row-text')?.textContent ?? '' });
    }
    const head = [...document.querySelectorAll('.vs-list-head')].find((h) => /^Unit 7/.test(h.textContent ?? ''));
    let next = head?.nextElementSibling ?? null;
    while (next && !(next as HTMLElement).dataset.lineId) next = next.nextElementSibling;
    return { out, unit7: (next as HTMLElement | null)?.dataset.lineId ?? '' };
  });
  expect(before.out.length).toBeGreaterThan(20);
  expect(before.unit7).toMatch(/^letters\.phoneme\.sh$|^letters\./);
  // His takes of all of them (founder keys, as v1 and v2 both write them).
  await seedDb(page, { name: 'kla-voice-studio', version: 2, stores: { takes: { keyPath: 'key', index: 'id', rows: before.out.map((l) => v1Take(l.id, l.text)) } } });
  await page.reload();
  await ready(page);
  // The list comes back on Phonics, on the first sound he still needs.
  await expect(page.getByTestId('vs-deck')).toHaveAttribute('data-line-id', before.unit7);
  await expect(page.getByTestId('vs-save-text')).toContainText(`${before.out.length} takes saved`);

  await page.getByTestId('vs-run').click();
  const startAt = page.getByTestId('vs-start-at');
  await expect(startAt).toHaveValue('u7');
  await expect(startAt.locator('option:checked')).toContainText('you left off here');
  await page.getByTestId('vs-start-at-go').click();
  await expect(page.locator('.vs-run-box')).toHaveAttribute('data-line-id', before.unit7);
  // Its place is saved straight away.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.voiceStudio.sessions.v1') ?? '[]') as { key: string; at: number; order: string[] }[]);
  const run = saved.find((s) => s.key === 'founder|phonics:*');
  expect(run?.order[run.at]).toBe(before.unit7);
  // Start at another unit.
  await page.keyboard.press('Escape');
  await page.getByTestId('vs-run').click();
  await startAt.selectOption('u2');
  await page.getByTestId('vs-start-at-go').click();
  await expect(page.locator('.vs-run-box')).toHaveAttribute('data-line-id', /^letters\./);
  const u2 = await page.locator('.vs-run-box').getAttribute('data-line-id');
  expect(before.out.findIndex((l) => l.id === u2)).toBeGreaterThan(0);
});
