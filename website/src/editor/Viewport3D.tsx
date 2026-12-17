// 3D-рабочая область редактора: модель с живыми текстурами, выбор поверхности,
// перетаскивание элементов прямо по поверхности упаковки (через UV попадания).
import { Suspense, useEffect, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  Box,
  Expand,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  PackageOpen,
  Package,
  Camera,
} from 'lucide-react';
import type { ModelMeta } from '../lib/types';
import { useEditor } from '../state/editor';
import { PackageModel, type SurfacePointerEvent } from '../three/PackageModel';
import { AutoRotateTicker, CameraRig, Invalidate, Lighting, StudioCanvas, VIEWS, lightingById } from '../three/Stage';
import { hitTest } from '../lib/design/render';
import { uprightRotation } from '../lib/design/wrap';
import { normAngle } from './DielineEditor';

export interface GLHandle {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
}

function EditorModel({ meta, textures, onReady }: { meta: ModelMeta; textures: Record<string, THREE.Texture>; onReady: () => void }) {
  const config = useEditor((s) => s.project!.config);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const drag = useRef<{ id: string; surfaceId: string; dx: number; dy: number; origRot: number; origX: number; origY: number; moved: boolean } | null>(null);

  useEffect(() => {
    const up = () => {
      if (drag.current) {
        if (drag.current.moved) useEditor.getState().endTransient();
        drag.current = null;
        if (controls) controls.enabled = true;
        document.body.style.cursor = '';
      }
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [controls]);

  const onDown = (h: SurfacePointerEvent) => {
    const st = useEditor.getState();
    if (h.event.button !== 0) return;
    const surface = meta.surfaces.find((s) => s.id === h.surfaceId)!;
    if (st.surfaceId !== h.surfaceId) st.setUI({ surfaceId: h.surfaceId });
    if (st.placing) {
      const el = structuredClone(st.placing);
      el.x = h.x;
      el.y = h.y;
      const up = uprightRotation(surface, h.x, h.y);
      if (up !== null) el.rotation = up;
      st.setUI({ placing: null });
      st.addElement(el);
      return;
    }
    const list = st.project!.surfaces[h.surfaceId].elements;
    const hit = hitTest(list, h.x, h.y, true);
    if (!hit) {
      st.select([]);
      return;
    }
    st.select([hit.id]);
    if (hit.locked) return;
    drag.current = { id: hit.id, surfaceId: h.surfaceId, dx: hit.x - h.x, dy: hit.y - h.y, origRot: hit.rotation, origX: hit.x, origY: hit.y, moved: false };
    if (controls) controls.enabled = false;
    document.body.style.cursor = 'grabbing';
  };

  const onMove = (h: SurfacePointerEvent) => {
    const d = drag.current;
    if (!d) {
      return;
    }
    if (h.surfaceId !== d.surfaceId) return;
    const st = useEditor.getState();
    if (!d.moved) {
      d.moved = true;
      st.beginTransient();
    }
    const surface = meta.surfaces.find((s) => s.id === d.surfaceId)!;
    const x = h.x + d.dx;
    const y = h.y + d.dy;
    const patch: { x: number; y: number; rotation?: number } = { x, y };
    const up0 = uprightRotation(surface, d.origX, d.origY);
    const up = uprightRotation(surface, x, y);
    if (up !== null && up0 !== null && Math.abs(normAngle(d.origRot - up0)) < 0.5) patch.rotation = up;
    st.updateElement(d.id, patch, { history: false });
  };

  return <PackageModel meta={meta} config={config} textures={textures} onSurfacePointerDown={onDown} onSurfacePointerMove={onMove} onReady={onReady} />;
}

export function Viewport3D({ meta, textures, onGL, version }: { meta: ModelMeta; textures: Record<string, THREE.Texture>; onGL?: (h: GLHandle) => void; version: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const autoRotate = useEditor((s) => s.autoRotate);
  const cameraRequest = useEditor((s) => s.cameraRequest);
  const scene = useEditor((s) => s.project!.scene);
  const config = useEditor((s) => s.project!.config);
  const placing = useEditor((s) => s.placing);
  const setUI = useEditor((s) => s.setUI);
  const [fs, setFs] = useState(false);
  const [ready, setReady] = useState(false);
  const preset = lightingById(scene.lighting);

  useEffect(() => {
    const h = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);

  const toggleFs = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrap.current?.requestFullscreen?.();
  };

  const t = meta.camera.target;
  const radius = meta.camera.distance;
  const canOpen = !!meta.open?.joints.length;
  const lidPart = Object.entries(meta.parts ?? {}).find(([, p]) => p.removeOffset);

  return (
    <div ref={wrap} className={`viewport ${placing ? 'placing' : ''}`} data-testid="viewport-3d">
      <StudioCanvas fov={meta.camera.fov} glRef={onGL}>
        <Lighting preset={preset} radius={radius} shadow={scene.showShadow} />
        <CameraRig target={t} distance={radius} request={cameraRequest} autoRotate={autoRotate} />
        <AutoRotateTicker active={autoRotate} />
        <Invalidate version={version} />
        <Suspense fallback={null}>
          <EditorModel meta={meta} textures={textures} onReady={() => setReady(true)} />
        </Suspense>
      </StudioCanvas>

      {!ready && (
        <div className="vp-loading">
          <div className="loader-pill">
            <div className="spinner" />
            <span>Загрузка 3D-модели…</span>
          </div>
        </div>
      )}
      {placing && (
        <div className="placing-hint">
          Щёлкните по поверхности упаковки, чтобы разместить «{placing.name}»
          <button className="btn btn-sm" onClick={() => setUI({ placing: null })}>
            Отмена
          </button>
        </div>
      )}

      <div className="view-toolbar" role="toolbar" aria-label="Управление видом">
        <div className="seg">
          {VIEWS.map((v) => (
            <button key={v.id} onClick={() => useEditor.getState().requestView(v.id)} title={`Ракурс: ${v.label}`}>
              {v.label}
            </button>
          ))}
        </div>
        <span className="vt-sep" />
        <button className="icon-btn" aria-pressed={autoRotate} onClick={() => setUI({ autoRotate: !autoRotate })} title="Автовращение">
          {autoRotate ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button className="icon-btn" onClick={() => useEditor.getState().requestView('iso')} title="Сбросить камеру">
          <RotateCcw size={16} />
        </button>
        {canOpen && (
          <button
            className="icon-btn"
            aria-pressed={config.open}
            onClick={() => useEditor.getState().setConfig({ open: !config.open })}
            title={config.open ? 'Закрыть упаковку' : 'Открыть упаковку'}
            data-testid="toggle-open"
          >
            {config.open ? <PackageOpen size={16} /> : <Package size={16} />}
          </button>
        )}
        {lidPart && (
          <button
            className="icon-btn"
            aria-pressed={!config.parts[lidPart[0]]}
            onClick={() => useEditor.getState().setConfig({ parts: { ...config.parts, [lidPart[0]]: !config.parts[lidPart[0]] } })}
            title={config.parts[lidPart[0]] ? 'Снять крышку' : 'Надеть крышку'}
            data-testid="toggle-lid"
          >
            <Box size={16} />
          </button>
        )}
        <button className="icon-btn" onClick={toggleFs} title="Полноэкранный режим">
          {fs ? <Minimize size={16} /> : <Expand size={16} />}
        </button>
      </div>
      <div className="viewport-hint">
        <Camera size={12} /> ЛКМ — вращение · ПКМ — перемещение · колесо — масштаб · перетащите элемент по упаковке
      </div>
    </div>
  );
}
