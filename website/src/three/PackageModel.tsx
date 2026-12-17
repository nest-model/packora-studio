// 3D-упаковка: загрузка GLB, назначение материалов по ролям, печать по UV,
// анимация крышек/клапанов по реальным линиям сгиба, съёмные детали.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { ModelMeta, ProjectConfig } from '../lib/types';
import { modelUrl, CATALOG } from '../lib/models';
import { disposeMaterial, makeMaterial } from './materials';

export interface SurfacePointerEvent {
  surfaceId: string;
  /** точка на холсте, мм */
  x: number;
  y: number;
  event: ThreeEvent<PointerEvent>;
}

interface Props {
  meta: ModelMeta;
  config: ProjectConfig;
  textures: Record<string, THREE.Texture>;
  onSurfacePointerDown?: (e: SurfacePointerEvent) => void;
  onSurfacePointerMove?: (e: SurfacePointerEvent) => void;
  onMissed?: () => void;
  castShadow?: boolean;
  /** мгновенно применить состояние (без анимации) — для экспорта/превью */
  instant?: boolean;
  /** внешнее управление раскрытием 0..1 (Motion Studio) */
  openProgress?: number;
  highlightSurface?: string | null;
  /** контактное затемнение под основанием */
  contactShadow?: boolean;
  onReady?: () => void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function PackageModel({ meta, config, textures, onSurfacePointerDown, onSurfacePointerMove, onMissed, castShadow = true, instant, openProgress, contactShadow = true, onReady }: Props) {
  const gltf = useGLTF(modelUrl(meta.id), false, true);
  const invalidate = useThree((s) => s.invalidate);

  // Каждый экземпляр — собственный клон сцены (несколько упаковок в Photo Studio)
  const scene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  // Контактное затемнение (мягкое пятно под основанием модели)
  const blob = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const round = "topDiameter" in meta.dimensions;
    const mat = new THREE.MeshBasicMaterial({ alphaMap: blobTexture(round), transparent: true, depthWrite: false, color: "#000000", opacity: 0.62, toneMapped: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((box.min.x + box.max.x) / 2, 0.0004, (box.min.z + box.max.z) / 2);
    const k = round ? 0.82 : 1.08;
    m.scale.set(size.x * k, size.z * k, 1);
    m.renderOrder = -1;
    m.raycast = () => {};
    return m;
  }, [scene, meta]);
  useEffect(() => () => {
    blob.geometry.dispose();
    (blob.material as THREE.Material).dispose();
  }, [blob]);
  useEffect(() => {
    onReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  // Материалы по ролям
  const film = meta.id === 'doypack';
  const materials = useMemo(() => {
    const out = new Map<string, THREE.Material>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as THREE.Material;
      const name = src.name;
      if (!out.has(name)) {
        const info = meta.materials[name];
        const surface = info?.surface ? meta.surfaces.find((s) => s.id === info.surface) : undefined;
        out.set(
          name,
          info
            ? makeMaterial(info.role, { config, surface, map: surface ? textures[surface.id] : null, film }, src)
            : src,
        );
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, meta, config.paper, config.finish, config.lidColor, config.insideColor, config.paperColor, config.surfacePaper, textures, film]);

  useEffect(() => {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.userData.srcMaterialName ?? (mesh.material as THREE.Material).name;
      mesh.userData.srcMaterialName = src;
      const m = materials.get(src);
      if (m) mesh.material = m;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      const info = meta.materials[src];
      mesh.userData.surfaceId = info?.role === 'print' ? info.surface : undefined;
    });
    invalidate();
    return () => {
      materials.forEach((m) => {
        if (!meta.materials[m.name]) return;
        disposeMaterial(m);
      });
    };
  }, [scene, materials, meta, castShadow, invalidate]);

  // Узлы шарниров и деталей
  const joints = useMemo(() => {
    return (meta.open?.joints ?? [])
      .map((j) => {
        const node = scene.getObjectByName(j.node);
        if (!node) return null;
        return { j, node, base: node.quaternion.clone() };
      })
      .filter(Boolean) as { j: NonNullable<ModelMeta['open']>['joints'][number]; node: THREE.Object3D; base: THREE.Quaternion }[];
  }, [scene, meta]);

  const parts = useMemo(() => {
    return Object.entries(meta.parts ?? {}).map(([key, p]) => {
      const node = scene.getObjectByName(p.node);
      return { key, p, node, basePos: node?.position.clone(), baseRot: node?.rotation.clone() };
    });
  }, [scene, meta]);

  const anim = useRef({ open: config.open ? 1 : 0, parts: {} as Record<string, number> });
  const size = CATALOG[meta.id]?.sizes.find((s) => s.id === config.sizeId);
  const scale = size?.scale ?? 1;

  const apply = () => {
    const a = anim.current;
    const t = openProgress ?? a.open;
    for (const { j, node, base } of joints) {
      const d = j.delay ?? 0;
      const local = ease(Math.min(1, Math.max(0, (t - d) / (1 - d))));
      const ang = THREE.MathUtils.degToRad((j.closedAngle ?? 0) + (j.openAngle - (j.closedAngle ?? 0)) * local);
      const axis = new THREE.Vector3(j.axis === 'x' ? 1 : 0, j.axis === 'y' ? 1 : 0, j.axis === 'z' ? 1 : 0);
      node.quaternion.copy(base).multiply(new THREE.Quaternion().setFromAxisAngle(axis, ang));
    }
    for (const { key, p, node, basePos, baseRot } of parts) {
      if (!node || !basePos || !baseRot) continue;
      const v = a.parts[key] ?? (config.parts[key] ? 1 : 0);
      if (p.removeOffset) {
        // снимаемая деталь (крышка): уходит вверх и в сторону
        const k = ease(1 - v);
        node.position.set(basePos.x + p.removeOffset[0] * k, basePos.y + p.removeOffset[1] * k, basePos.z + p.removeOffset[2] * k);
        node.rotation.set(baseRot.x + THREE.MathUtils.degToRad(p.removeTilt ?? 0) * k, baseRot.y, baseRot.z);
        node.visible = v > 0.02;
      } else {
        node.visible = v > 0.5;
      }
    }
  };

  useEffect(() => {
    if (instant) {
      anim.current.open = config.open ? 1 : 0;
      for (const k of Object.keys(meta.parts ?? {})) anim.current.parts[k] = config.parts[k] ? 1 : 0;
    }
    apply();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.open, config.parts, instant, openProgress, joints, parts]);

  useFrame((_, dt) => {
    const a = anim.current;
    let moving = false;
    const step = Math.min(dt, 0.05) * 1.6;
    const targetOpen = config.open ? 1 : 0;
    if (openProgress === undefined && Math.abs(a.open - targetOpen) > 1e-3) {
      a.open += Math.sign(targetOpen - a.open) * Math.min(step, Math.abs(targetOpen - a.open));
      moving = true;
    }
    for (const k of Object.keys(meta.parts ?? {})) {
      const target = config.parts[k] ? 1 : 0;
      const cur = a.parts[k] ?? target;
      if (Math.abs(cur - target) > 1e-3) {
        a.parts[k] = cur + Math.sign(target - cur) * Math.min(step * 1.3, Math.abs(target - cur));
        moving = true;
      } else a.parts[k] = target;
    }
    if (moving) {
      apply();
      invalidate();
    }
  });

  const toCanvas = (e: ThreeEvent<PointerEvent>) => {
    const mesh = e.object as THREE.Mesh;
    const sid = mesh.userData.surfaceId as string | undefined;
    if (!sid || !e.uv) return null;
    const s = meta.surfaces.find((x) => x.id === sid);
    if (!s) return null;
    return { surfaceId: sid, x: e.uv.x * s.canvas.width, y: e.uv.y * s.canvas.height, event: e };
  };

  return (
    <group scale={scale}>
      <primitive
        object={scene}
        onPointerDown={
          onSurfacePointerDown
            ? (e: ThreeEvent<PointerEvent>) => {
                const hit = toCanvas(e);
                if (hit) {
                  e.stopPropagation();
                  onSurfacePointerDown(hit);
                }
              }
            : undefined
        }
        onPointerMove={
          onSurfacePointerMove
            ? (e: ThreeEvent<PointerEvent>) => {
                const hit = toCanvas(e);
                if (hit) onSurfacePointerMove(hit);
              }
            : undefined
        }
        onPointerMissed={onMissed}
      />
      {contactShadow && <primitive object={blob} />}
    </group>
  );
}

const blobCache: Record<string, THREE.Texture> = {};
function blobTexture(round: boolean) {
  const key = round ? 'round' : 'rect';
  if (blobCache[key]) return blobCache[key];
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 256, 256);
  // мягкое пятно: несколько вложенных форм с убывающей прозрачностью
  for (let i = 0; i < 28; i++) {
    const t = i / 27;
    const r = 128 * (1 - t * 0.62);
    x.globalAlpha = 0.045;
    x.fillStyle = '#fff';
    x.beginPath();
    if (round) x.ellipse(128, 128, r, r, 0, 0, Math.PI * 2);
    else x.roundRect(128 - r, 128 - r, r * 2, r * 2, r * 0.35);
    x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  // белое на прозрачном → используем как альфу через alphaMap
  blobCache[key] = tex;
  return tex;
}

export function preloadModel(id: string) {
  useGLTF.preload(modelUrl(id), false, true);
}
