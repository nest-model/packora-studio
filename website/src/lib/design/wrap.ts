import type { SurfaceMeta } from '../types';

/** Поворот элемента «вертикально» для конической развёртки (стакан): радиальное направление */
export function uprightRotation(s: SurfaceMeta, x: number, y: number): number | null {
  if (s.wrap?.type !== 'cone') return null;
  const w = s.wrap;
  return (Math.atan2(x - w.cx, w.cy - y) * 180) / Math.PI;
}

/** Точка по умолчанию для нового элемента: центр лицевой зоны */
export function defaultPlacement(s: SurfaceMeta) {
  const z = s.zones.find((z) => z.id === 'front') ?? s.zones[0];
  if (z) return { x: z.center[0], y: z.center[1], rotation: z.rotation };
  return { x: s.canvas.width / 2, y: s.canvas.height / 2, rotation: 0 };
}
