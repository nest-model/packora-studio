import { expect, test } from '@playwright/test';
import { collectErrors, waitModel } from './helpers';

test('каталог открывается, поиск и создание проекта', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('#/catalog');
  await expect(page.getByTestId('card-cup_350')).toBeVisible();
  await page.getByTestId('catalog-search').fill('стакан');
  await expect(page.getByTestId('card-cup_350')).toBeVisible();
  await page.getByTestId('card-cup_350').click();
  await page.getByTestId('create-from-model').click();
  await waitModel(page);
  expect(errors).toEqual([]);
});

test('прямая ссылка и перезагрузка работают', async ({ page }) => {
  await page.goto('#/projects');
  await page.reload();
  await expect(page.getByTestId('projects-list').or(page.locator('.empty')).first()).toBeVisible();
});
