// Живое 3D-превью упаковки (каталог, главная, Brand Studio).
import { Suspense, useEffect, useMemo, useState } from 'react';
import type { ModelMeta, Project, ProjectConfig } from '../lib/types';
import { loadMeta } from '../lib/models';
import { defaultConfig } from '../lib/project';
import { PackageModel } from '../three/PackageModel';
import { AutoRotateTicker, CameraRig, Lighting, StudioCanvas, lightingById } from '../three/Stage';
import { useSurfaceTextures } from '../three/useSurfaceTextures';
import { loadPaperImages } from '../lib/design/paper';

interface Props {
  modelId: string;
  config?: Partial<ProjectConfig>;
  surfaces?: Project['surfaces'];
  lighting?: string;
  autoRotate?: boolean;
  view?: string;
  className?: string;
  maxTex?: number;
  interactive?: boolean;
}

export function ModelPreview({ modelId, config, surfaces, lighting = 'soft', autoRotate = true, view, className, maxTex = 1024, interactive = true }: Props) {
  const [meta, setMeta] = useState<ModelMeta | null>(null);
  useEffect(() => {
    loadPaperImages();
    let ok = true;
    void loadMeta(modelId).then((m) => ok && setMeta(m));
    return () => {
      ok = false;
    };
  }, [modelId]);
  const fullConfig = useMemo(() => (meta ? { ...defaultConfig(meta), ...config } : null), [meta, config]);
  const design = useMemo(() => {
    if (!meta) return null;
    const s: Project['surfaces'] = {};
    for (const x of meta.surfaces) s[x.id] = surfaces?.[x.id] ?? { background: null, elements: [] };
    return s;
  }, [meta, surfaces]);
  const textures = useSurfaceTextures(meta, fullConfig && design ? { config: fullConfig, surfaces: design } : null, maxTex);
  const req = useMemo(() => (view ? { view, n: 1 } : null), [view]);
  return (
    <div className={`model-preview ${className ?? ''}`} style={{ pointerEvents: interactive ? undefined : 'none' }}>
      {meta && fullConfig && (
        <StudioCanvas fov={meta.camera.fov}>
          <Lighting preset={lightingById(lighting)} radius={meta.camera.distance} />
          <CameraRig target={meta.camera.target} distance={meta.camera.distance} request={req} autoRotate={autoRotate} />
          <AutoRotateTicker active={autoRotate} />
          <Suspense fallback={null}>
            <PackageModel meta={meta} config={fullConfig} textures={textures} />
          </Suspense>
        </StudioCanvas>
      )}
    </div>
  );
}
