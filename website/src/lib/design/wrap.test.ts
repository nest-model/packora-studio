import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { ConeWrap, ModelMeta } from '../types';
import { defaultPlacement, uprightRotation } from './wrap';

const meta = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../models/cup_350.json'), 'utf8')) as ModelMeta;
const cup = meta.surfaces.find((s) => s.id === 'cup')!;
const w = cup.wrap as ConeWrap;

describe('коническая развёртка стакана', () => {
  it('угол сектора = (2π + нахлёст) · k: стакан замыкается с нахлёстом шва 6 мм', () => {
    const dTheta = (w.phi1 - w.phi0) / w.k; // полный угол обхода стакана
    expect(dTheta).toBeGreaterThan(2 * Math.PI);
    const rMid = ((w.rho0 + w.rho1) / 2) * w.k;
    const overlapMM = (dTheta - 2 * Math.PI) * rMid;
    expect(overlapMM).toBeGreaterThan(5.5);
    expect(overlapMM).toBeLessThan(6.5);
  });

  it('k = sin угла конуса согласован с радиусами', () => {
    const d = meta.dimensions as unknown as { topDiameter: number; bottomDiameter: number };
    // ρ1 − ρ0 = образующая, (R_верх − R_низ) / образующая = k
    const slant = w.rho1 - w.rho0;
    const k = (d.topDiameter - d.bottomDiameter) / 2 / slant;
    expect(Math.abs(k - w.k)).toBeLessThan(0.02);
  });

  it('зоны лежат внутри сектора, а их поворот радиальный («вертикально на конусе»)', () => {
    for (const z of cup.zones) {
      const [x, y] = z.center;
      const rho = Math.hypot(x - w.cx, y - w.cy);
      const phi = Math.atan2(x - w.cx, w.cy - y);
      expect(rho).toBeGreaterThan(w.rho0);
      expect(rho).toBeLessThan(w.rho1);
      expect(phi).toBeGreaterThanOrEqual(w.phi0 - 1e-6);
      expect(phi).toBeLessThanOrEqual(w.phi1 + 1e-6);
      expect(Math.abs(uprightRotation(cup, x, y)! - z.rotation)).toBeLessThan(0.5);
    }
  });

  it('новый элемент ставится в центр лицевой зоны, ось сектора вертикальна', () => {
    const p = defaultPlacement(cup);
    const front = cup.zones.find((z) => z.id === 'front')!;
    expect([p.x, p.y]).toEqual(front.center);
    expect(uprightRotation(cup, w.cx, w.cy - (w.rho0 + w.rho1) / 2)).toBeCloseTo(0, 6);
  });
});
