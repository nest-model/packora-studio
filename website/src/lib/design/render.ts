// Компоновщик дизайна поверхности (Canvas 2D).
// Один и тот же код рисует превью в 2D-редакторе и текстуру для 3D-модели,
// поэтому изображение на развёртке и на упаковке всегда совпадает.
import QRCode from 'qrcode';
import type {
  DesignElement,
  GroupElement,
  ImageElement,
  PatternElement,
  QrElement,
  ShapeElement,
  SurfaceDesign,
  TextElement,
  PaperType,
} from '../types';
import { getAsset } from './assets';
import { getPaperImage } from './paper';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface RenderOptions {
  /** пикселей на миллиметр */
  scale: number;
  /** рисовать бумагу-основу (для текстуры и превью) */
  paper?: { type: PaperType; color: string; tileMM: number } | null;
  inkMode?: 'normal' | 'multiply';
  /** не рисовать указанный элемент (например, при редактировании текста) */
  skipId?: string | null;
}

// ---------------------------------------------------------------------------
// Бумага
// ---------------------------------------------------------------------------
export function drawPaper(ctx: Ctx, w: number, h: number, paper: NonNullable<RenderOptions['paper']>, scale: number) {
  ctx.save();
  if (paper.type === 'kraft') {
    const img = getPaperImage('kraft');
    ctx.fillStyle = '#b08458';
    ctx.fillRect(0, 0, w, h);
    if (img) drawTiled(ctx, img, w, h, paper.tileMM * scale);
  } else {
    ctx.fillStyle = paper.type === 'color' ? paper.color : '#f8f7f4';
    ctx.fillRect(0, 0, w, h);
    const img = getPaperImage('white');
    if (img) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = paper.type === 'color' ? 0.45 : 0.35;
      drawTiled(ctx, img, w, h, paper.tileMM * scale);
    }
  }
  ctx.restore();
}

function drawTiled(ctx: Ctx, img: CanvasImageSource, w: number, h: number, tilePx: number) {
  const t = Math.max(8, tilePx);
  for (let y = 0; y < h; y += t) for (let x = 0; x < w; x += t) ctx.drawImage(img, x, y, t + 0.5, t + 0.5);
}

// ---------------------------------------------------------------------------
// Поверхность
// ---------------------------------------------------------------------------
let layerCanvas: OffscreenCanvas | HTMLCanvasElement | null = null;
function getLayer(w: number, h: number) {
  if (!layerCanvas) layerCanvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  if (layerCanvas.width !== w || layerCanvas.height !== h) {
    layerCanvas.width = w;
    layerCanvas.height = h;
  }
  return layerCanvas;
}

