// Студийная сцена: освещение, окружение, контактные тени, управление камерой.
// Окружение строится из Lightformer прямо в браузере — внешние HDRI не нужны.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { QUALITY, useSettings } from '../state/settings';

export interface LightingPreset {
  id: string;
  name: string;
  background: string;
  key: { color: string; intensity: number; position: [number, number, number] };
  ambient: number;
  env: 'soft' | 'warm' | 'dark' | 'spot' | 'catalog';
  envIntensity: number;
  shadow: number;
  exposure: number;
}

export const LIGHTING: LightingPreset[] = [
  { id: 'soft', name: 'Мягкая белая студия', background: '#ecebe7', key: { color: '#ffffff', intensity: 2.2, position: [-2, 4, 3] }, ambient: 0.2, env: 'soft', envIntensity: 1.45, shadow: 0.42, exposure: 1.3 },
  { id: 'warm', name: 'Тёплый дневной свет', background: '#eee6da', key: { color: '#ffe6c7', intensity: 2.8, position: [3, 3, 2] }, ambient: 0.15, env: 'warm', envIntensity: 1.25, shadow: 0.5, exposure: 1 },
  { id: 'dark', name: 'Тёмная студия', background: '#1b1c1e', key: { color: '#ffffff', intensity: 1.6, position: [-3, 3, 2] }, ambient: 0.02, env: 'dark', envIntensity: 0.8, shadow: 0.75, exposure: 1.05 },
  { id: 'spot', name: 'Направленный предметный свет', background: '#d8d6d1', key: { color: '#fff8ef', intensity: 3.6, position: [-4, 2.5, 1.5] }, ambient: 0.04, env: 'spot', envIntensity: 0.55, shadow: 0.62, exposure: 1 },
  { id: 'catalog', name: 'Нейтральное каталожное', background: '#f3f3f1', key: { color: '#ffffff', intensity: 1.2, position: [0, 5, 3] }, ambient: 0.3, env: 'catalog', envIntensity: 1.6, shadow: 0.3, exposure: 1.1 },
];

export const lightingById = (id: string) => LIGHTING.find((l) => l.id === id) ?? LIGHTING[0];

