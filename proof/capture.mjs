// PANT-1808 proof: screenshot each mode and read its numbers (window.__proof).
// Usage: start `npx vite --port 5288` then `node proof/capture.mjs http://localhost:5288 <outDir> [seconds]`.
// No GPU here, so WebGL is drawn in software: frame rates are only relative between modes, not tablet numbers.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const [base = 'http://localhost:5288', out = 'proof-out', secs = '6'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const runs = [
  ['compare', '?mode=compare'],
  ['spin', '?mode=compare&spin=1'],
  ['puppet8', '?mode=puppet&n=8'],
  ['baked8', '?mode=baked&n=8'],
  ['live8', '?mode=live&n=8'],
]
const browser = await chromium.launch({ args: ['--disable-gpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
const results = {}
try {
  for (const [name, q] of runs) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(`${base}/proof/turn.html${q}`)
    await page.waitForFunction(() => window.__proof?.ready, null, { timeout: 120_000 })
    await page.waitForTimeout(Number(secs) * 1000)
    await page.screenshot({ path: `${out}/${name}.png` })
    await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 80 })
    results[name] = { ...(await page.evaluate(() => window.__proof)), errors, load: readFileSync('/proc/loadavg', 'utf8').split(' ')[0] }
    await page.close()
  }
} finally {
  await browser.close()
}
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 2))
console.log(JSON.stringify(results, null, 2))
