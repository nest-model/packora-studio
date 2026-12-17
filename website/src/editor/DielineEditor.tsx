// 2D-редактор развёртки. Показывает ту же текстуру, что нанесена на 3D-модель,
// поверх — служебные линии развёртки и рамки выделения.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DesignElement, SurfaceMeta, TextElement } from '../lib/types';
import { bounds, corners, hitTest, toLocal, fontString } from '../lib/design/render';
import { uprightRotation } from '../lib/design/wrap';
import { useEditor } from '../state/editor';
import { importImageFile } from '../lib/design/upload';
import { newImage } from '../lib/design/elements';
import { toast } from '../components/ui';

interface Props {
  surface: SurfaceMeta;
  texture: HTMLCanvasElement | null;
  version: number;
}

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rot';
const HANDLES: { id: Handle; sx: number; sy: number }[] = [
  { id: 'nw', sx: -1, sy: -1 },
  { id: 'n', sx: 0, sy: -1 },
  { id: 'ne', sx: 1, sy: -1 },
  { id: 'e', sx: 1, sy: 0 },
  { id: 'se', sx: 1, sy: 1 },
  { id: 's', sx: 0, sy: 1 },
  { id: 'sw', sx: -1, sy: 1 },
  { id: 'w', sx: -1, sy: 0 },
];

interface Drag {
  kind: 'move' | 'resize' | 'rotate' | 'pan';
  startX: number;
  startY: number;
  startMM: { x: number; y: number };
  moved: boolean;
  handle?: Handle;
  origin: DesignElement[];
  pan?: { x: number; y: number };
  addToSel?: boolean;
  hitId?: string | null;
}

