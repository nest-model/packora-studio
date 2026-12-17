import type {
  DesignElement,
  ImageElement,
  PatternElement,
  QrElement,
  ShapeElement,
  ShapeKind,
  TextElement,
} from '../types';
import { measureText } from './render';

export const uid = (p = 'el') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;

export interface Placement {
  x: number;
  y: number;
  rotation?: number;
}

export function newText(at: Placement, opts: Partial<TextElement> = {}): TextElement {
  const el: TextElement = {
    id: uid('txt'),
    type: 'text',
    name: 'Текст',
    x: at.x,
    y: at.y,
    w: 10,
    h: 10,
    rotation: at.rotation ?? 0,
    opacity: 1,
    text: 'Ваш текст',
    fontFamily: 'Manrope',
    fontSize: 9,
    fontWeight: 700,
    italic: false,
    color: '#1c1e21',
    letterSpacing: 0,
    lineHeight: 1.15,
    align: 'center',
    ...opts,
  };
  const m = measureText(el);
  el.w = m.w;
  el.h = m.h;
  el.name = el.text.split('\n')[0].slice(0, 24) || 'Текст';
  return el;
}

export function newImage(assetId: string, aw: number, ah: number, at: Placement, maxMM = 40, name = 'Изображение'): ImageElement {
  const ar = aw / ah;
  const w = ar >= 1 ? maxMM : maxMM * ar;
  const h = ar >= 1 ? maxMM / ar : maxMM;
  return {
    id: uid('img'),
    type: 'image',
    name,
    x: at.x,
    y: at.y,
    w,
    h,
    rotation: at.rotation ?? 0,
    opacity: 1,
    assetId,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    keepAspect: true,
  };
}

const SHAPE_NAMES: Record<ShapeKind, string> = {
  rect: 'Прямоугольник',
  ellipse: 'Эллипс',
  triangle: 'Треугольник',
  star: 'Звезда',
  line: 'Линия',
  polygon: 'Многоугольник',
  'arc-badge': 'Значок',
};

export function newShape(shape: ShapeKind, at: Placement, opts: Partial<ShapeElement> = {}): ShapeElement {
  const line = shape === 'line';
  return {
    id: uid('shp'),
    type: 'shape',
    name: SHAPE_NAMES[shape],
    x: at.x,
    y: at.y,
    w: line ? 40 : 24,
    h: line ? 2 : 24,
    rotation: at.rotation ?? 0,
    opacity: 1,
    shape,
    fill: line ? null : '#d4552a',
    stroke: line ? '#1c1e21' : shape === 'arc-badge' ? '#1c1e21' : null,
    strokeWidth: line ? 0.6 : shape === 'arc-badge' ? 0.8 : 0,
    radius: shape === 'rect' ? 2 : 0,
    sides: shape === 'star' ? 5 : shape === 'polygon' ? 6 : undefined,
    ...opts,
  };
}

export function newQr(at: Placement, value = 'https://example.com'): QrElement {
  return {
    id: uid('qr'),
    type: 'qr',
    name: 'QR-код',
    x: at.x,
    y: at.y,
    w: 22,
    h: 22,
    rotation: at.rotation ?? 0,
    opacity: 1,
    value,
    fg: '#1c1e21',
    bg: '#ffffff',
  };
}

export function newPattern(pattern: string, at: Placement, w: number, h: number, opts: Partial<PatternElement> = {}): PatternElement {
  return {
    id: uid('pat'),
    type: 'pattern',
    name: 'Паттерн',
    x: at.x,
    y: at.y,
    w,
    h,
    rotation: at.rotation ?? 0,
    opacity: 1,
    pattern,
    color1: '#1c1e21',
    color2: '#f3f2ee',
    scale: 8,
    ...opts,
  };
}

/** Глубокая копия элемента с новыми id */
export function cloneElement<T extends DesignElement>(el: T, dx = 4, dy = 4): T {
  const c = structuredClone(el) as T;
  const reid = (e: DesignElement) => {
    e.id = uid(e.type.slice(0, 3));
    if (e.type === 'group') e.children.forEach(reid);
  };
  reid(c);
  c.x += dx;
  c.y += dy;
  return c;
}

export function collectAssetIds(elements: DesignElement[], out = new Set<string>()) {
  for (const e of elements) {
    if (e.type === 'image') out.add(e.assetId);
    if (e.type === 'group') collectAssetIds(e.children, out);
  }
  return out;
}
