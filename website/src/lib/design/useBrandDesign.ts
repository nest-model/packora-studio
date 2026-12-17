// Программная генерация фирменного дизайна для всех поверхностей модели (без «ИИ»):
// шаблон раскладывает элементы бренда по зонам развёртки конкретной модели.
import { useEffect, useState } from 'react';
import type { ModelMeta, Project } from '../types';
import { loadMeta } from '../models';
import { DEMO_BRAND, generateSurface, type BrandSpec, type TemplateStyle } from './templates';
import { importSvgText } from './upload';
import { wordmarkSvg } from './library';
import { ensureAssets } from './assets';

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

const logoCache = new Map<string, Promise<BrandSpec['logo']>>();

/** Логотип-словесный знак бренда как SVG-ассет (кэшируется) */
export function brandLogo(brand: BrandSpec) {
  const key = `${brand.name}|${brand.accent}`;
  if (!logoCache.has(key)) {
    logoCache.set(
      key,
      importSvgText(wordmarkSvg(brand.name, brand.accent), 'logo', `asset_logo_${hash(key)}`).then(async (a) => {
        await ensureAssets([a.id]);
        return { assetId: a.id, width: a.width, height: a.height };
      }),
    );
  }
  return logoCache.get(key)!;
}

export function designFor(meta: ModelMeta, brand: BrandSpec, style: TemplateStyle): Project['surfaces'] {
  const out: Project['surfaces'] = {};
  for (const s of meta.surfaces) out[s.id] = generateSurface(s, brand, style);
  return out;
}

export function useBrandDesign(modelId: string, style: TemplateStyle = 'bold', brand: BrandSpec = DEMO_BRAND) {
  const [surfaces, setSurfaces] = useState<Project['surfaces'] | undefined>();
  useEffect(() => {
    let ok = true;
    void (async () => {
      const meta = await loadMeta(modelId);
      const logo = brand.logo === undefined ? await brandLogo(brand) : brand.logo;
      if (ok) setSurfaces(designFor(meta, { ...brand, logo }, style));
    })();
    return () => {
      ok = false;
    };
  }, [modelId, style, brand]);
  return surfaces;
}