function EnvLights({ kind }: { kind: LightingPreset['env'] }) {
  switch (kind) {
    case 'warm':
      return (
        <>
          <Lightformer form="rect" intensity={3} color="#ffe2bf" position={[4, 3, 2]} scale={[4, 3, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={0.8} color="#cfe0ff" position={[-4, 2, -1]} scale={[3, 3, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={1.2} color="#fff6ea" position={[0, 5, 0]} scale={[5, 5, 1]} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={0.6} color="#f3e7d8" position={[0, 1, -5]} scale={[10, 3, 1]} />
        </>
      );
    case 'dark':
      return (
        <>
          <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[-3, 2, 2]} scale={[1.2, 4, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={1.6} color="#ffffff" position={[3, 2, -2]} scale={[0.6, 4, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={0.4} color="#ffffff" position={[0, 5, 0]} scale={[3, 3, 1]} rotation-x={Math.PI / 2} />
        </>
      );
    case 'spot':
      return (
        <>
          <Lightformer form="rect" intensity={4} color="#fff6ea" position={[-4, 2, 1]} scale={[1.5, 2, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={0.5} color="#ffffff" position={[3, 1, 3]} scale={[3, 3, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={0.5} color="#ffffff" position={[0, 5, 0]} scale={[4, 4, 1]} rotation-x={Math.PI / 2} />
        </>
      );
    case 'catalog':
      return (
        <>
          <Lightformer form="rect" intensity={1.6} position={[0, 5, 0]} scale={[8, 8, 1]} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={1.1} position={[-4, 1.5, 2]} scale={[4, 4, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={1.1} position={[4, 1.5, 2]} scale={[4, 4, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={0.8} position={[0, 1.5, -4]} scale={[8, 4, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={0.8} position={[0, 1.5, 4]} scale={[8, 4, 1]} target={[0, 0, 0]} />
        </>
      );
    default:
      return (
        <>
          <Lightformer form="rect" intensity={2.4} position={[-3, 3, 3]} scale={[3, 3, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={1.0} position={[4, 2, 1]} scale={[3, 4, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={1.4} position={[1, 3, -4]} scale={[2, 4, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={1.0} position={[0, 6, 0]} scale={[6, 6, 1]} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={0.35} color="#f0efe9" position={[0, -2, 0]} scale={[8, 8, 1]} rotation-x={-Math.PI / 2} />
        </>
      );
  }
}

export function Lighting({ preset, transparent, radius = 0.4, shadow = true }: { preset: LightingPreset; transparent?: boolean; radius?: number; shadow?: boolean }) {
  const q = QUALITY[useSettings((s) => s.quality)];
  const { scene, gl } = useThree();
  useEffect(() => {
    scene.background = transparent ? null : new THREE.Color(preset.background);
    gl.toneMappingExposure = preset.exposure;
  }, [scene, gl, preset, transparent]);
  return (
    <>
      <ambientLight intensity={preset.ambient} />
      <directionalLight
        color={preset.key.color}
        intensity={preset.key.intensity}
        position={preset.key.position.map((v) => v * radius) as [number, number, number]}
        castShadow={shadow && q.shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.0025}
        shadow-radius={10}
        shadow-blurSamples={20}
        shadow-camera-left={-radius * 1.4}
        shadow-camera-right={radius * 1.4}
        shadow-camera-top={radius * 1.4}
        shadow-camera-bottom={-radius * 1.4}
        shadow-camera-near={radius * 0.5}
        shadow-camera-far={radius * 12}
      />
      <Environment resolution={q.envRes} frames={1} environmentIntensity={preset.envIntensity}>
        <EnvLights kind={preset.env} />
      </Environment>
      {shadow && q.shadows && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.0002, 0]} receiveShadow>
          <planeGeometry args={[radius * 8, radius * 8]} />
          <shadowMaterial transparent opacity={preset.shadow * 0.38} color="#1a1410" />
        </mesh>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Камера
// ---------------------------------------------------------------------------
export const VIEWS: { id: string; label: string; az: number; el: number }[] = [
  { id: 'front', label: 'Спереди', az: 0, el: 8 },
  { id: 'back', label: 'Сзади', az: 180, el: 8 },
  { id: 'left', label: 'Слева', az: -90, el: 8 },
  { id: 'right', label: 'Справа', az: 90, el: 8 },
  { id: 'top', label: 'Сверху', az: 0, el: 82 },
  { id: 'iso', label: '3/4', az: -35, el: 22 },
];

export function CameraRig({ target, distance, request, autoRotate, minDistance, maxDistance }: {
  target: [number, number, number];
  distance: number;
  request: { view: string; n: number } | null;
  autoRotate: boolean;
  minDistance?: number;
  maxDistance?: number;
}) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, invalidate } = useThree();
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  // в узком окне отодвигаем камеру, чтобы модель целиком помещалась по ширине
  distance = distance * Math.max(1, Math.pow(1 / aspect, 0.85));
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; t: number; tf: THREE.Vector3; tt: THREE.Vector3 } | null>(null);
  const tgt = new THREE.Vector3(...target);

  const goto = (view: string, instant = false) => {
    const v = VIEWS.find((x) => x.id === view) ?? VIEWS[5];
    const az = THREE.MathUtils.degToRad(v.az);
    const el = THREE.MathUtils.degToRad(v.el);
    const to = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(distance).add(tgt);
    if (instant) {
      camera.position.copy(to);
      controls.current?.target.copy(tgt);
      controls.current?.update();
    } else {
      anim.current = { from: camera.position.clone(), to, t: 0, tf: controls.current?.target.clone() ?? tgt.clone(), tt: tgt.clone() };
    }
    invalidate();
  };

  useEffect(() => {
    goto('iso', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.round(distance * 1000), target[0], target[1], target[2]]);

  useEffect(() => {
    if (request) goto(request.view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.n]);

  useFrame((_, dt) => {
    const a = anim.current;
    if (a && controls.current) {
      a.t = Math.min(1, a.t + dt * 2.2);
      const k = 1 - Math.pow(1 - a.t, 3);
      // интерполяция по сфере вокруг цели — камера не проходит сквозь модель
      const fromDir = a.from.clone().sub(a.tf);
      const toDir = a.to.clone().sub(a.tt);
      const len = THREE.MathUtils.lerp(fromDir.length(), toDir.length(), k);
      const dir = fromDir.normalize().lerp(toDir.normalize(), k).normalize();
      const t = a.tf.clone().lerp(a.tt, k);
      camera.position.copy(t.clone().add(dir.multiplyScalar(len)));
      controls.current.target.copy(t);
      controls.current.update();
      if (a.t >= 1) anim.current = null;
      invalidate();
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      autoRotate={autoRotate}
      autoRotateSpeed={1.4}
      minDistance={minDistance ?? distance * 0.35}
      maxDistance={maxDistance ?? distance * 3}
      maxPolarAngle={Math.PI * 0.9}
      target={target}
    />
  );
}

/** Поддерживает непрерывный рендер, пока включено автовращение */
export function AutoRotateTicker({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useFrame(() => {
    if (active) invalidate();
  });
  return null;
}

// ---------------------------------------------------------------------------
// WebGL: проверка и обработка ошибок
// ---------------------------------------------------------------------------
export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export class GLErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        this.props.fallback ?? (
          <div className="gl-error">
            <strong>Не удалось отобразить 3D-сцену</strong>
            <span>{this.state.error.message}</span>
            <button className="btn btn-sm" onClick={() => this.setState({ error: null })}>
              Повторить
            </button>
          </div>
        )
      );
    return this.props.children;
  }
}

export function StudioCanvas({ children, fov = 30, className, frameloop = 'demand', transparent, glRef }: {
  children: ReactNode;
  fov?: number;
  className?: string;
  frameloop?: 'demand' | 'always';
  transparent?: boolean;
  glRef?: (s: { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera }) => void;
}) {
  const quality = QUALITY[useSettings((s) => s.quality)];
  const [lost, setLost] = useState(false);
  if (!webglAvailable())
    return (
      <div className="gl-error">
        <strong>WebGL недоступен</strong>
        <span>Включите аппаратное ускорение в настройках браузера или откройте сайт в Chrome, Edge, Firefox или Safari.</span>
      </div>
    );
  return (
    <GLErrorBoundary>
      <Canvas
        className={className}
        frameloop={frameloop}
        dpr={[1, Math.min(quality.dpr, window.devicePixelRatio || 1)]}
        shadows="percentage"
        camera={{ fov, near: 0.005, far: 50, position: [0.3, 0.2, 0.4] }}
        gl={{ antialias: true, alpha: !!transparent, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        onCreated={(s) => {
          if (import.meta.env.DEV) (window as unknown as { __pkR3F: unknown }).__pkR3F = s;
          s.gl.toneMapping = THREE.NeutralToneMapping;
          s.gl.outputColorSpace = THREE.SRGBColorSpace;
          s.gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setLost(true);
          });
          s.gl.domElement.addEventListener('webglcontextrestored', () => setLost(false));
          glRef?.({ gl: s.gl, scene: s.scene, camera: s.camera });
        }}
      >
        {children}
      </Canvas>
      {lost && (
        <div className="gl-error overlay">
          <strong>Графический контекст потерян</strong>
          <span>Браузер освободил ресурсы видеокарты. Сцена будет восстановлена автоматически.</span>
        </div>
      )}
    </GLErrorBoundary>
  );
}

/** Перерисовать кадр при изменении внешних данных (текстуры дизайна и т. п.) */
export function Invalidate({ version }: { version: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [version, invalidate]);
  return null;
}
