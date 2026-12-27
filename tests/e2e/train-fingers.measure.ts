import { mkdirSync, writeFileSync } from 'node:fs';
import { test, waitFor } from './test';
import { finger, listen, sent, type Point, type Sent } from '../../tools/table/core/finger';
import { fingerTable } from '../../tools/table/train/finger';

/*
 * What real touches send to the train table on the built game (docs/audit/train-fingers.md is
 * written from this). Not part of the test run: a measuring tool.
 *
 *   E2E_MEASURE=1 E2E_MEASURE_OUT=<folder> npx playwright test train-fingers.measure.ts
 *
 * At each tablet size it opens a free, empty table and sends, each on a fresh table: a one-frame
 * tap; presses held 800 and 1500 ms; slides from 4 to 300 px; a quick slide in three big steps; a
 * finger that rests and trembles for two seconds; a second finger beside a resting one; two fingers
 * at once; and a wide contact on a square, on the line between two squares and just past it. For
 * each it writes every touch, pointer and click event the page was sent, and what lay on the table
 * afterwards (<folder>/train-fingers-<size>.json and .md).
 */
const OUT = process.env.E2E_MEASURE_OUT ?? 'test-results/train-fingers';
const SIZES = [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
];
const START = 'free-empty';

interface Measured {
  name: string;
  events: Sent[];
  /** The squares with a piece afterwards, by name ("straight 3 2"). */
  laid: string[];
  /** The rack item in hand afterwards. */
  hand: string;
  /** What lies under the point where the last finger lifted. */
  liftedOver?: string;
}

