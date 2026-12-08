// PANT-2038, playtest check C4: is the guide in the app as good as the test bed's render?
//
// Opens the app with ?guide=still (the guide holds one pose, facing the child) on a 2x screen,
// crops the guide and its eyes, and compares each crop with the test bed's render of the same
// pose and size (proof/guide.html), kept in tests/reference/guide-c4/. Only the pixels the guide
// itself covers in the reference are compared, so the map behind it does not matter.
//
//   node scripts/guide-check.mjs [app url] [--out dir]
//   node scripts/guide-check.mjs --update [dev server url]     re-render the references from the test bed
//
// The app url defaults to http://localhost:4173/ (`npm run preview`); a deploy is checked by giving
// its url. --update needs the dev server (`npm run dev`), as the test bed is not in the app build.
//
// Two numbers per crop:
//   diff   mean colour difference over the guide's pixels, 0 to 255. Off-model parts, a wrong
//          eye, a misplaced part or a wrong size all raise it.
//   sharp  how much fine detail there is, against the reference (1 = the same). A blurry or
//          stretched guide lowers it; a picture shrunk too far without mipmaps sparkles and
//          crunches, which raises it past 1 (the old eyes measured 1.52).
// Exits 1 when a crop is past its limit. Writes the crops, a side by side and report.json to --out.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const REF = 'tests/reference/guide-c4'
const VIEW = { width: 1180, height: 820 }
const DPR = 2
const PAD = 6
/**
 * Limits, from measurements on the dev server (webgl, 2x): before PANT-2038 the eyes measured
 * diff 20.3 and sharp 1.52, the guide diff 7.4; after, eyes 5.0 / 0.74 and guide 5.8 / 0.53.
 * minSharp is held low for now: the game canvas is drawn at 1180 x 820 and the browser stretches
 * it to the screen, so on a 2x screen the whole game is soft whatever the guide's pictures are.
 * Once the canvas is drawn at the screen's resolution, raise minSharp to about 0.85.
 */
