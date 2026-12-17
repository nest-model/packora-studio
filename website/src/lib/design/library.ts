// Встроенная библиотека элементов (собственные векторные рисунки PACKORA).
// Элементы добавляются как SVG-изображения — проходят тот же путь, что и загрузки пользователя.

export interface LibraryItem {
  id: string;
  name: string;
  group: 'icons' | 'stickers' | 'logos';
  svg: (color: string) => string;
}

const wrap = (body: string, vb = '0 0 100 100') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="512" height="512">${body}</svg>`;

export const LIBRARY: LibraryItem[] = [
  {
    id: 'bean',
    name: 'Кофейное зерно',
    group: 'icons',
    svg: (c) => wrap(`<g transform="rotate(-30 50 50)"><ellipse cx="50" cy="50" rx="26" ry="36" fill="${c}"/><path d="M50 15 C38 35 62 62 50 85" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/></g>`),
  },
  {
    id: 'cup',
    name: 'Чашка',
    group: 'icons',
    svg: (c) => wrap(`<path d="M18 38h52v14a26 26 0 0 1-52 0z" fill="${c}"/><path d="M70 44h6a10 10 0 0 1 0 20h-8" stroke="${c}" stroke-width="6" fill="none"/><path d="M34 14c-4 6 4 10 0 16M46 12c-4 6 4 10 0 16M58 14c-4 6 4 10 0 16" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="12" y="84" width="64" height="5" rx="2.5" fill="${c}"/>`),
  },
  {
    id: 'leaf',
    name: 'Лист',
    group: 'icons',
    svg: (c) => wrap(`<path d="M20 80C20 40 45 18 84 16c0 40-24 66-62 66z" fill="${c}"/><path d="M24 78C40 60 54 46 72 30" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`),
  },
  {
    id: 'wheat',
    name: 'Колос',
    group: 'icons',
    svg: (c) => wrap(`<path d="M50 92V30" stroke="${c}" stroke-width="5" stroke-linecap="round"/>${[0, 1, 2, 3].map((i) => `<ellipse cx="40" cy="${36 + i * 13}" rx="7" ry="12" transform="rotate(-35 40 ${36 + i * 13})" fill="${c}"/><ellipse cx="60" cy="${36 + i * 13}" rx="7" ry="12" transform="rotate(35 60 ${36 + i * 13})" fill="${c}"/>`).join('')}<ellipse cx="50" cy="20" rx="7" ry="13" fill="${c}"/>`),
  },
  {
    id: 'heart',
    name: 'Сердце',
    group: 'icons',
    svg: (c) => wrap(`<path d="M50 86 14 50a20 20 0 0 1 36-26 20 20 0 0 1 36 26z" fill="${c}"/>`),
  },
  {
    id: 'flame',
    name: 'Пламя',
    group: 'icons',
    svg: (c) => wrap(`<path d="M50 8c4 18 26 28 26 52a26 26 0 0 1-52 0c0-12 8-20 12-26 2 10 8 14 12 14-6-14 0-30 2-40z" fill="${c}"/>`),
  },
  {
    id: 'recycle',
    name: 'Переработка',
    group: 'icons',
    svg: (c) => wrap(`<g fill="none" stroke="${c}" stroke-width="7" stroke-linejoin="round"><path d="M38 22 50 8l12 14M50 9v0M30 60 18 80h22M70 60l12 20H60"/><path d="M44 18 30 42M58 18l14 24M30 80h40"/></g>`),
  },
  {
    id: 'pin',
    name: 'Геометка',
    group: 'icons',
    svg: (c) => wrap(`<path d="M50 92S20 58 20 38a30 30 0 0 1 60 0c0 20-30 54-30 54z" fill="${c}"/><circle cx="50" cy="38" r="11" fill="#fff"/>`),
  },
  {
    id: 'eco',
    name: 'Эко-значок',
    group: 'stickers',
    svg: (c) => wrap(`<circle cx="50" cy="50" r="46" fill="none" stroke="${c}" stroke-width="4"/><circle cx="50" cy="50" r="38" fill="none" stroke="${c}" stroke-width="1.5"/><text x="50" y="46" text-anchor="middle" font-family="Manrope,Arial" font-weight="800" font-size="17" fill="${c}">100%</text><text x="50" y="64" text-anchor="middle" font-family="Manrope,Arial" font-weight="700" font-size="11" letter-spacing="1.5" fill="${c}">ЭКО</text>`),
  },
  {
    id: 'hot',
    name: 'Осторожно, горячо',
    group: 'stickers',
    svg: (c) => wrap(`<rect x="4" y="30" width="92" height="40" rx="20" fill="${c}"/><text x="50" y="56" text-anchor="middle" font-family="Manrope,Arial" font-weight="800" font-size="14" letter-spacing="1" fill="#fff">ГОРЯЧО</text>`),
  },
  {
    id: 'handmade',
    name: 'Ручная работа',
    group: 'stickers',
    svg: (c) => wrap(`<path d="M50 4l10 10 14-2 4 14 12 8-6 12 6 12-12 8-4 14-14-2-10 10-10-10-14 2-4-14-12-8 6-12-6-12 12-8 4-14 14 2z" fill="${c}"/><text x="50" y="47" text-anchor="middle" font-family="Caveat,cursive" font-weight="700" font-size="16" fill="#fff">ручная</text><text x="50" y="63" text-anchor="middle" font-family="Caveat,cursive" font-weight="700" font-size="16" fill="#fff">работа</text>`),
  },
  {
    id: 'fresh',
    name: 'Свежая обжарка',
    group: 'stickers',
    svg: (c) => wrap(`<rect x="6" y="20" width="88" height="60" rx="6" fill="none" stroke="${c}" stroke-width="3"/><text x="50" y="45" text-anchor="middle" font-family="Oswald,Arial" font-weight="600" font-size="14" letter-spacing="2" fill="${c}">СВЕЖАЯ</text><text x="50" y="64" text-anchor="middle" font-family="Oswald,Arial" font-weight="600" font-size="14" letter-spacing="2" fill="${c}">ОБЖАРКА</text>`),
  },
  {
    id: 'logo-mono',
    name: 'Монограмма',
    group: 'logos',
    svg: (c) => wrap(`<circle cx="50" cy="50" r="46" fill="${c}"/><text x="50" y="66" text-anchor="middle" font-family="Playfair Display,serif" font-weight="700" font-size="46" fill="#fff">S</text>`),
  },
  {
    id: 'logo-arch',
    name: 'Арка',
    group: 'logos',
    svg: (c) => wrap(`<path d="M20 90V45a30 30 0 0 1 60 0v45" fill="none" stroke="${c}" stroke-width="9"/><circle cx="50" cy="58" r="10" fill="${c}"/>`),
  },
  {
    id: 'logo-wave',
    name: 'Волна',
    group: 'logos',
    svg: (c) => wrap(`<rect x="8" y="8" width="84" height="84" rx="20" fill="${c}"/><path d="M20 58c10-14 20-14 30 0s20 14 30 0M20 40c10-14 20-14 30 0s20 14 30 0" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`),
  },
  {
    id: 'logo-leafmark',
    name: 'Лист-знак',
    group: 'logos',
    svg: (c) => wrap(`<circle cx="50" cy="50" r="44" fill="none" stroke="${c}" stroke-width="5"/><path d="M30 70C30 46 46 30 72 28c0 26-16 42-42 42z" fill="${c}"/>`),
  },
];

/** Логотип-заглушка с названием бренда для Brand Studio (если логотип не загружен) */
export function wordmarkSvg(name: string, color: string, font = 'Manrope') {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  const safe = initials.replace(/[<>&"]/g, '');
  return wrap(
    `<circle cx="50" cy="50" r="46" fill="${color}"/><circle cx="50" cy="50" r="40" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.7"/><text x="50" y="${safe.length > 1 ? 61 : 64}" text-anchor="middle" font-family="${font},Arial" font-weight="800" font-size="${safe.length > 1 ? 32 : 42}" fill="#fff">${safe}</text>`,
  );
}
