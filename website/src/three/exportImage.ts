// Экспорт кадра 3D-сцены в PNG/JPEG с заданным разрешением.
// Рендерер временно переключается на нужный размер, кадр снимается синхронно
// сразу после отрисовки (буфер ещё не очищен), затем размер восстанавливается.
import * as THREE from 'three';

export interface ExportOptions {
  width: number;
  height: number;
  type: 'image/png' | 'image/jpeg';
  transparent?: boolean;
  quality?: number;
  /** объекты, скрываемые при прозрачном фоне (тени, подиумы) */
  hideWhenTransparent?: THREE.Object3D[];
}

export function maxExportSize(gl: THREE.WebGLRenderer) {
  return Math.min(gl.capabilities.maxTextureSize, 8192);
}

export async function exportImage(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, o: ExportOptions): Promise<Blob> {
  const canvas = gl.domElement;
  const prevSize = gl.getSize(new THREE.Vector2());
  const prevRatio = gl.getPixelRatio();
  const prevBg = scene.background;
  const prevClear = gl.getClearAlpha();
  const cam = camera as THREE.PerspectiveCamera;
  const prevAspect = cam.aspect;
  const hidden: THREE.Object3D[] = [];
  const limit = maxExportSize(gl);
  const k = Math.min(1, limit / Math.max(o.width, o.height));
  const w = Math.round(o.width * k);
  const h = Math.round(o.height * k);
  const transparent = o.transparent && o.type === 'image/png';
  try {
    gl.setPixelRatio(1);
    gl.setSize(w, h, false);
    if (cam.isPerspectiveCamera) {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    if (transparent) {
      scene.background = null;
      gl.setClearAlpha(0);
      for (const ob of o.hideWhenTransparent ?? []) {
        if (ob.visible) {
          ob.visible = false;
          hidden.push(ob);
        }
      }
    }
    gl.render(scene, camera);
    // снимок буфера в тот же такт, что и отрисовка
    const blob = await new Promise<Blob>((res, rej) => {
      if (o.type === 'image/jpeg' || !transparent) {
        // JPEG без альфы: копируем на непрозрачный холст
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d')!;
        if (!transparent) {
          ctx.fillStyle = prevBg instanceof THREE.Color ? `#${prevBg.getHexString()}` : '#ffffff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(canvas, 0, 0, w, h);
        c.toBlob((b) => (b ? res(b) : rej(new Error('Экспорт не удался'))), o.type, o.quality ?? 0.92);
      } else {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(canvas, 0, 0, w, h);
        c.toBlob((b) => (b ? res(b) : rej(new Error('Экспорт не удался'))), 'image/png');
      }
    });
    return blob;
  } finally {
    hidden.forEach((ob) => (ob.visible = true));
    scene.background = prevBg;
    gl.setClearAlpha(prevClear);
    gl.setPixelRatio(prevRatio);
    gl.setSize(prevSize.x, prevSize.y, false);
    if (cam.isPerspectiveCamera) {
      cam.aspect = prevAspect;
      cam.updateProjectionMatrix();
    }
    gl.render(scene, camera);
  }
}

export const EXPORT_SIZES = [
  { id: '1080', label: '1080 × 1080', w: 1080, h: 1080 },
  { id: '2048', label: '2048 × 2048', w: 2048, h: 2048 },
  { id: '3000', label: '3000 × 3000', w: 3000, h: 3000 },
  { id: '4096', label: '4096 × 4096', w: 4096, h: 4096 },
  { id: 'fhd', label: '1920 × 1080', w: 1920, h: 1080 },
  { id: 'story', label: '1080 × 1920', w: 1080, h: 1920 },
  { id: 'post', label: '1080 × 1350', w: 1080, h: 1350 },
];