export function renderSurface(ctx: Ctx, design: SurfaceDesign, wMM: number, hMM: number, opts: RenderOptions) {
  const W = Math.round(wMM * opts.scale);
  const H = Math.round(hMM * opts.scale);
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (opts.paper) drawPaper(ctx, W, H, opts.paper, opts.scale);
  const multiply = opts.inkMode === 'multiply' && opts.paper?.type === 'kraft';
  if (multiply) {
    // Печать на крафте: краска ложится «на просвет», белый не перекрывает основу
    const layer = getLayer(W, H);
    const lctx = layer.getContext('2d') as Ctx;
    lctx.save();
    lctx.clearRect(0, 0, W, H);
    lctx.fillStyle = '#ffffff';
    lctx.fillRect(0, 0, W, H);
    drawDesign(lctx, design, W, H, opts);
    lctx.restore();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(layer as CanvasImageSource, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  } else {
    drawDesign(ctx, design, W, H, opts);
  }
  ctx.restore();
}

function drawDesign(ctx: Ctx, design: SurfaceDesign, W: number, H: number, opts: RenderOptions) {
  if (design.background) {
    ctx.fillStyle = design.background;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.save();
  ctx.scale(opts.scale, opts.scale);
  for (const el of design.elements) drawElement(ctx, el, opts);
  ctx.restore();
}

export function drawElement(ctx: Ctx, el: DesignElement, opts: RenderOptions) {
  if (el.hidden || el.id === opts.skipId) return;
  ctx.save();
  ctx.translate(el.x, el.y);
  if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);
  if (el.flipX || el.flipY) ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
  ctx.globalAlpha *= el.opacity ?? 1;
  switch (el.type) {
    case 'text':
      drawText(ctx, el, opts.scale);
      break;
    case 'image':
      drawImage(ctx, el);
      break;
    case 'shape':
      drawShape(ctx, el);
      break;
    case 'qr':
      drawQr(ctx, el);
      break;
    case 'pattern':
      drawPattern(ctx, el);
      break;
    case 'group':
      drawGroup(ctx, el, opts);
      break;
  }
  ctx.restore();
}

function drawGroup(ctx: Ctx, g: GroupElement, opts: RenderOptions) {
  ctx.scale(g.w / (g.baseW || g.w), g.h / (g.baseH || g.h));
  for (const c of g.children) drawElement(ctx, c, opts);
}

// ---------------------------------------------------------------------------
// Текст
// ---------------------------------------------------------------------------
export function fontString(el: Pick<TextElement, 'italic' | 'fontWeight' | 'fontFamily'>, sizePx: number) {
  return `${el.italic ? 'italic ' : ''}${el.fontWeight} ${sizePx}px "${el.fontFamily}", "Inter", sans-serif`;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function mctx() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')!;
  return measureCtx;
}

const REF = 100; // эталонный размер шрифта для измерений, px

function lineWidth(ctx: Ctx, line: string, spacingPx: number) {
  const w = ctx.measureText(line).width;
  return w + spacingPx * Math.max(0, [...line].length - 1);
}

/** Размер текстового блока в мм */
export function measureText(el: TextElement): { w: number; h: number } {
  const ctx = mctx();
  ctx.font = fontString(el, REF);
  const lines = textLines(el);
  const sp = el.letterSpacing * REF;
  let maxW = 0;
  for (const l of lines) maxW = Math.max(maxW, lineWidth(ctx, l, sp));
  const k = el.fontSize / REF;
  const w = Math.max(maxW * k, el.fontSize * 0.3);
  const h = el.fontSize * (1 + (lines.length - 1) * el.lineHeight) * 1.0 + el.fontSize * 0.25;
  return { w, h };
}

function textLines(el: TextElement) {
  const t = el.uppercase ? el.text.toUpperCase() : el.text;
  return t.split('\n');
}

function drawText(ctx: Ctx, el: TextElement, scale: number) {
  // Рисуем в пиксельном масштабе, чтобы шрифт растеризовался чётко
  const lines = textLines(el);
  const px = el.fontSize * scale;
  ctx.save();
  ctx.scale(1 / scale, 1 / scale);
  ctx.font = fontString(el, px);
  ctx.fillStyle = el.color;
  ctx.textBaseline = 'alphabetic';
  const sp = el.letterSpacing * px;
  const lh = el.lineHeight * px;
  const total = px + (lines.length - 1) * lh + px * 0.25;
  let y = -total / 2 + px * 0.86;
  const halfW = (el.w * scale) / 2;
  for (const line of lines) {
    const lw = lineWidth(ctx, line, sp);
    let x = el.align === 'left' ? -halfW : el.align === 'right' ? halfW - lw : -lw / 2;
    if (sp === 0) {
      ctx.fillText(line, x, y);
    } else {
      for (const ch of line) {
        ctx.fillText(ch, x, y);
        x += ctx.measureText(ch).width + sp;
      }
    }
    if (el.underline) {
      const ux = el.align === 'left' ? -halfW : el.align === 'right' ? halfW - lw : -lw / 2;
      ctx.fillRect(ux, y + px * 0.1, lw, Math.max(1, px * 0.06));
    }
    y += lh;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Изображение
// ---------------------------------------------------------------------------
function drawImage(ctx: Ctx, el: ImageElement) {
  const a = getAsset(el.assetId);
  if (!a) {
    ctx.fillStyle = 'rgba(120,120,120,0.15)';
    ctx.fillRect(-el.w / 2, -el.h / 2, el.w, el.h);
    return;
  }
  const c = el.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const sx = c.x * a.width;
  const sy = c.y * a.height;
  const sw = Math.max(1, c.w * a.width);
  const sh = Math.max(1, c.h * a.height);
  if (el.tint) {
    const tinted = tintImage(a.image, el.tint, a.width, a.height);
    ctx.drawImage(tinted, sx, sy, sw, sh, -el.w / 2, -el.h / 2, el.w, el.h);
  } else {
    ctx.drawImage(a.image, sx, sy, sw, sh, -el.w / 2, -el.h / 2, el.w, el.h);
  }
}

const tintCache = new Map<string, HTMLCanvasElement>();
function tintImage(img: CanvasImageSource, color: string, w: number, h: number) {
  const key = `${(img as HTMLImageElement).src ?? ''}|${color}|${w}x${h}`;
  let c = tintCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0, w, h);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, w, h);
    if (tintCache.size > 40) tintCache.clear();
    tintCache.set(key, c);
  }
  return c;
}

