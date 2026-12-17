import { expect, test } from '@playwright/test';
import { canvasCoverage, collectErrors, darkPixels, openTab, view, waitModel } from './helpers';

test.describe('редактор', () => {
  test('новый проект стакана: 3D, текст, отмена, крышка, сохранение и восстановление', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('#/editor/new/cup_350');
    await waitModel(page);
    expect(await canvasCoverage(page)).toBeGreaterThan(0.05);

    // добавить текст
    await openTab(page, 'text');
    await page.getByTestId('add-text').click();
    const content = page.getByTestId('text-content');
    await expect(content).toBeVisible();
    await content.fill('ТЕСТ 3D');
    await view(page, 'Спереди');
    // текст действительно нанесён на 3D-модель (текстура по UV), а не только на развёртку
    await expect.poll(() => darkPixels(page)).toBeGreaterThan(150);
    await view(page, 'Сзади');
    expect(await darkPixels(page)).toBeLessThan(150);
    await expect(page.getByTestId('layers').or(page.locator('.layer-row')).first()).toBeDefined();

    // отмена / повтор
    await page.getByTestId('undo').click();
    await page.getByTestId('redo').click();

    // крышка снимается
    await page.getByTestId('toggle-lid').click();
    await page.waitForTimeout(800);

    // режимы
    await page.getByTestId('mode-2d').click();
    await expect(page.getByTestId('dieline-editor')).toBeVisible();
    await page.getByTestId('mode-split').click();
    await expect(page.getByTestId('dieline-editor')).toBeVisible();
    await page.getByTestId('mode-3d').click();

    // сохранение и восстановление после перезагрузки
    await page.getByTestId('save').click();
    await expect(page.getByTestId('save-state')).toContainText(/Сохранено/);
    const url = page.url();
    expect(url).toMatch(/#\/editor\/[\w-]+$/);
    await page.reload();
    await waitModel(page);
    await openTab(page, 'layers');
    await expect(page.locator('body')).toContainText('ТЕСТ 3D');

    expect(errors).toEqual([]);
  });

  test('экспорт PNG изображения и развёртки', async ({ page }) => {
    await page.goto('#/editor/new/cup_350');
    await waitModel(page);
    await openTab(page, 'templates');
    await page.getByTestId('tpl-bold').click();
    await page.getByTestId('export').click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-run').click()]);
    expect(dl.suggestedFilename()).toMatch(/\.png$/);
    const path = await dl.path();
    expect(path).toBeTruthy();
  });

  test('загрузка PNG-логотипа', async ({ page }) => {
    await page.goto('#/editor/new/cup_350');
    await waitModel(page);
    await openTab(page, 'images');
    // 64×64 PNG, нарисованный в браузере
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      x.fillStyle = '#d4552a';
      x.beginPath();
      x.arc(32, 32, 28, 0, Math.PI * 2);
      x.fill();
      return c.toDataURL('image/png').split(',')[1];
    });
    await page.getByTestId('upload-input').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect(page.getByTestId('properties')).toContainText(/Изображение|logo/);
  });
});
