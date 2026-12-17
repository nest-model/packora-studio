// Кэш декодированных изображений пользователя (по assetId).
// Изображения хранятся в IndexedDB как Blob и декодируются по требованию.
import { getAssetRecord } from '../storage/db';

export interface LoadedAsset {
  image: HTMLImageElement;
  width: number;
  height: number;
  url: string;
}

const cache = new Map<string, LoadedAsset>();
const pending = new Map<string, Promise<LoadedAsset | null>>();
const listeners = new Set<() => void>();

export function onAssetsChanged(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  listeners.forEach((f) => f());
}

export function getAsset(id: string): LoadedAsset | null {
  const a = cache.get(id);
  if (a) return a;
  if (!pending.has(id)) void ensureAsset(id);
  return null;
}

export function ensureAsset(id: string): Promise<LoadedAsset | null> {
  const c = cache.get(id);
  if (c) return Promise.resolve(c);
  let p = pending.get(id);
  if (!p) {
    p = (async () => {
      const rec = await getAssetRecord(id);
      if (!rec) return null;
      const loaded = await decodeBlob(rec.blob);
      cache.set(id, loaded);
      emit();
      return loaded;
    })().catch(() => null);
    pending.set(id, p);
  }
  return p;
}

export function decodeBlob(blob: Blob): Promise<LoadedAsset> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      // SVG без размеров: задаём разумный растр
      const w = img.naturalWidth || 1024;
      const h = img.naturalHeight || 1024;
      resolve({ image: img, width: w, height: h, url });
    };
    img.onerror = () => reject(new Error('Не удалось декодировать изображение'));
    img.src = url;
  });
}

/** Зарегистрировать уже декодированный ассет (после загрузки пользователем) */
export function putAsset(id: string, a: LoadedAsset) {
  cache.set(id, a);
  emit();
}

export async function ensureAssets(ids: string[]) {
  await Promise.all(ids.map((id) => ensureAsset(id)));
}
