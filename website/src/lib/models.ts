import type { ModelMeta } from './types';

export const BASE = import.meta.env.BASE_URL;
export const asset = (p: string) => `${BASE}assets/${p}`;

/** Каталожная информация (то, что не относится к геометрии) */
export interface CatalogInfo {
  title: string;
  short: string;
  description: string;
  business: BusinessCategory[];
  sizes: { id: string; label: string; scale: number; note?: string }[];
  materials: ('white' | 'kraft' | 'color')[];
  tags: string[];
}

export type BusinessCategory = 'coffee' | 'restaurants' | 'fastfood' | 'cosmetics' | 'gift' | 'apparel' | 'grocery';

export const BUSINESS: { id: BusinessCategory; label: string; hint: string }[] = [
  { id: 'coffee', label: 'Кофейни', hint: 'Стаканы, держатели, пакеты для зерна' },
  { id: 'restaurants', label: 'Рестораны', hint: 'Доставка и навынос' },
  { id: 'fastfood', label: 'Фастфуд', hint: 'Бургеры, пицца, снеки' },
  { id: 'cosmetics', label: 'Косметика', hint: 'Пакеты и дой-паки' },
  { id: 'gift', label: 'Подарочная упаковка', hint: 'Пакеты и коробки' },
  { id: 'apparel', label: 'Магазины одежды', hint: 'Пакеты с ручками' },
  { id: 'grocery', label: 'Продуктовая упаковка', hint: 'Дой-паки, пакеты' },
];

export const CATALOG: Record<string, CatalogInfo> = {
  cup_350: {
    title: 'Бумажный стакан 350 мл',
    short: 'Стакан с крышкой и держателем',
    description:
      'Однослойный бумажный стакан с завальцованным ободком, углублённым дном и продольным швом. Крышка с питьевым отверстием снимается, гофро-держатель добавляется отдельно. Развёртка — точный сектор усечённого конуса.',
    business: ['coffee', 'restaurants', 'fastfood'],
    sizes: [{ id: 'base', label: '350 мл · Ø90 × 110 мм', scale: 1 }],
    materials: ['white', 'kraft', 'color'],
    tags: ['стакан', 'кофе', 'чай', 'крышка', 'cup'],
  },
  paper_bag: {
    title: 'Бумажный пакет с кручёными ручками',
    short: 'Пакет SOS с боковыми складками',
    description:
      'Пакет с боковыми складками, прямоугольным дном, подворотом верхнего края и кручёными бумажными ручками на внутренних накладках. Печать на передней, задней и боковых сторонах.',
    business: ['restaurants', 'apparel', 'gift', 'coffee', 'cosmetics'],
    sizes: [
      { id: 'base', label: '240 × 140 × 320 мм', scale: 1 },
      { id: 's', label: '≈ 180 × 105 × 240 мм', scale: 0.75, note: 'пропорциональная модель' },
      { id: 'l', label: '≈ 300 × 175 × 400 мм', scale: 1.25, note: 'пропорциональная модель' },
    ],
    materials: ['white', 'kraft', 'color'],
    tags: ['пакет', 'ручки', 'одежда', 'доставка', 'bag'],
  },
  burger_box: {
    title: 'Коробка для бургера',
    short: 'Раскладная коробка-«ракушка»',
    description:
      'Раскладная картонная коробка с наклонными стенками, угловыми клапанами и замком. Крышка открывается по линии сгиба на задней стенке.',
    business: ['fastfood', 'restaurants'],
    sizes: [{ id: 'base', label: '120 × 120 × 85 мм', scale: 1 }],
    materials: ['white', 'kraft', 'color'],
    tags: ['бургер', 'коробка', 'фастфуд', 'box'],
  },
  pizza_box: {
    title: 'Коробка для пиццы 300 мм',
    short: 'Гофрокоробка с фиксирующими клапанами',
    description:
      'Коробка из гофрокартона (профиль E) с двойными боковыми стенками, фиксирующими клапанами и заправочным клапаном крышки. Демонстрационный размер 300 × 300 мм.',
    business: ['fastfood', 'restaurants'],
    sizes: [
      { id: 'base', label: '300 × 300 × 40 мм', scale: 1 },
      { id: 's', label: '≈ 250 × 250 × 33 мм', scale: 0.8333, note: 'пропорциональная модель' },
      { id: 'l', label: '≈ 350 × 350 × 47 мм', scale: 1.1667, note: 'пропорциональная модель' },
    ],
    materials: ['white', 'kraft'],
    tags: ['пицца', 'гофрокартон', 'коробка', 'pizza'],
  },
  doypack: {
    title: 'Дой-пак с zip-замком',
    short: 'Стоячий пакет с донной складкой',
    description:
      'Гибкий стоячий пакет с донной складкой, термосварными краями, zip-замком и надсечкой. Матовая, глянцевая и крафтовая плёнка.',
    business: ['coffee', 'grocery', 'cosmetics'],
    sizes: [{ id: 'base', label: '160 × 230 × 90 мм', scale: 1 }],
    materials: ['white', 'kraft', 'color'],
    tags: ['дой-пак', 'кофе', 'чай', 'снеки', 'pouch', 'zip'],
  },
};

const metaCache = new Map<string, Promise<ModelMeta>>();

export function loadMeta(id: string): Promise<ModelMeta> {
  let p = metaCache.get(id);
  if (!p) {
    p = fetch(asset(`models/${id}.json`)).then((r) => {
      if (!r.ok) throw new Error(`Не удалось загрузить описание модели ${id}`);
      return r.json() as Promise<ModelMeta>;
    });
    metaCache.set(id, p);
  }
  return p;
}

let indexPromise: Promise<string[]> | null = null;
/** Готовые модели (в каталог попадают только они) */
export function loadModelIndex(): Promise<string[]> {
  if (!indexPromise) {
    indexPromise = fetch(asset('models/index.json'))
      .then((r) => r.json())
      .then((j: { models: string[] }) => j.models.filter((m) => CATALOG[m]));
  }
  return indexPromise;
}

export const modelUrl = (id: string) => asset(`models/${id}.glb`);
export const previewUrl = (id: string, variant = 'brand') => asset(`previews/${id}_${variant}.webp`);
