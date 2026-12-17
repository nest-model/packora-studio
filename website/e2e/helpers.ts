import { expect, type Page } from '@playwright/test';

export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`);
  });
  return errors;
}

/** Ждём, пока 3D-модель загрузится (оверлей загрузки исчезнет) */
export async function waitModel(page: Page) {
  await expect(page.getByTestId('viewport-3d').locator('canvas')).toBeVisible();
  await expect(page.locator('.vp-loading')).toHaveCount(0, { timeout: 45_000 });
}

/** Доля пикселей канваса, отличающихся от фона (грубая проверка, что модель отрисована) */
export async function canvasCoverage(page: Page, selector = '[data-testid=viewport-3d] canvas') {
  const shot = await page.locator(selector).screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const bg = [d[0], d[1], d[2]];
    let n = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 30) n++;
    }
    return n / (d.length / 16);
  }, shot.toString('base64'));
}

/** Открыть вкладку левой панели (повторный клик по активной вкладке сворачивает панель) */
export async function openTab(page: Page, id: string) {
  const b = page.getByTestId(`tab-${id}`);
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
}

/** Число тёмных пикселей в центральной области 3D-вида (проверка, что печать видна на модели) */
export async function darkPixels(page: Page) {
  const shot = await page.getByTestId('viewport-3d').locator('canvas').screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    const w = Math.round(c.width * 0.3);
    const h = Math.round(c.height * 0.3);
    const d = x.getImageData(Math.round(c.width * 0.35), Math.round(c.height * 0.4), w, h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 150) n++;
    return n;
  }, shot.toString('base64'));
}

export async function view(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.waitForTimeout(1200);
}
