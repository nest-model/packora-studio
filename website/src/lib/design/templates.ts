// Программные шаблоны оформления: правила компоновки по зонам развёртки.
// Используются в редакторе (вкладка «Шаблоны») и в Brand Studio.
import type { DesignElement, SurfaceDesign, SurfaceMeta, Zone } from '../types';
import { newImage, newPattern, newQr, newShape, newText } from './elements';

export interface BrandSpec {
  name: string;
  tagline: string;
  primary: string;
  secondary: string;
  accent: string;
  headingFont: string;
  bodyFont: string;
  logo?: { assetId: string; width: number; height: number } | null;
  website?: string;
  pattern?: string;
}

export type TemplateStyle = 'minimal' | 'bold' | 'pattern' | 'classic';

export const TEMPLATE_STYLES: { id: TemplateStyle; name: string; hint: string }[] = [
  { id: 'minimal', name: 'Минимализм', hint: 'Светлая основа, компактный знак' },
  { id: 'bold', name: 'Акцентный цвет', hint: 'Сплошной фирменный цвет' },
  { id: 'pattern', name: 'Паттерн', hint: 'Фирменный узор и плашка' },
  { id: 'classic', name: 'Классика', hint: 'Полосы и сбалансированный текст' },
];

export const DEMO_BRAND: BrandSpec = {
  name: 'Северная обжарка',
  tagline: 'specialty coffee · с 2019 года',
  primary: '#2f4f46',
  secondary: '#f3efe6',
  accent: '#d4552a',
  headingFont: 'Manrope',
  bodyFont: 'Inter',
  website: 'nordroast.example',
  pattern: 'beans',
};

/** Доступная ширина зоны, мм */
function zoneWidth(s: SurfaceMeta, z: Zone): number {
  if (z.rect) return z.rect[2];
  if (s.wrap?.type === 'cone') {
    const w = s.wrap;
    const rhoMid = Math.hypot(z.center[0] - w.cx, z.center[1] - w.cy);
    return ((w.phi1 - w.phi0) / 4) * rhoMid;
  }
  return s.canvas.width / 3;
}
function zoneHeight(s: SurfaceMeta, z: Zone): number {
  if (z.rect) return z.rect[3];
  if (s.wrap?.type === 'cone') return (s.wrap.rho1 - s.wrap.rho0) * 0.62;
  return s.canvas.height / 2;
}

/** Смещение вдоль «вертикали» зоны (для конуса — по радиусу) */
function along(_s: SurfaceMeta, z: Zone, dy: number) {
  const a = (z.rotation * Math.PI) / 180;
  return { x: z.center[0] - Math.sin(a) * dy, y: z.center[1] + Math.cos(a) * dy, rotation: z.rotation };
}

function fitText(el: ReturnType<typeof newText>, maxW: number) {
  if (el.w > maxW) {
    const k = maxW / el.w;
    el.fontSize *= k;
    el.w *= k;
    el.h *= k;
  }
  return el;
}

function isMain(z: Zone) {
  return ['front', 'lid', 'top'].includes(z.id);
}
function isBack(z: Zone) {
  return z.id === 'back';
}

