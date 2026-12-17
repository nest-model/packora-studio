// Быстрая визуальная проверка: node scripts/shot.mjs <url> <out.png> [waitMs] [w] [h] [actions.json]
import { chromium } from '@playwright/test';
const [url, out, wait = '4000', w = '1440', h = '900', actions] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
await page.goto(url);
await page.waitForTimeout(+wait);
if (actions) {
  const { default: fs } = await import('node:fs');
  for (const a of JSON.parse(fs.readFileSync(actions, 'utf8'))) {
    if (a.click) await page.click(a.click);
    if (a.wait) await page.waitForTimeout(a.wait);
    if (a.shot) await page.screenshot({ path: a.shot });
    if (a.eval) console.log('EVAL', await page.evaluate(a.eval));
  }
}
await page.screenshot({ path: out });
console.log('ERRORS', errors.length); errors.slice(0, 20).forEach((e) => console.log(e.slice(0, 400)));
await browser.close();