// ---------------------------------------------------------------------------
// Фигуры
// ---------------------------------------------------------------------------
export function shapePath(ctx: Ctx | Path2D, el: Pick<ShapeElement, 'shape' | 'w' | 'h' | 'radius' | 'sides'>) {
  const w = el.w;
  const h = el.h;
  const p = ctx as CanvasRenderingContext2D;
  switch (el.shape) {
    case 'rect': {
      const r = Math.min(el.radius, w / 2, h / 2);
      p.moveTo(-w / 2 + r, -h / 2);
      p.arcTo(w / 2, -h / 2, w / 2, h / 2, r);
      p.arcTo(w / 2, h / 2, -w / 2, h / 2, r);
      p.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r);
      p.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r);
      p.closePath();
      break;
    }
    case 'ellipse':
    case 'arc-badge':
      p.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      p.moveTo(0, -h / 2);
      p.lineTo(w / 2, h / 2);
      p.lineTo(-w / 2, h / 2);
      p.closePath();
      break;
    case 'star': {
      const n = el.sides ?? 5;
      for (let i = 0; i < n * 2; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / n;
        const rr = i % 2 === 0 ? 1 : 0.45;
        const x = Math.cos(a) * (w / 2) * rr;
        const y = Math.sin(a) * (h / 2) * rr;
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.closePath();
      break;
    }
    case 'polygon': {
      const n = el.sides ?? 6;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const x = Math.cos(a) * (w / 2);
        const y = Math.sin(a) * (h / 2);
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.closePath();
      break;
    }
    case 'line':
      p.moveTo(-w / 2, 0);
      p.lineTo(w / 2, 0);
      break;
  }
}