export function DielineEditor({ surface, texture, version }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState({ zoom: 2, x: 40, y: 40 });
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [hover, setHover] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const drag = useRef<Drag | null>(null);
  const fitted = useRef<string>('');

  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const showGuides = useEditor((s) => s.showGuides);
  const editingTextId = useEditor((s) => s.editingTextId);
  const elements = project?.surfaces[surface.id]?.elements ?? [];
  const W = surface.canvas.width;
  const H = surface.canvas.height;

  // Размер контейнера
  useLayoutEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    const pad = 48;
    const zoom = Math.max(0.2, Math.min((size.w - pad * 2) / W, (size.h - pad * 2) / H));
    setView({ zoom, x: (size.w - W * zoom) / 2, y: (size.h - H * zoom) / 2 });
  }, [size, W, H]);

  useEffect(() => {
    const key = `${surface.id}|${size.w}x${size.h}`;
    if (size.w > 10 && fitted.current !== key) {
      fitted.current = key;
      fit();
    }
  }, [surface.id, size, fit]);

  // Отрисовка текстуры
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    if (!texture) return;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.12)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(texture, view.x, view.y, W * view.zoom, H * view.zoom);
    ctx.restore();
  }, [texture, version, view, size, W, H]);

  const toMM = (clientX: number, clientY: number) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left - view.x) / view.zoom, y: (clientY - r.top - view.y) / view.zoom };
  };
  const toScreen = (x: number, y: number) => ({ x: x * view.zoom + view.x, y: y * view.zoom + view.y });

  const selected = useMemo(() => elements.filter((e) => selection.includes(e.id)), [elements, selection]);
  const single = selected.length === 1 ? selected[0] : null;

  // Цели привязки
  const snapTargets = (exclude: string[]) => {
    const xs: number[] = [];
    const ys: number[] = [];
    if (surface.wrap?.type === 'cone') xs.push(surface.wrap.cx);
    else {
      xs.push(W / 2);
      ys.push(H / 2);
    }
    for (const z of surface.zones) {
      xs.push(z.center[0]);
      ys.push(z.center[1]);
      if (z.rect) {
        xs.push(z.rect[0], z.rect[0] + z.rect[2]);
        ys.push(z.rect[1], z.rect[1] + z.rect[3]);
      }
    }
    for (const e of elements) {
      if (exclude.includes(e.id) || e.hidden) continue;
      const b = bounds(e);
      xs.push(b.minX, e.x, b.maxX);
      ys.push(b.minY, e.y, b.maxY);
    }
    return { xs, ys };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (editingTextId) return;
    if (e.button === 2) return;
    const st = useEditor.getState();
    const p = toMM(e.clientX, e.clientY);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const base = { startX: e.clientX, startY: e.clientY, startMM: p, moved: false };

    if (e.button === 1 || e.altKey) {
      drag.current = { ...base, kind: 'pan', origin: [], pan: { x: view.x, y: view.y } };
      return;
    }
    // ручки выделенного элемента
    if (single && !single.locked) {
      const target = (e.target as HTMLElement).dataset.handle as Handle | undefined;
      if (target) {
        drag.current = { ...base, kind: target === 'rot' ? 'rotate' : 'resize', handle: target, origin: [structuredClone(single)] };
        return;
      }
    }
    const hit = hitTest(elements, p.x, p.y, true);
    if (hit) {
      let sel = st.selection;
      if (e.shiftKey) sel = sel.includes(hit.id) ? sel.filter((i) => i !== hit.id) : [...sel, hit.id];
      else if (!sel.includes(hit.id)) sel = [hit.id];
      st.select(sel);
      const movable = elements.filter((x) => sel.includes(x.id) && !x.locked);
      drag.current = { ...base, kind: 'move', origin: structuredClone(movable), hitId: hit.id };
      return;
    }
    drag.current = { ...base, kind: 'pan', origin: [], pan: { x: view.x, y: view.y } };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const p = toMM(e.clientX, e.clientY);
    if (!d) {
      const h = hitTest(elements, p.x, p.y, true);
      setHover(h?.id ?? null);
      return;
    }
    const dxs = e.clientX - d.startX;
    const dys = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dxs, dys) < 3) return;
    const st = useEditor.getState();
    if (!d.moved) {
      d.moved = true;
      if (d.kind !== 'pan') st.beginTransient();
    }
    if (d.kind === 'pan') {
      setView((v) => ({ ...v, x: d.pan!.x + dxs, y: d.pan!.y + dys }));
      return;
    }
    const dx = p.x - d.startMM.x;
    const dy = p.y - d.startMM.y;
    if (d.kind === 'move' && d.origin.length) {
      let ox = dx;
      let oy = dy;
      const gx: number[] = [];
      const gy: number[] = [];
      if (st.snapping && !e.ctrlKey) {
        const ids = d.origin.map((o) => o.id);
        const t = snapTargets(ids);
        const ob = d.origin.map(bounds);
        const minX = Math.min(...ob.map((b) => b.minX)) + dx;
        const maxX = Math.max(...ob.map((b) => b.maxX)) + dx;
        const minY = Math.min(...ob.map((b) => b.minY)) + dy;
        const maxY = Math.max(...ob.map((b) => b.maxY)) + dy;
        const thr = 6 / view.zoom;
        const best = (vals: number[], targets: number[]) => {
          let bd = Infinity;
          let bt = 0;
          for (const v of vals)
            for (const tt of targets) {
              const dd = tt - v;
              if (Math.abs(dd) < Math.abs(bd)) {
                bd = dd;
                bt = tt;
              }
            }
          return Math.abs(bd) <= thr ? { d: bd, t: bt } : null;
        };
        const bx = best([minX, (minX + maxX) / 2, maxX], t.xs);
        const by = best([minY, (minY + maxY) / 2, maxY], t.ys);
        if (bx && surface.wrap?.type !== 'cone') {
          ox += bx.d;
          gx.push(bx.t);
        } else if (bx && surface.wrap?.type === 'cone' && Math.abs(bx.t - surface.wrap.cx) < 1e-6) {
          ox += bx.d;
          gx.push(bx.t);
        }
        if (by && surface.wrap?.type !== 'cone') {
          oy += by.d;
          gy.push(by.t);
        }
      }
      setGuides({ x: gx, y: gy });
      st.update(
        (pr) => {
          const list = pr.surfaces[surface.id].elements;
          for (const o of d.origin) {
            const el = list.find((x) => x.id === o.id);
            if (!el) continue;
            el.x = o.x + ox;
            el.y = o.y + oy;
            const up = uprightRotation(surface, el.x, el.y);
            // элемент, стоявший «вертикально» на конусе, сохраняет ориентацию при перемещении
            if (up !== null && Math.abs(normAngle(o.rotation - (uprightRotation(surface, o.x, o.y) ?? 0))) < 0.5) el.rotation = up;
          }
        },
        { history: false },
      );
      return;
    }
    const o = d.origin[0];
    if (!o) return;
    if (d.kind === 'rotate') {
      let ang = (Math.atan2(p.y - o.y, p.x - o.x) * 180) / Math.PI + 90;
      if (e.shiftKey) ang = Math.round(ang / 15) * 15;
      else {
        const m = Math.round(ang / 45) * 45;
        if (Math.abs(ang - m) < 2.5) ang = m;
      }
      st.updateElement(o.id, { rotation: normAngle(ang) }, { history: false });
      return;
    }
    if (d.kind === 'resize' && d.handle) {
      const hd = HANDLES.find((h) => h.id === d.handle)!;
      const lp = toLocal(o, p.x, p.y);
      const ax = (-hd.sx * o.w) / 2;
      const ay = (-hd.sy * o.h) / 2;
      const proportional = (o.type === 'image' && o.keepAspect) || o.type === 'text' || o.type === 'qr' || o.type === 'group';
      let w = o.w;
      let h = o.h;
      if (hd.sx !== 0 && hd.sy !== 0 && (proportional !== e.shiftKey)) {
        const s = Math.max(Math.abs(lp.x - ax) / o.w, Math.abs(lp.y - ay) / o.h, 0.02);
        w = o.w * s;
        h = o.h * s;
      } else {
        if (hd.sx !== 0) w = Math.max(1, Math.abs(lp.x - ax));
        if (hd.sy !== 0) h = Math.max(1, Math.abs(lp.y - ay));
        if (proportional && hd.sx === 0) w = (o.w * h) / o.h;
        if (proportional && hd.sy === 0) h = (o.h * w) / o.w;
      }
      const cxl = ax + (hd.sx === 0 ? 0 : (hd.sx * w) / 2);
      const cyl = ay + (hd.sy === 0 ? 0 : (hd.sy * h) / 2);
      const cxl2 = hd.sx === 0 ? 0 : cxl;
      const cyl2 = hd.sy === 0 ? 0 : cyl;
      const a = (o.rotation * Math.PI) / 180;
      const nx = o.x + cxl2 * Math.cos(a) - cyl2 * Math.sin(a);
      const ny = o.y + cxl2 * Math.sin(a) + cyl2 * Math.cos(a);
      if (o.type === 'text') {
        const k = h / o.h;
        st.updateElement(o.id, { fontSize: Math.max(0.8, (o as TextElement).fontSize * k), x: nx, y: ny } as Partial<TextElement>, { history: false });
      } else {
        st.updateElement(o.id, { w, h, x: nx, y: ny }, { history: false });
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setGuides({ x: [], y: [] });
    const st = useEditor.getState();
    if (!d) return;
    if (d.moved) {
      if (d.kind !== 'pan') st.endTransient();
    } else if (d.kind === 'pan') {
      st.select([]);
    } else if (d.kind === 'move' && !e.shiftKey && d.hitId) {
      st.select([d.hitId]);
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const p = toMM(e.clientX, e.clientY);
    const hit = hitTest(elements, p.x, p.y);
    if (hit?.type === 'text') {
      const st = useEditor.getState();
      st.select([hit.id]);
      st.beginTransient();
      st.setUI({ editingTextId: hit.id });
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const r = wrapRef.current!.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const k = Math.exp(-e.deltaY * 0.0016);
    setView((v) => {
      const zoom = Math.min(40, Math.max(0.2, v.zoom * k));
      const kk = zoom / v.zoom;
      return { zoom, x: mx - (mx - v.x) * kk, y: my - (my - v.y) * kk };
    });
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropping(false);
    const files = [...e.dataTransfer.files].filter((f) => /image\//.test(f.type) || /\.svg$/i.test(f.name));
    const p = toMM(e.clientX, e.clientY);
    for (const f of files) {
      try {
        const a = await importImageFile(f);
        const rot = uprightRotation(surface, p.x, p.y) ?? 0;
        useEditor.getState().addElement(newImage(a.id, a.width, a.height, { x: p.x, y: p.y, rotation: rot }, 40, f.name.replace(/\.[^.]+$/, '')));
      } catch (err) {
        toast((err as Error).message, 'error');
      }
    }
  };

  const dl = surface.dieline;
  const outside = `M${-1e4},${-1e4}H${1e4}V${1e4}H${-1e4}Z ${(dl.bleed[0] ?? dl.cut[0]) || ''}`;
  const editing = editingTextId ? (elements.find((x) => x.id === editingTextId) as TextElement | undefined) : undefined;

  return (
    <div
      ref={wrapRef}
      className={`dieline ${dropping ? 'dropping' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={onDoubleClick}
      onWheel={onWheel}
      onDragOver={(e) => {
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={onDrop}
      data-testid="dieline-editor"
    >
      <canvas ref={canvasRef} className="dieline-canvas" style={{ width: size.w, height: size.h }} />
      <svg className="dieline-svg" width={size.w} height={size.h}>
        <defs>
          <pattern id="hatch" width="2.5" height="2.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="2.5" stroke="rgba(47,111,237,0.35)" strokeWidth="0.5" />
          </pattern>
          <pattern id="hatch-gray" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="2" stroke="rgba(0,0,0,0.18)" strokeWidth="0.35" />
          </pattern>
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.zoom})`}>
          <path d={outside} fillRule="evenodd" fill="rgba(243,243,241,0.92)" />
          {showGuides && (
            <>
              {dl.hidden.map((d, i) => (
                <path key={`h${i}`} d={d} fill="url(#hatch-gray)" stroke="none" />
              ))}
              {dl.glue.map((d, i) => (
                <path key={`g${i}`} d={d} fill="url(#hatch)" stroke="rgba(47,111,237,0.6)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
              {dl.bleed.map((d, i) => (
                <path key={`b${i}`} d={d} fill="none" stroke="#d6336c" strokeWidth={0.8} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
              ))}
              {dl.safe.map((d, i) => (
                <path key={`s${i}`} d={d} fill="none" stroke="#2c9a5a" strokeWidth={0.9} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
              ))}
              {dl.fold.map((d, i) => (
                <path key={`f${i}`} d={d} fill="none" stroke="#2f6fed" strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
              ))}
            </>
          )}
          {dl.cut.map((d, i) => (
            <path key={`c${i}`} d={d} fill="none" stroke="#1c1e21" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
          ))}
          {showGuides &&
            dl.labels.map((l, i) => (
              <text
                key={`l${i}`}
                x={l.at[0]}
                y={l.at[1]}
                transform={l.rotate ? `rotate(${l.rotate} ${l.at[0]} ${l.at[1]})` : undefined}
                fontSize={Math.max(2.2, 10 / view.zoom)}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="rgba(28,30,33,0.55)"
                style={{ fontFamily: 'Inter', fontWeight: 500 }}
              >
                {l.text}
              </text>
            ))}
          {showGuides &&
            surface.zones
              .filter((z) => z.rect)
              .map((z) => (
                <text key={z.id} x={z.rect![0] + 2} y={z.rect![1] + Math.max(3, 12 / view.zoom)} fontSize={Math.max(2.2, 10 / view.zoom)} fill="rgba(28,30,33,0.4)" style={{ fontFamily: 'Inter', fontWeight: 600 }}>
                  {z.name}
                </text>
              ))}
        </g>
        {/* направляющие привязки */}
        {guides.x.map((x, i) => (
          <line key={`gx${i}`} x1={toScreen(x, 0).x} x2={toScreen(x, 0).x} y1={0} y2={size.h} stroke="#e8432a" strokeWidth={1} />
        ))}
        {guides.y.map((y, i) => (
          <line key={`gy${i}`} y1={toScreen(0, y).y} y2={toScreen(0, y).y} x1={0} x2={size.w} stroke="#e8432a" strokeWidth={1} />
        ))}
        {/* наведение */}
        {hover && !selection.includes(hover) && (() => {
          const el = elements.find((x) => x.id === hover);
          if (!el) return null;
          const pts = corners(el).map((c) => toScreen(c.x, c.y));
          return <polygon points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--sel)" strokeWidth={1} opacity={0.6} />;
        })()}
        {/* выделение */}
        {selected.map((el) => {
          const pts = corners(el).map((c) => toScreen(c.x, c.y));
          return <polygon key={el.id} points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={el.locked ? '#999' : 'var(--sel)'} strokeWidth={1.2} strokeDasharray={el.locked ? '4 3' : undefined} />;
        })}
      </svg>
      {/* ручки трансформации (HTML для удобного захвата) */}
      {single && !single.locked && !editing && (
        <HandlesLayer el={single} toScreen={toScreen} zoom={view.zoom} />
      )}
      {editing && <TextEditOverlay el={editing} toScreen={toScreen} zoom={view.zoom} />}
      <div className="dieline-legend">
        <span><i style={{ borderColor: '#1c1e21' }} />Рез</span>
        <span><i style={{ borderColor: '#2f6fed', borderStyle: 'dashed' }} />Сгиб</span>
        <span><i style={{ borderColor: '#d6336c', borderStyle: 'dashed' }} />Вылет</span>
        <span><i style={{ borderColor: '#2c9a5a', borderStyle: 'dashed' }} />Безопасная зона</span>
        <span><i className="hatch" />Склейка</span>
        <span className="muted">Демонстрационная развёртка — не производственный файл</span>
      </div>
      <div className="dieline-zoom">
        <button className="btn btn-sm btn-ghost" onClick={() => setView((v) => zoomAt(v, size, 1 / 1.25))} aria-label="Уменьшить">−</button>
        <button className="btn btn-sm btn-ghost mono" onClick={fit} title="Вписать">{Math.round((view.zoom / 3.78) * 100)}%</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setView((v) => zoomAt(v, size, 1.25))} aria-label="Увеличить">+</button>
      </div>
    </div>
  );
}

function zoomAt(v: { zoom: number; x: number; y: number }, size: { w: number; h: number }, k: number) {
  const zoom = Math.min(40, Math.max(0.2, v.zoom * k));
  const kk = zoom / v.zoom;
  const mx = size.w / 2;
  const my = size.h / 2;
  return { zoom, x: mx - (mx - v.x) * kk, y: my - (my - v.y) * kk };
}

export function normAngle(a: number) {
  let x = ((a + 180) % 360 + 360) % 360 - 180;
  if (Object.is(x, -0)) x = 0;
  return x;
}

function HandlesLayer({ el, toScreen, zoom }: { el: DesignElement; toScreen: (x: number, y: number) => { x: number; y: number }; zoom: number }) {
  const a = (el.rotation * Math.PI) / 180;
  const pt = (lx: number, ly: number) => toScreen(el.x + lx * Math.cos(a) - ly * Math.sin(a), el.y + lx * Math.sin(a) + ly * Math.cos(a));
  const showEdges = el.type !== 'text' && el.type !== 'qr';
  const rot = pt(0, -el.h / 2 - 22 / zoom);
  const top = pt(0, -el.h / 2);
  return (
    <>
      <svg className="handles-svg">
        <line x1={top.x} y1={top.y} x2={rot.x} y2={rot.y} stroke="var(--sel)" strokeWidth={1} />
      </svg>
      {HANDLES.filter((h) => showEdges || (h.sx !== 0 && h.sy !== 0)).map((h) => {
        const p = pt((h.sx * el.w) / 2, (h.sy * el.h) / 2);
        return <div key={h.id} data-handle={h.id} className={`handle h-${h.id}`} style={{ left: p.x, top: p.y, transform: `translate(-50%,-50%) rotate(${el.rotation}deg)` }} />;
      })}
      <div data-handle="rot" className="handle rot" style={{ left: rot.x, top: rot.y }} title="Поворот (Shift — шаг 15°)" />
    </>
  );
}

function TextEditOverlay({ el, toScreen, zoom }: { el: TextElement; toScreen: (x: number, y: number) => { x: number; y: number }; zoom: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const c = toScreen(el.x, el.y);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = () => {
    const st = useEditor.getState();
    st.endTransient();
    st.setUI({ editingTextId: null });
  };
  const px = el.fontSize * zoom;
  return (
    <textarea
      ref={ref}
      className="text-edit"
      value={el.text}
      spellCheck={false}
      onChange={(e) => useEditor.getState().updateElement(el.id, { text: e.target.value }, { history: false })}
      onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) finish();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        left: c.x,
        top: c.y,
        width: Math.max(40, el.w * zoom + px),
        height: el.h * zoom + 4,
        transform: `translate(-50%,-50%) rotate(${el.rotation}deg)`,
        font: fontString(el, px),
        lineHeight: `${el.lineHeight * px}px`,
        letterSpacing: `${el.letterSpacing * px}px`,
        textAlign: el.align,
        textTransform: el.uppercase ? 'uppercase' : undefined,
        paddingTop: px * 0.06,
      }}
    />
  );
}
