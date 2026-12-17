// Живые текстуры печатных поверхностей: дизайн (2D) → CanvasTexture (3D).
// Перерисовка происходит при изменении дизайна, бумаги, загрузке шрифтов и изображений.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ModelMeta, Project } from '../lib/types';
import { renderSurface } from '../lib/design/render';
import { onAssetsChanged } from '../lib/design/assets';
import { onPaperLoaded } from '../lib/design/paper';
import { paperOf } from './materials';

export function surfaceScale(meta: ModelMeta, surfaceId: string, maxTex: number) {
  const s = meta.surfaces.find((x) => x.id === surfaceId)!;
  return Math.min(maxTex / Math.max(s.canvas.width, s.canvas.height), 14);
}

/** Глобальный счётчик внешних событий (шрифты, ассеты, бумага) */
function useExternalVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const bump = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setV((x) => x + 1));
    };
    const offA = onAssetsChanged(bump);
    const offP = onPaperLoaded(bump);
    document.fonts?.addEventListener?.('loadingdone', bump);
    return () => {
      offA();
      offP();
      document.fonts?.removeEventListener?.('loadingdone', bump);
      cancelAnimationFrame(raf);
    };
  }, []);
  return v;
}

export function useSurfaceTextures(meta: ModelMeta | null, project: Pick<Project, 'surfaces' | 'config'> | null, maxTex: number, onUpdate?: () => void) {
  const ext = useExternalVersion();
  const canvases = useRef(new Map<string, HTMLCanvasElement>());

  const textures = useMemo(() => {
    const out: Record<string, THREE.CanvasTexture> = {};
    if (!meta) return out;
    for (const s of meta.surfaces) {
      let c = canvases.current.get(s.id);
      if (!c) {
        c = document.createElement('canvas');
        canvases.current.set(s.id, c);
      }
      const scale = surfaceScale(meta, s.id, maxTex);
      c.width = Math.round(s.canvas.width * scale);
      c.height = Math.round(s.canvas.height * scale);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false; // UV glTF: v=0 — верх холста
      t.anisotropy = 8;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      out[s.id] = t;
    }
    return out;
  }, [meta, maxTex]);

  useEffect(() => () => Object.values(textures).forEach((t) => t.dispose()), [textures]);

  // Перерисовка конкретной поверхности, только если изменились её данные
  const last = useRef(new Map<string, unknown[]>());
  useEffect(() => {
    if (!meta || !project) return;
    let changed = false;
    for (const s of meta.surfaces) {
      const design = project.surfaces[s.id];
      const tex = textures[s.id];
      if (!design || !tex) continue;
      const paper = paperOf(project.config, s.id);
      const deps = [design, paper, project.config.paperColor, project.config.inkMode, ext, tex];
      const prev = last.current.get(s.id);
      if (prev && prev.length === deps.length && prev.every((d, i) => d === deps[i])) continue;
      last.current.set(s.id, deps);
      const c = tex.image as HTMLCanvasElement;
      const ctx = c.getContext('2d')!;
      renderSurface(ctx, design, s.canvas.width, s.canvas.height, {
        scale: c.width / s.canvas.width,
        paper: { type: paper, color: project.config.paperColor, tileMM: s.tileMM || 70 },
        inkMode: project.config.inkMode,
      });
      tex.needsUpdate = true;
      changed = true;
    }
    if (changed) onUpdate?.();
  });

  if (import.meta.env.DEV) (window as unknown as { __pkTex: unknown }).__pkTex = textures;
  return textures;
}