function drawShape(ctx: Ctx, el: ShapeElement) {
  ctx.beginPath();
  shapePath(ctx, el);
  if (el.fill && el.shape !== 'line') {
    ctx.fillStyle = el.fill;
    ctx.fill();
  }
  const stroke = el.shape === 'line' ? el.stroke ?? el.fill ?? '#000' : el.stroke;
  if (stroke && el.strokeWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = el.shape === 'line' ? Math.max(el.strokeWidth, 0.2) : el.strokeWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  if (el.shape === 'arc-badge' && el.stroke) {
    ctx.beginPath();
    ctx.ellipse(0, 0, el.w / 2 - el.strokeWidth * 2.5, el.h / 2 - el.strokeWidth * 2.5, 0, 0, Math.PI * 2);
    ctx.lineWidth = el.strokeWidth * 0.5;
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// QR-код (векторно, модулями)
// ---------------------------------------------------------------------------
const qrCache = new Map<string, { size: number; data: Uint8Array }>();
function qrMatrix(value: string) {
  let m = qrCache.get(value);
  if (!m) {
    try {
      const q = QRCode.create(value || ' ', { errorCorrectionLevel: 'M' });
      m = { size: q.modules.size, data: q.modules.data as unknown as Uint8Array };
    } catch {
      m = { size: 1, data: new Uint8Array([0]) };
    }
    if (qrCache.size > 50) qrCache.clear();
    qrCache.set(value, m);
  }
  return m;
}

function drawQr(ctx: Ctx, el: QrElement) {
  const m = qrMatrix(el.value);
  const quiet = 2;
  const n = m.size + quiet * 2;
  const cell = Math.min(el.w, el.h) / n;
  const s = cell * n;
  if (el.bg) {
    ctx.fillStyle = el.bg;
    ctx.fillRect(-s / 2, -s / 2, s, s);
  }
  ctx.fillStyle = el.fg;
  ctx.beginPath();
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (m.data[r * m.size + c]) ctx.rect(-s / 2 + (c + quiet) * cell, -s / 2 + (r + quiet) * cell, cell + 0.01, cell + 0.01);
    }
  }
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Паттерны
// ---------------------------------------------------------------------------
export const PATTERNS: { id: string; name: string }[] = [
  { id: 'stripes', name: 'Полосы' },
  { id: 'diagonal', name: 'Диагональ' },
  { id: 'dots', name: 'Горох' },
  { id: 'checks', name: 'Клетка' },
  { id: 'grid', name: 'Сетка' },
  { id: 'waves', name: 'Волны' },
  { id: 'chevron', name: 'Шеврон' },
  { id: 'beans', name: 'Зёрна' },
  { id: 'terrazzo', name: 'Терраццо' },
];

function drawPattern(ctx: Ctx, el: PatternElement) {
  const w = el.w;
  const h = el.h;
  const s = Math.max(1, el.scale);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  ctx.fillStyle = el.color2;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = el.color1;
  ctx.strokeStyle = el.color1;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const cols = Math.ceil(w / s) + 2;
  const rows = Math.ceil(h / s) + 2;
  switch (el.pattern) {
    case 'stripes':
      for (let i = 0; i < cols; i++) ctx.fillRect(x0 + i * s, y0, s / 2, h);
      break;
    case 'diagonal': {
      ctx.lineWidth = s * 0.35;
      ctx.beginPath();
      for (let i = -rows; i < cols + rows; i++) {
        ctx.moveTo(x0 + i * s, y0);
        ctx.lineTo(x0 + i * s + h, y0 + h);
      }
      ctx.stroke();
      break;
    }
    case 'dots':
      ctx.beginPath();
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const ox = r % 2 ? s / 2 : 0;
          ctx.moveTo(x0 + c * s + ox + s * 0.16, y0 + r * s);
          ctx.arc(x0 + c * s + ox, y0 + r * s, s * 0.16, 0, Math.PI * 2);
        }
      ctx.fill();
      break;
    case 'checks':
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if ((r + c) % 2 === 0) ctx.fillRect(x0 + c * s, y0 + r * s, s, s);
      break;
    case 'grid':
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      for (let c = 0; c < cols; c++) {
        ctx.moveTo(x0 + c * s, y0);
        ctx.lineTo(x0 + c * s, y0 + h);
      }
      for (let r = 0; r < rows; r++) {
        ctx.moveTo(x0, y0 + r * s);
        ctx.lineTo(x0 + w, y0 + r * s);
      }
      ctx.stroke();
      break;
    case 'waves':
      ctx.lineWidth = s * 0.12;
      ctx.beginPath();
      for (let r = 0; r < rows * 2; r++) {
        const yy = y0 + (r * s) / 2;
        ctx.moveTo(x0, yy);
        for (let x = 0; x <= w + s; x += s / 8) ctx.lineTo(x0 + x, yy + Math.sin((x / s) * Math.PI * 2) * s * 0.12);
      }
      ctx.stroke();
      break;
    case 'chevron':
      ctx.lineWidth = s * 0.14;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      for (let r = 0; r < rows * 2; r++) {
        const yy = y0 + (r * s) / 2;
        ctx.moveTo(x0, yy);
        for (let c = 0; c < cols; c++) {
          ctx.lineTo(x0 + c * s + s / 2, yy + s * 0.25);
          ctx.lineTo(x0 + (c + 1) * s, yy);
        }
      }
      ctx.stroke();
      break;
    case 'beans':
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const cx = x0 + c * s + (r % 2 ? s / 2 : 0);
          const cy = y0 + r * s;
          const a = ((r * 7 + c * 13) % 6) * 0.5;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.ellipse(0, 0, s * 0.22, s * 0.15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = el.color2;
          ctx.lineWidth = s * 0.03;
          ctx.beginPath();
          ctx.moveTo(-s * 0.16, 0);
          ctx.quadraticCurveTo(0, s * 0.05, s * 0.16, 0);
          ctx.stroke();
          ctx.restore();
        }
      break;
    case 'terrazzo': {
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const count = Math.round((w * h) / (s * s)) * 3;
      for (let i = 0; i < count; i++) {
        const cx = x0 + rnd() * w;
        const cy = y0 + rnd() * h;
        const rr = s * (0.06 + rnd() * 0.14);
        ctx.globalAlpha = 0.55 + rnd() * 0.45;
        ctx.beginPath();
        const k = 5 + Math.floor(rnd() * 3);
        for (let j = 0; j < k; j++) {
          const a = (j / k) * Math.PI * 2;
          const q = rr * (0.6 + rnd() * 0.5);
          if (j === 0) ctx.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
          else ctx.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Геометрия и попадание
// ---------------------------------------------------------------------------
export function toLocal(el: { x: number; y: number; rotation: number }, px: number, py: number) {
  const a = (-el.rotation * Math.PI) / 180;
  const dx = px - el.x;
  const dy = py - el.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}

export function hitTest(elements: DesignElement[], px: number, py: number, includeLocked = false): DesignElement | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el.hidden || (el.locked && !includeLocked)) continue;
    const l = toLocal(el, px, py);
    const pad = 0.5;
    if (Math.abs(l.x) <= el.w / 2 + pad && Math.abs(l.y) <= el.h / 2 + pad) return el;
  }
  return null;
}

/** Углы повернутого прямоугольника элемента (мм) */
export function corners(el: { x: number; y: number; w: number; h: number; rotation: number }) {
  const a = (el.rotation * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const lx = (sx * el.w) / 2;
    const ly = (sy * el.h) / 2;
    return { x: el.x + lx * c - ly * s, y: el.y + lx * s + ly * c };
  });
}

export function bounds(el: { x: number; y: number; w: number; h: number; rotation: number }) {
  const cs = corners(el);
  const xs = cs.map((p) => p.x);
  const ys = cs.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