export function generateSurface(s: SurfaceMeta, brand: BrandSpec, style: TemplateStyle): SurfaceDesign {
  const els: DesignElement[] = [];
  const dark = style === 'bold';
  const ink = dark ? brand.secondary : brand.primary;
  let background: string | null = null;
  if (style === 'bold') background = brand.primary;
  if (style === 'minimal') background = null;
  if (style === 'classic') background = brand.secondary;

  if (style === 'pattern') {
    const p = newPattern(brand.pattern ?? 'dots', { x: s.canvas.width / 2, y: s.canvas.height / 2 }, s.canvas.width, s.canvas.height, {
      color1: brand.primary,
      color2: brand.secondary,
      scale: 9,
    });
    p.name = 'Фирменный паттерн';
    p.locked = true;
    els.push(p);
  }

  const zones = s.zones.length ? s.zones : [{ id: 'front', name: 'Перед', center: [s.canvas.width / 2, s.canvas.height / 2] as [number, number], rotation: 0 }];
  for (const z of zones) {
    const zw = zoneWidth(s, z);
    const zh = zoneHeight(s, z);
    const scale = Math.min(zw, zh * 1.3);
    if (style === 'classic' && z.rect && !['bottom', 'glue'].includes(z.id)) {
      // полосы сверху и снизу панели
      const band = newShape('rect', { x: z.rect[0] + z.rect[2] / 2, y: z.rect[1] + z.rect[3] * 0.08 }, { fill: brand.primary, radius: 0, w: z.rect[2], h: z.rect[3] * 0.06 });
      band.name = 'Полоса';
      els.push(band);
      const band2 = { ...band, id: band.id + 'b', y: z.rect[1] + z.rect[3] * 0.92 };
      els.push(band2);
    }
    if (isMain(z)) {
      const hasLogo = !!brand.logo;
      if (style === 'pattern') {
        const badge = newShape('ellipse', along(s, z, 0), { fill: brand.secondary, stroke: brand.primary, strokeWidth: 0.6, w: scale * 0.62, h: scale * 0.62 });
        badge.shape = 'arc-badge';
        badge.name = 'Плашка';
        els.push(badge);
      }
      let y = hasLogo ? -scale * 0.14 : -scale * 0.02;
      if (hasLogo && brand.logo) {
        const lw = scale * (style === 'minimal' ? 0.26 : 0.32);
        const logo = newImage(brand.logo.assetId, brand.logo.width, brand.logo.height, along(s, z, y - scale * 0.04), lw, 'Логотип');
        els.push(logo);
        y += lw * 0.62;
      }
      const words = brand.name.trim().split(/\s+/);
      const twoLines = words.length > 1 && brand.name.length > 12;
      const titleText = twoLines ? words.slice(0, Math.ceil(words.length / 2)).join(" ") + "\n" + words.slice(Math.ceil(words.length / 2)).join(" ") : brand.name;
      const title = fitText(
        newText(along(s, z, y + scale * (twoLines ? 0.1 : 0.04)), {
          text: titleText,
          lineHeight: 1.02,
          fontFamily: brand.headingFont,
          fontWeight: 800,
          fontSize: scale * (style === 'minimal' ? 0.1 : 0.15),
          color: style === 'pattern' ? brand.primary : ink,
          letterSpacing: style === 'minimal' ? 0.06 : 0.01,
          uppercase: style !== 'classic',
        }),
        (style === 'pattern' ? scale * 0.5 : zw) * 0.82,
      );
      title.name = 'Название бренда';
      els.push(title);
      if (brand.tagline) {
        const tag = fitText(
          newText(along(s, z, y + scale * (twoLines ? 0.1 : 0.04) + title.h * 0.68), {
            text: brand.tagline,
            fontFamily: brand.bodyFont,
            fontWeight: 500,
            fontSize: scale * 0.04,
            color: style === 'pattern' ? brand.primary : ink,
            letterSpacing: 0.08,
          }),
          (style === 'pattern' ? scale * 0.48 : zw) * 0.8,
        );
        tag.name = 'Слоган';
        tag.opacity = 0.85;
        els.push(tag);
      }
      if (style !== 'pattern') {
        const dot = newShape('ellipse', along(s, z, y + scale * (twoLines ? 0.1 : 0.04) - title.h * 0.72), { fill: brand.accent, w: scale * 0.025, h: scale * 0.025 });
        dot.name = 'Акцент';
        els.push(dot);
      }
    } else if (isBack(z)) {
      if (brand.website) {
        const qr = newQr(along(s, z, -scale * 0.05), `https://${brand.website}`);
        qr.w = qr.h = Math.min(scale * 0.24, 26);
        qr.fg = dark ? brand.secondary : brand.primary;
        qr.bg = null;
        els.push(qr);
        const site = fitText(
          newText(along(s, z, -scale * 0.05 + qr.h * 0.72), { text: brand.website, fontFamily: brand.bodyFont, fontWeight: 500, fontSize: scale * 0.03, color: ink }),
          zw * 0.8,
        );
        site.name = 'Сайт';
        els.push(site);
      }
    } else if (z.id !== 'bottom' && z.id !== 'glue') {
      // боковые стороны: вертикальная надпись или короткое имя
      const side = fitText(
        newText(along(s, z, 0), {
          text: brand.name,
          fontFamily: brand.headingFont,
          fontWeight: 700,
          fontSize: scale * 0.085,
          color: style === 'pattern' ? brand.primary : ink,
          letterSpacing: 0.12,
          uppercase: true,
        }),
        zh * 0.7,
      );
      if (z.rect && z.rect[3] > z.rect[2] * 1.3) side.rotation = z.rotation - 90;
      side.name = `Надпись (${z.name})`;
      if (style === 'pattern') {
        const plate = newShape('rect', { x: side.x, y: side.y, rotation: side.rotation }, { fill: brand.secondary, w: side.w + 6, h: side.h + 3, radius: 1.5 });
        plate.name = 'Плашка';
        els.push(plate);
      }
      els.push(side);
    }
  }
  return { background, elements: els };
}
