// Служебная страница (не в навигации): рендер текстур для Blender и проверки UV.
// #/dev/texture?model=cup_350&surface=cup&kind=uvtest|brand|mask&style=bold&ppm=8
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { loadMeta } from '../lib/models';
import { drawMask, drawUvTest } from '../lib/design/uvtest';
import { renderSurface } from '../lib/design/render';
import { DEMO_BRAND, generateSurface, type TemplateStyle } from '../lib/design/templates';
import { importSvgText } from '../lib/design/upload';
import { wordmarkSvg } from '../lib/design/library';
import { ensureAssets } from '../lib/design/assets';
import { preloadDesignFonts } from '../lib/fonts';

declare global {
  interface Window {
    __texture?: string;
    __textureError?: string;
  }
}

export default function DevTexture() {
  const [params] = useSearchParams();
  const ref = useRef<HTMLCanvasElement>(null);
  const [info, setInfo] = useState('…');
  useEffect(() => {
    (async () => {
      try {
        const meta = await loadMeta(params.get('model') ?? 'cup_350');
        const s = meta.surfaces.find((x) => x.id === (params.get('surface') ?? meta.surfaces[0].id))!;
        const kind = params.get('kind') ?? 'uvtest';
        let ppm = Number(params.get('ppm') ?? 8);
        ppm = Math.min(ppm, 6000 / Math.max(s.canvas.width, s.canvas.height));
        const c = ref.current!;
        c.width = Math.round(s.canvas.width * ppm);
        c.height = Math.round(s.canvas.height * ppm);
        const ctx = c.getContext('2d')!;
        await preloadDesignFonts();
        if (kind === 'uvtest') drawUvTest(ctx, s, ppm);
        else if (kind === 'mask') drawMask(ctx, s, ppm);
        else {
          const logo = await importSvgText(wordmarkSvg(DEMO_BRAND.name, DEMO_BRAND.accent), 'demo-logo');
          const design = generateSurface(s, { ...DEMO_BRAND, logo: { assetId: logo.id, width: logo.width, height: logo.height } }, (params.get('style') ?? 'bold') as TemplateStyle);
          await ensureAssets([logo.id]);
          renderSurface(ctx, design, s.canvas.width, s.canvas.height, { scale: ppm, paper: null });
        }
        window.__texture = c.toDataURL('image/png');
        setInfo(`${meta.id}/${s.id} ${kind} ${c.width}×${c.height}`);
      } catch (e) {
        window.__textureError = (e as Error).message;
        setInfo((e as Error).message);
      }
    })();
  }, [params]);
  return (
    <div style={{ padding: 16 }}>
      <p className="mono">{info}</p>
      <canvas ref={ref} style={{ maxWidth: '100%', border: '1px solid #ccc', background: 'repeating-conic-gradient(#eee 0% 25%, #fff 0% 50%) 50% / 16px 16px' }} />
    </div>
  );
}
