// Загрузка пользовательских изображений: PNG (с прозрачностью), JPEG, WebP и SVG.
// SVG очищается DOMPurify (удаляются скрипты, обработчики событий, внешние ссылки),
// затем растеризуется браузером как обычное изображение.
import DOMPurify from 'dompurify';
import { putAssetRecord } from '../storage/db';
import type { StoredAsset } from '../types';
import { decodeBlob, putAsset } from './assets';
import { uid } from './elements';

export const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml,.svg';
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_SIDE = 4096;

export class UploadError extends Error {}

export function sanitizeSvg(text: string): string {
  const clean = DOMPurify.sanitize(text, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'use'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick'],
  });
  if (!clean || !/<svg[\s>]/i.test(clean)) throw new UploadError('SVG-файл не содержит допустимой графики');
  // Внешние ресурсы запрещены: оставляем только data: и локальные якоря
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
  const svg = doc.documentElement;
  doc.querySelectorAll('[href],[xlink\\:href]').forEach((n) => {
    for (const attr of ['href', 'xlink:href']) {
      const v = n.getAttribute(attr);
      if (v && !v.startsWith('#') && !v.startsWith('data:image/')) n.removeAttribute(attr);
    }
  });
  // Для растеризации нужны явные размеры
  const vb = svg.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  let w = parseFloat(svg.getAttribute('width') || '');
  let h = parseFloat(svg.getAttribute('height') || '');
  if (!(w > 0 && h > 0) && vb && vb.length === 4) {
    w = vb[2];
    h = vb[3];
  }
  if (!(w > 0 && h > 0)) {
    w = 512;
    h = 512;
  }
  const k = 1024 / Math.max(w, h);
  svg.setAttribute('width', String(Math.round(w * k)));
  svg.setAttribute('height', String(Math.round(h * k)));
  if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return new XMLSerializer().serializeToString(svg);
}

async function downscale(blob: Blob, type: string): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const side = Math.max(bmp.width, bmp.height);
  if (side <= MAX_SIDE) {
    bmp.close();
    return blob;
  }
  const k = MAX_SIDE / side;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const outType = type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  return new Promise((res) => c.toBlob((b) => res(b ?? blob), outType, 0.92));
}

export async function importImageFile(file: File, fixedId?: string): Promise<StoredAsset> {
  if (file.size > MAX_BYTES) throw new UploadError('Файл больше 25 МБ');
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  let blob: Blob;
  let type: string;
  if (isSvg) {
    const text = sanitizeSvg(await file.text());
    blob = new Blob([text], { type: 'image/svg+xml' });
    type = 'image/svg+xml';
  } else if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    blob = await downscale(file, file.type);
    type = blob.type || file.type;
  } else {
    throw new UploadError('Поддерживаются PNG, JPEG, WebP и SVG');
  }
  const decoded = await decodeBlob(blob).catch(() => {
    throw new UploadError('Не удалось прочитать изображение');
  });
  const rec: StoredAsset = {
    id: fixedId ?? uid('asset'),
    name: file.name,
    type,
    blob,
    width: decoded.width,
    height: decoded.height,
    createdAt: Date.now(),
  };
  await putAssetRecord(rec);
  putAsset(rec.id, decoded);
  return rec;
}

/** Ассет из сгенерированного SVG-текста (логотипы бренда, иконки библиотеки) */
export async function importSvgText(svgText: string, name: string, fixedId?: string): Promise<StoredAsset> {
  const file = new File([svgText], name.endsWith('.svg') ? name : `${name}.svg`, { type: 'image/svg+xml' });
  return importImageFile(file, fixedId);
}