const LIMITS = { guide: { maxDiff: 7, minSharp: 0.4, maxSharp: 1.15 }, eyes: { maxDiff: 11, minSharp: 0.4, maxSharp: 1.15 } }

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args.splice(i, 2)[1] : undefined
}
const update = args.includes('--update') && args.splice(args.indexOf('--update'), 1).length > 0
const out = flag('--out') ?? 'test-results/guide-c4'
const base = (args[0] ?? (update ? 'http://localhost:5173/' : 'http://localhost:4173/')).replace(/\/?$/, '/')

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: DPR, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  if (update) {
    mkdirSync(REF, { recursive: true })
    await page.goto(`${base}proof/guide.html?dpr=${DPR}`)
    await page.waitForFunction(() => document.getElementById('stage')?.dataset.guideBox, null, { timeout: 60_000 })
    await page.waitForTimeout(500)
    const marks = await page.evaluate(() => ({ ...document.getElementById('stage').dataset }))
    const shot = await page.screenshot({ omitBackground: true })
    for (const part of ['guide', 'eyes']) {
      const box = boxOf(marks[part === 'guide' ? 'guideBox' : 'guideEyes'], { x: 0, y: 0, scale: 1 })
      writeFileSync(join(REF, `${part}.png`), await crop(browser, shot, box))
    }
    writeFileSync(join(REF, 'render.json'), JSON.stringify({ page: 'proof/guide.html', dpr: DPR, pad: PAD, renderer: marks.renderer, guideBox: marks.guideBox, guideEyes: marks.guideEyes }, null, 2) + '\n')
    console.log(`references written to ${REF} (${marks.renderer})`)
  } else {
    mkdirSync(out, { recursive: true })
    await page.goto(`${base}?guide=still`)
    await page.waitForFunction(() => document.getElementById('game')?.dataset.guideBox, null, { timeout: 60_000 })
    // The camera eases onto the guide: wait until the boxes stop moving.
    let marks = {}
    for (let i = 0, same = 0; i < 40 && same < 3; i++) {
      await page.waitForTimeout(250)
      const now = await page.evaluate(() => ({ ...document.getElementById('game').dataset }))
      same = now.guideBox === marks.guideBox ? same + 1 : 0
      marks = now
    }
    const canvas = await page.evaluate(() => {
      const r = document.querySelector('#game canvas').getBoundingClientRect()
      return { x: r.x, y: r.y, scale: r.width / 1180 }
    })
    const shot = await page.screenshot()
    const report = { app: base, renderer: marks.renderer, errors, parts: {} }
    let failed = errors.length > 0
    for (const part of ['guide', 'eyes']) {
      const box = boxOf(marks[part === 'guide' ? 'guideBox' : 'guideEyes'], canvas)
      const app = await crop(browser, shot, box)
      const ref = readFileSync(join(REF, `${part}.png`))
      const result = await compare(browser, ref, app)
      writeFileSync(join(out, `${part}-app.png`), app)
      writeFileSync(join(out, `${part}-ref.png`), ref)
      writeFileSync(join(out, `${part}-side.png`), result.side)
      const limit = LIMITS[part]
      const ok = result.diff <= limit.maxDiff && result.sharp >= limit.minSharp && result.sharp <= limit.maxSharp
      failed ||= !ok
      report.parts[part] = { diff: round(result.diff), sharp: round(result.sharp), offset: result.offset, limit, ok }
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${part}: diff ${round(result.diff)} (max ${limit.maxDiff}), sharp ${round(result.sharp)} (${limit.minSharp} to ${limit.maxSharp})`)
    }
    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n')
    if (errors.length) console.log('page errors:', errors)
    process.exitCode = failed ? 1 : 0
  }
} finally {
  await browser.close()
}

function round(v) {
  return Math.round(v * 100) / 100
}

/** A marked box "x,y,w,h" (design px) as screenshot px, padded, from a canvas at `at`. */
function boxOf(mark, at) {
  if (!mark) throw new Error('the page did not mark the guide (is ?guide=still in this build?)')
  const [x, y, w, h] = mark.split(',').map(Number)
  const k = at.scale * DPR
  return { x: Math.round((at.x + (x - PAD) * at.scale) * DPR), y: Math.round((at.y + (y - PAD) * at.scale) * DPR), w: Math.round((w + 2 * PAD) * k), h: Math.round((h + 2 * PAD) * k) }
}

/** Run `fn(arg)` in a blank page, where canvases do the pixel work. */
async function inPage(browser, fn, arg) {
  const page = await browser.newPage()
  try {
    return await page.evaluate(fn, arg)
  } finally {
    await page.close()
  }
}

async function crop(browser, png, box) {
  const data = await inPage(
    browser,
    async ({ png, box }) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
      const c = new OffscreenCanvas(box.w, box.h)
      c.getContext('2d').drawImage(img, -box.x, -box.y)
      const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())
      let s = ''
      for (let k = 0; k < bytes.length; k += 0x8000) s += String.fromCharCode(...bytes.subarray(k, k + 0x8000))
      return btoa(s)
    },
    { png: png.toString('base64'), box },
  )
  return Buffer.from(data, 'base64')
}

/**
 * Compare an app crop with a reference crop over the reference's solid pixels, at the shift
 * (up to 3 px each way) that matches best, as the guide can sit a fraction of a pixel apart.
 */
async function compare(browser, ref, app) {
  const r = await inPage(
    browser,
    async ({ ref, app }) => {
      const load = async (b64) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
        const c = new OffscreenCanvas(img.width, img.height)
        const g = c.getContext('2d')
        g.drawImage(img, 0, 0)
        return { w: img.width, h: img.height, d: g.getImageData(0, 0, img.width, img.height).data, img }
      }
      const R = await load(ref)
      const A = await load(app)
      const S = 3
      const at = (im, x, y) => (y * im.w + x) * 4
      const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
      // Solid in the reference, and its four neighbours too (edges are where the backgrounds differ).
      const solid = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => R.d[at(R, x + dx, y + dy) + 3] >= 250)
      const mask = []
      for (let y = S + 1; y < R.h - S - 1; y++) for (let x = S + 1; x < R.w - S - 1; x++) if (solid(x, y)) mask.push([x, y])
      let best = { diff: Infinity, ox: 0, oy: 0 }
      for (let oy = -S; oy <= S; oy++) {
        for (let ox = -S; ox <= S; ox++) {
          let sum = 0
          let n = 0
          for (const [x, y] of mask) {
            const ax = x + ox
            const ay = y + oy
            if (ax < 0 || ay < 0 || ax >= A.w || ay >= A.h) continue
            const i = at(R, x, y)
            const j = at(A, ax, ay)
            sum += (Math.abs(R.d[i] - A.d[j]) + Math.abs(R.d[i + 1] - A.d[j + 1]) + Math.abs(R.d[i + 2] - A.d[j + 2])) / 3
            n++
          }
          const diff = n ? sum / n : Infinity
          if (diff < best.diff) best = { diff, ox, oy }
        }
      }
      // Fine detail: luma steps to the right and down neighbour, summed over the mask.
      let gr = 0
      let ga = 0
      for (const [x, y] of mask) {
        const ax = x + best.ox
        const ay = y + best.oy
        if (ax < 0 || ay < 0 || ax + 1 >= A.w || ay + 1 >= A.h) continue
        gr += Math.abs(luma(R.d, at(R, x, y)) - luma(R.d, at(R, x + 1, y))) + Math.abs(luma(R.d, at(R, x, y)) - luma(R.d, at(R, x, y + 1)))
        ga += Math.abs(luma(A.d, at(A, ax, ay)) - luma(A.d, at(A, ax + 1, ay))) + Math.abs(luma(A.d, at(A, ax, ay)) - luma(A.d, at(A, ax, ay + 1)))
      }
      // Side by side: reference on a mid grey, the app, and the difference (brighter = further off).
      const side = new OffscreenCanvas(R.w * 3, R.h)
      const g = side.getContext('2d')
      g.fillStyle = '#808080'
      g.fillRect(0, 0, R.w, R.h)
      g.drawImage(R.img, 0, 0)
      g.drawImage(A.img, R.w - best.ox, -best.oy)
      const heat = g.createImageData(R.w, R.h)
      for (let k = 3; k < heat.data.length; k += 4) heat.data[k] = 255
      for (const [x, y] of mask) {
        const i = at(R, x, y)
        const j = at(A, x + best.ox, y + best.oy)
        const v = Math.min(255, ((Math.abs(R.d[i] - A.d[j]) + Math.abs(R.d[i + 1] - A.d[j + 1]) + Math.abs(R.d[i + 2] - A.d[j + 2])) / 3) * 4)
        heat.data.set([v, v * 0.4, 0, 255], i)
      }
      g.putImageData(heat, R.w * 2, 0)
      const blob = await side.convertToBlob({ type: 'image/png' })
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let s = ''
      for (let k = 0; k < bytes.length; k += 0x8000) s += String.fromCharCode(...bytes.subarray(k, k + 0x8000))
      return { diff: best.diff, sharp: gr > 0 ? ga / gr : 0, offset: [best.ox, best.oy], side: btoa(s), pixels: mask.length }
    },
    { ref: ref.toString('base64'), app: app.toString('base64') },
  )
  return { ...r, side: Buffer.from(r.side, 'base64') }
}
