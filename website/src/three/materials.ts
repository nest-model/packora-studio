// Библиотека материалов для Three.js.
// Материалы GLB заменяются по роли (meta.materials), текстуры общие и кэшируются.
import * as THREE from 'three';
import { asset } from '../lib/models';
import type { MaterialRole, ProjectConfig, SurfaceMeta } from '../lib/types';

const loader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();

export function libTexture(name: string, srgb = false): THREE.Texture {
  const key = `${name}|${srgb}`;
  let t = texCache.get(key);
  if (!t) {
    t = loader.load(asset(`textures/${name}.jpg`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    texCache.set(key, t);
  }
  return t;
}

function tiled(name: string, rx: number, ry: number, srgb = false) {
  // отдельный экземпляр на каждый repeat; картинка берётся из HTTP-кэша браузера
  const key = `${name}|${srgb}|${rx}x${ry}`;
  let t = texCache.get(key);
  if (!t) {
    t = loader.load(asset(`textures/${name}.jpg`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.repeat.set(rx, ry);
    texCache.set(key, t);
  }
  return t;
}

/** Каталог материалов (для панели материалов и Photo Studio) */
export const MATERIAL_LIBRARY = [
  { id: 'paper_white', name: 'Белая бумага', paper: 'white', finish: 'matte' },
  { id: 'kraft', name: 'Крафтовая бумага', paper: 'kraft', finish: 'matte' },
  { id: 'board_matte', name: 'Матовый картон', paper: 'white', finish: 'soft' },
  { id: 'board_gloss', name: 'Глянцевый картон', paper: 'white', finish: 'gloss' },
  { id: 'corrugated', name: 'Гофрокартон', paper: 'kraft', finish: 'matte' },
] as const;

export const PLASTICS = [
  { id: 'clear', name: 'Прозрачный пластик' },
  { id: 'matte', name: 'Матовый пластик' },
  { id: 'gloss', name: 'Глянцевый пластик' },
] as const;

export const FINISHES: { id: ProjectConfig['finish']; name: string }[] = [
  { id: 'matte', name: 'Матовое' },
  { id: 'soft', name: 'Soft-touch' },
  { id: 'gloss', name: 'Глянцевое' },
];

export interface MaterialContext {
  config: ProjectConfig;
  surface?: SurfaceMeta;
  map?: THREE.Texture | null;
  /** коэффициент материала для дой-пака: плёнка вместо бумаги */
  film?: boolean;
}

export function paperOf(config: ProjectConfig, surfaceId?: string) {
  return (surfaceId && config.surfacePaper?.[surfaceId]) || config.paper;
}

export function makeMaterial(role: MaterialRole, ctx: MaterialContext, original?: THREE.Material): THREE.Material {
  const { config } = ctx;
  const m = new THREE.MeshPhysicalMaterial();
  m.name = original?.name ?? role;
  switch (role) {
    case 'print': {
      const s = ctx.surface!;
      const rx = s.canvas.width / (s.tileMM || 70);
      const ry = s.canvas.height / (s.tileMM || 70);
      const paper = paperOf(config, s.id);
      m.map = ctx.map ?? null;
      m.color.set('#ffffff');
      if (ctx.film) {
        m.normalMap = tiled('film_normal', rx * 0.6, ry * 0.6);
        m.normalScale.set(0.18, 0.18);
        m.roughness = config.finish === 'gloss' ? 0.18 : config.finish === 'soft' ? 0.62 : 0.45;
        m.clearcoat = config.finish === 'gloss' ? 0.8 : 0.15;
        m.clearcoatRoughness = 0.1;
        if (paper === 'kraft') m.roughness = 0.8;
      } else {
        m.normalMap = tiled(paper === 'kraft' ? 'kraft_normal' : 'paper_normal', rx, ry);
        const ns = paper === 'kraft' ? 0.32 : 0.12;
        m.normalScale.set(ns, ns);
        m.roughness = config.finish === 'gloss' ? 0.3 : config.finish === 'soft' ? 0.62 : paper === 'kraft' ? 0.88 : 0.74;
        if (config.finish === 'gloss') {
          m.clearcoat = 0.75;
          m.clearcoatRoughness = 0.12;
        }
        if (config.finish === 'soft') {
          m.sheen = 0.35;
          m.sheenRoughness = 0.8;
          m.sheenColor.set('#ffffff');
        }
      }
      break;
    }
    case 'inside':
    case 'board': {
      const kraftInside = role === 'board' ? paperOf(config) === 'kraft' : false;
      if (kraftInside) {
        m.map = tiled('kraft_color', 3, 3, true);
        m.roughness = 0.9;
        m.normalMap = tiled('kraft_normal', 3, 3);
        m.normalScale.set(0.5, 0.5);
      } else {
        m.color.set(role === 'board' ? '#ecebe6' : config.insideColor);
        m.roughness = role === 'inside' ? 0.45 : 0.8;
        m.normalMap = tiled('paper_normal', 4, 4);
        m.normalScale.set(0.25, 0.25);
      }
      break;
    }
    case 'boardEdge':
    case 'corrugatedEdge':
      m.map = tiled('corrugated_edge_color', 1, 1, true);
      m.roughness = 0.95;
      break;
    case 'corrugated':
      m.map = tiled('kraft_color', 4, 2, true);
      m.roughness = 0.92;
      m.normalMap = tiled('kraft_normal', 4, 2);
      m.normalScale.set(0.4, 0.4);
      break;
    case 'lid': {
      m.color.set(config.lidColor);
      const clear = config.lidColor === 'clear';
      if (clear) {
        m.color.set('#ffffff');
        m.transmission = 1;
        m.thickness = 0.0005;
        m.roughness = 0.08;
        m.ior = 1.5;
      } else {
        m.roughness = 0.32;
        m.clearcoat = 0.25;
        m.clearcoatRoughness = 0.3;
      }
      m.normalMap = tiled('plastic_normal', 6, 6);
      m.normalScale.set(0.08, 0.08);
      m.side = THREE.DoubleSide;
      break;
    }
    case 'handle': {
      const kraft = paperOf(config) === 'kraft';
      m.map = kraft ? tiled('kraft_color', 1, 6, true) : null;
      m.color.set(kraft ? '#ffffff' : paperOf(config) === 'color' ? config.paperColor : '#efeee9');
      m.normalMap = tiled('rope_normal', 1, 8);
      m.normalScale.set(0.9, 0.9);
      m.roughness = 0.85;
      break;
    }
    case 'film':
      // внутренняя металлизированная плёнка
      m.color.set('#c9ccd0');
      m.metalness = 1;
      m.roughness = 0.32;
      m.normalMap = tiled('film_normal', 2, 2);
      m.normalScale.set(0.15, 0.15);
      m.side = THREE.DoubleSide;
      break;
    case 'zip':
      m.color.set('#e8e8e4');
      m.roughness = 0.4;
      m.transmission = 0.3;
      break;
    case 'seal':
      m.color.set('#ffffff');
      m.roughness = 0.5;
      break;
  }
  if (original && (original as THREE.MeshStandardMaterial).side === THREE.DoubleSide) m.side = THREE.DoubleSide;
  return m;
}

export function disposeMaterial(m: THREE.Material) {
  // текстуры библиотеки общие и кэшируются (texCache) — освобождаем только материал
  m.dispose();
}
