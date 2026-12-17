// Тестовые текстуры для проверки UV: сетка, цифры, обозначения сторон,
// окружности (контроль растяжения) и асимметричные метки (контроль зеркальности).
import type { SurfaceMeta } from '../types';

export function drawUvTest(ctx: CanvasRenderingContext2D, s: SurfaceMeta, scale: number) {
  const W = s.canvas.width;
  const H = s.canvas.height;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = '#f7f6f2';
  ctx.fillRect(0, 0, W, H);

  // клетка 10 мм (шахматка по 10 мм для оценки равномерности)
  for (let y = 0; y < H; y += 10)
    for (let x = 0; x < W; x += 10) {
      if ((Math.floor(x / 10) + Math.floor(y / 10)) % 2 === 0) {
        ctx.fillStyle = '#e7e4dc';
        ctx.fillRect(x, y, 10, 10);
      }
    }
  ctx.strokeStyle = 'rgba(40,40,40,0.35)';
  ctx.lineWidth = 0.15;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 10) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = 0; y <= H; y += 10) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(30,30,30,0.55)';
  ctx.font = '600 2.4px Inter, Arial';
  for (let y = 10; y < H; y += 20) for (let x = 10; x < W; x += 20) ctx.fillText(`${x / 10}·${y / 10}`, x + 0.6, y + 2.8);

  // контуры развёртки
  const p = (d: string) => new Path2D(d);
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = '#1c1e21';
  s.dieline.cut.forEach((d) => ctx.stroke(p(d)));
  ctx.setLineDash([2, 1.2]);
  ctx.strokeStyle = '#2f6fed';
  s.dieline.fold.forEach((d) => ctx.stroke(p(d)));
  ctx.setLineDash([]);

  // радиальная сетка для конической развёртки
  if (s.wrap?.type === 'cone') {
    const w = s.wrap;
    ctx.strokeStyle = 'rgba(212,85,42,0.55)';
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    for (let a = w.phi0; a <= w.phi1 + 1e-6; a += (w.phi1 - w.phi0) / 24) {
      ctx.moveTo(w.cx + w.rho0 * Math.sin(a), w.cy - w.rho0 * Math.cos(a));
      ctx.lineTo(w.cx + w.rho1 * Math.sin(a), w.cy - w.rho1 * Math.cos(a));
    }
    for (let r = Math.ceil(w.rho0 / 10) * 10; r <= w.rho1; r += 10) {
      ctx.moveTo(w.cx + r * Math.sin(w.phi0), w.cy - r * Math.cos(w.phi0));
      ctx.arc(w.cx, w.cy, r, -Math.PI / 2 + w.phi0, -Math.PI / 2 + w.phi1);
    }
    ctx.stroke();
  }

  // метки зон: название, стрелка «ВВЕРХ», окружность Ø20 мм и асимметричная «F»
  const colors = ['#d4552a', '#2e5aac', '#2c7a4b', '#7d2e46', '#a86b00', '#5b4636', '#1c1e21'];
  s.zones.forEach((z, i) => {
    const c = colors[i % colors.length];
    ctx.save();
    ctx.translate(z.center[0], z.center[1]);
    ctx.rotate((z.rotation * Math.PI) / 180);
    const zs = z.rect ? Math.min(z.rect[2], z.rect[3]) : 50;
    const k = Math.max(0.45, Math.min(1.6, zs / 60));
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.lineWidth = 0.7 * k;
    ctx.beginPath();
    ctx.arc(0, 0, 10 * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10 * k, 0);
    ctx.lineTo(10 * k, 0);
    ctx.moveTo(0, -10 * k);
    ctx.lineTo(0, 10 * k);
    ctx.stroke();
    ctx.font = `800 ${7 * k}px Manrope, Arial`;
    ctx.textAlign = 'center';
    ctx.fillText(z.name.toUpperCase(), 0, -13 * k);
    ctx.font = `800 ${9 * k}px Manrope, Arial`;
    ctx.fillText('F', 14 * k, 4 * k);
    // стрелка вверх
    ctx.beginPath();
    ctx.moveTo(-17 * k, 6 * k);
    ctx.lineTo(-17 * k, -6 * k);
    ctx.moveTo(-20 * k, -2 * k);
    ctx.lineTo(-17 * k, -6 * k);
    ctx.lineTo(-14 * k, -2 * k);
    ctx.stroke();
    ctx.font = `600 ${3 * k}px Inter, Arial`;
    ctx.fillText('ВВЕРХ', -17 * k, 10 * k);
    ctx.fillText('Ø20 мм', 0, 14.5 * k);
    ctx.restore();
  });
  ctx.restore();
}

/** Маска печатной области: белое — печать, чёрное — вне развёртки */
export function drawMask(ctx: CanvasRenderingContext2D, s: SurfaceMeta, scale: number) {
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, s.canvas.width * scale, s.canvas.height * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  s.dieline.cut.forEach((d) => ctx.fill(new Path2D(d)));
  ctx.fillStyle = '#808080';
  s.dieline.glue.forEach((d) => ctx.fill(new Path2D(d)));
  ctx.restore();
}
