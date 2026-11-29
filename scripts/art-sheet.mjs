import { chromium } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
const dir = process.argv[2], out = process.argv[3];
const svgs = readdirSync(dir).filter(f => f.endsWith('.svg')).sort();
const pal = JSON.parse(readFileSync(dir + '/palette.json', 'utf8'));
const cells = svgs.map(f => `<figure><div class="art">${readFileSync(dir + '/' + f, 'utf8')}</div><figcaption>${f}</figcaption></figure>`).join('');
const sw = Object.entries(pal).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `<div class="sw"><span style="background:${v}"></span>${k}<br>${v}</div>`).join('');
const html = `<html><body style="margin:0;font:14px system-ui;background:${pal.sky};color:${pal.ink}">
<style>.grid{display:flex;flex-wrap:wrap;gap:16px;padding:20px}figure{margin:0;background:${pal.cream};border-radius:18px;padding:12px;text-align:center}.art{height:230px;display:flex;align-items:center;justify-content:center}.art svg{transform:scale(1)}.sw{display:inline-block;width:104px;margin:6px;text-align:center;font-size:12px}.sw span{display:block;height:40px;border-radius:12px;border:3px solid ${pal.ink}}h1{margin:20px 20px 0}</style>
<h1>Default look: Nubbin and the world style</h1><div class="grid">${cells}</div><div style="padding:0 14px 20px">${sw}</div></body></html>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
await p.setContent(html); await p.screenshot({ path: out, fullPage: true }); await b.close();
