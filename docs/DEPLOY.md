# Публикация

Сайт собирается и публикуется GitHub Actions (`.github/workflows/deploy.yml`) при каждом пуше в `main`:
1. `npm ci` в `website/`;
2. `npm run build` с `PACKORA_BASE=/packora-studio/` (оптимизация GLB, копирование текстур, превью и рендеров, проверка типов, сборка Vite);
3. загрузка `website/dist` в GitHub Pages.

## Как обновить сайт
```bash
git add -A
git commit -m "Описание изменений"
git push
```
Через 1–2 минуты изменения появятся на https://nest-model.github.io/packora-studio/. Статус сборки виден во вкладке **Actions** репозитория.

## Что попадает в репозиторий
- Исходники сайта, скрипты Blender, `.blend`, GLB, JSON-метаданные, текстуры, шаблоны, WebP-рендеры.
- Не попадают: `node_modules`, сборки, полноразмерные PNG-рендеры, временные файлы, секреты (`.env`, ключи), изображения-референсы пользователя.

## Проверка опубликованного сайта
```bash
cd website
PACKORA_E2E_URL=https://nest-model.github.io/packora-studio/ npx playwright test --project=desktop
```
