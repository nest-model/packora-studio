# PACKORA Studio

Платформа дизайна брендированной упаковки: настоящие 3D-модели из Blender, редактор дизайна с печатью по UV-развёртке, 2D-развёртки в миллиметрах, сохранение проектов в браузере и экспорт изображений.

**Сайт:** https://nest-model.github.io/packora-studio/

> Демонстрационная версия. Развёртки помечены как демонстрационные и не являются производственными файлами. Цены (когда раздел будет включён) тестовые, реальные платежи и заказы не подключены.

## Что уже работает
- Каталог готовых моделей с поиском, фильтром по бизнесу и материалу.
- Бумажный стакан 350 мл (Blender): конус с толщиной стенки, завальцованный бортик, утопленное дно, шов, съёмная крышка с питьевым отверстием, съёмный холдер.
- Редактор: 3D, развёртка и режим «2D + 3D»; текст, изображения (PNG/JPEG/WebP/безопасный SVG), логотипы, фигуры, узоры, QR-коды, шаблоны, слои, группы, выравнивание, привязки, отмена/повтор, автосохранение.
- Дизайн рисуется прямо в текстуру по UV: на стакане элемент огибает конус, а не висит наклейкой.
- Материалы (белая бумага, крафт, цветная основа; матовое, soft-touch, глянец), цвет крышки, освещение, тени, качество графики.
- Экспорт: PNG/JPEG до 4K (с прозрачным фоном), демо-развёртка PNG/SVG, файл проекта `.packora.json` со всеми изображениями.
- Проекты в IndexedDB: создание, переименование, дублирование, удаление, экспорт и импорт.

## Запуск локально
Нужен Node.js 20+.
```bash
cd website
npm ci
npm run dev          # http://localhost:5173
```
Сборка как на GitHub Pages:
```bash
cd website
PACKORA_BASE=/packora-studio/ npm run build
npx vite preview --port 4321      # http://localhost:4321/packora-studio/
```
В Git Bash на Windows перед командами с `PACKORA_BASE` выполните `export MSYS_NO_PATHCONV=1`, иначе путь будет преобразован в путь Windows.

## Тесты
```bash
cd website
npm test                               # модульные (vitest)
PACKORA_BASE=/packora-studio/ npm run build && npm run e2e         # e2e (Playwright) по сборке
PACKORA_E2E_URL=https://nest-model.github.io/packora-studio/ npm run e2e   # e2e по опубликованному сайту
```

## 3D-модели (Blender)
Blender нужен только для разработки, сайт работает без него. Подробности в [docs/BLENDER.md](docs/BLENDER.md).
```bash
blender -b --python scripts/blender/model_cup.py          # модель → blender/*.blend, models/*.glb, models/*.json
blender -b blender/cup_350.blend --python scripts/blender/render_model.py -- cup_350 brand front,threequarter 160 1400
node website/scripts/gen-templates.mjs cup_350            # UV-тест, фирменный дизайн и маска (нужен dev-сервер)
bash scripts/make_previews.sh                             # превью каталога и WebP-рендеры (нужен FFmpeg)
```

## Структура
| Папка | Содержимое |
|---|---|
| `scripts/blender/` | Воспроизводимые скрипты моделей, текстур и рендеров |
| `blender/` | Исходники `.blend` |
| `models/` | GLB (с текстурами и облегчённые `.web.glb`), метаданные `*.json`, превью каталога |
| `textures/` | Процедурные текстуры бумаги, крафта, гофры, плёнки (PNG для Blender, JPEG для веба) |
| `templates/` | UV-тест, маска печати и фирменный дизайн для каждой поверхности |
| `renders/` | Рендеры Cycles (PNG локально, WebP в `renders/web`) |
| `website/` | Веб-приложение (React, TypeScript, Vite, Three.js, R3F) |
| `docs/` | Архитектура, устройство моделей, публикация |
| `references/` | Источники и референсы |
| `tests/` | Описание тестов и проверки моделей |

## Документы
- [ROADMAP.md](ROADMAP.md): план этапов
- [PROGRESS.md](PROGRESS.md): что сделано и проверено
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): архитектура
- [docs/DEPLOY.md](docs/DEPLOY.md): публикация и обновление сайта
