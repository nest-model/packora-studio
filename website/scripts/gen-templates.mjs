// Генерация текстур-шаблонов для Blender и документации:
//   templates/<model>/<surface>_{uvtest,brand,mask}.png
// Требует запущенный dev-сервер: node scripts/gen-templates.mjs [model] [baseUrl]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2] : null;
const base = process.argv[3] ?? 'http://localhost:5173/';
const STYLE = { cup_350: 'bold', paper_bag: 'classic', burger_box: 'pattern', pizza_box: 'bold', doypack: 'bold' };

const browser = await chromium.launch();
const page = await browser.newPage();
for (const f of fs.readdirSync(path.join(root, 'models'))) {
  if (!f.endsWith('.json')) continue;
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'models', f), 'utf8'));
  if (only && meta.id !== only) continue;
  const outDir = path.join(root, 'templates', meta.id);
  fs.mkdirSync(outDir, { recursive: true });
  for (const s of meta.surfaces) {
    for (const kind of ['uvtest', 'brand', 'mask']) {
      await page.goto(`${base}#/dev/texture?model=${meta.id}&surface=${s.id}&kind=${kind}&style=${STYLE[meta.id] ?? 'bold'}&ppm=8`);
      await page.waitForFunction(() => window.__texture || window.__textureError, null, { timeout: 30000 });
      const err = await page.evaluate(() => window.__textureError);
      if (err) throw new Error(err);
      const data = await page.evaluate(() => window.__texture);
      const file = path.join(outDir, `${s.id}_${kind}.png`);
      fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
      console.log('wrote', path.relative(root, file));
      await page.evaluate(() => { delete window.__texture; });
    }
  }
}
await browser.close();