for (const size of SIZES) {
  test(`what real touches send to the train table at ${size.width}x${size.height}`, async ({ page }) => {
    test.setTimeout(waitFor(600_000));
    await page.setViewportSize(size);
    await fingerTable.open(page, START);
    const f = await finger(page);
    const first = await fingerTable.see(page);
    const squares = first.things.filter((t) => t.role === 'square');
    const cols = Math.max(...squares.map((s) => s.col ?? 0)) + 1;
    const square = (col: number, row: number) => squares[row * cols + col];
    const rack = first.things.find((t) => t.id === 'rack curve')!;
    const help = first.things.find((t) => t.name === 'Help')!;

    const geometry = await page.evaluate(() => {
      const d = document.querySelector('dialog.train')!;
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
      };
      const style = (el: Element) => {
        const s = getComputedStyle(el);
        return { touchAction: s.touchAction, userSelect: s.userSelect, overflow: s.overflow };
      };
      const cells = [...d.querySelectorAll('button.cell')];
      const [a, b] = [box(cells[0]), box(cells[1])];
      const below = box(cells[Number(getComputedStyle(d.querySelector('.track')!).getPropertyValue('--cols'))]);
      return {
        window: { w: innerWidth, h: innerHeight },
        dialog: box(d),
        table: box(d.querySelector('.track')!),
        square: a,
        gapAcross: Math.round((b.x - a.x - a.w) * 10) / 10,
        gapDown: Math.round((below.y - a.y - a.h) * 10) / 10,
        rackItem: box(d.querySelector('.train-rack button')!),
        barButton: box(d.querySelector('header button')!),
        styles: { dialog: style(d), table: style(d.querySelector('.track')!), square: style(cells[0]), rackItem: style(d.querySelector('.train-rack button')!) },
        pagesScrolls: document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth,
      };
    });

    const measured: Measured[] = [];
    const measure = async (name: string, act: () => Promise<Point | void>) => {
      await fingerTable.again(page, START);
      await listen(page);
      const lifted = await act();
      await page.waitForTimeout(500);
      const seen = await fingerTable.see(page);
      const liftedOver = lifted ? await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? document.elementFromPoint(x, y)?.tagName.toLowerCase() ?? 'nothing', lifted) : undefined;
      measured.push({ name, events: await sent(page), laid: seen.things.filter((t) => t.role === 'square' && seen.state.squares[t.at ?? 0]?.kind).map((t) => t.name), hand: seen.state.tool, liftedOver });
    };
    const a = square(1, 1);
    const b = square(5, 3);

    await measure('a one-frame tap on a square', () => f.tap(a));
    for (const ms of [30, 150, 800, 1500]) await measure(`a press held ${ms} ms on a square`, () => f.hold(a, ms));
    await measure('a press held 800 ms on a rack item', () => f.hold(rack, 800));
    await measure('a press held 800 ms on the Help button', () => f.hold(help, 800));
    for (const px of [4, 8, 12, 14, 15, 16, 18, 20, 30, 40, 60]) {
      await measure(`a press on a square that slides ${px} px`, async () => {
        const to = { x: a.x + px, y: a.y };
        await f.slide(a, to, { stepPx: Math.min(10, px) });
        return to;
      });
    }
    await measure('a slide of 300 px across squares, 10 px a step', async () => {
      const to = { x: a.x + 300, y: a.y };
      await f.slide(a, to);
      return to;
    });
    await measure('a quick slide of 300 px across squares, in 3 steps', async () => {
      const to = { x: a.x + 300, y: a.y };
      await f.slide(a, to, { stepPx: 100 });
      return to;
    });
    await measure('a rack item slid 20 px', () => f.slide(rack, { x: rack.x, y: rack.y - 20 }));
    await measure('a rack item slid 40 px', () => f.slide(rack, { x: rack.x, y: rack.y - 40 }));
    await measure('a rack item dragged onto a square', async () => {
      await f.slide(rack, b, { stepPx: 24 });
      return b;
    });
    await measure('a finger that rests on a square for 2 s and trembles', () => f.resting(a, 2000));
    await measure('a finger rests on a square, a second taps another square', () => f.second(a, b));
    await measure('a finger rests on a square, a second taps a rack item', () => f.second(a, rack));
    await measure('a finger rests on a rack item, a second taps a square', () => f.second(rack, b));
    await measure('a second finger slides 300 px across squares while one rests', async () => {
      // The second finger is not the first one down: what does a slide by it send?
      const cdp = await page.context().newCDPSession(page);
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      const rest = { x: b.x, y: b.y, id: 0 };
      await send('touchStart', [rest]);
      await page.waitForTimeout(200);
      await send('touchStart', [rest, { x: a.x, y: a.y, id: 1 }]);
      for (let i = 1; i <= 30; i++) {
        await page.waitForTimeout(16);
        await send('touchMove', [rest, { x: a.x + i * 10, y: a.y, id: 1 }]);
      }
      await send('touchEnd', [{ x: a.x + 300, y: a.y, id: 1 }]);
      await page.waitForTimeout(200);
      await send('touchEnd', []);
      await cdp.detach();
    });
    await measure('two fingers land on two squares together', () => f.together(a, b, 150));
    await measure('a wide contact (80 px across) on the middle of a square', () => f.hold(a, 150, 40));
    const edge = { x: a.x + a.w / 2 + geometry.gapAcross / 2, y: a.y };
    await measure('a wide contact (80 px across) on the line between two squares', () => f.hold(edge, 150, 40));
    await measure('a one-frame tap on the line between two squares', () => f.tap(edge));
    await measure('a wide contact (80 px across) 6 px into the next square', () => f.hold({ x: edge.x + 6, y: a.y }, 150, 40));
    await f.done();

    mkdirSync(OUT, { recursive: true });
    const name = `${OUT}/train-fingers-${size.width}x${size.height}`;
    writeFileSync(`${name}.json`, JSON.stringify({ geometry, measured }, null, 2) + '\n');
    const count = (m: Measured, type: string) => m.events.filter((e) => e.type === type).length;
    const rows = measured.map((m) => {
      const click = m.events.find((e) => e.type === 'click');
      const targets = [...new Set(m.events.filter((e) => e.type.startsWith('pointer')).map((e) => e.on))].join(', ');
      const down = m.events.filter((e) => e.type === 'pointerdown').map((e) => `${e.primary ? 'first' : 'not first'} ${e.w}x${e.h}`).join('; ');
      return `| ${m.name} | ${count(m, 'pointerdown')} (${down}) | ${count(m, 'pointermove')} | ${count(m, 'pointerup')} | ${count(m, 'pointercancel')} | ${click ? `on "${click.on}" at ${click.x},${click.y}` : 'none'} | ${count(m, 'contextmenu')} | ${targets} | ${m.liftedOver ?? ''} | ${m.laid.join(', ') || 'nothing'} | ${m.hand} |`;
    });
    writeFileSync(
      `${name}.md`,
      `# Train table: what real touches send at ${size.width}x${size.height}\n\n\`\`\`json\n${JSON.stringify(geometry, null, 2)}\n\`\`\`\n\n| Touch | pointerdown | pointermove | pointerup | pointercancel | click | contextmenu | pointer events went to | lifted over | on the table after | in hand after |\n|---|---|---|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`,
    );
  });
}
