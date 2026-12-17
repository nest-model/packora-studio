// ---------------------------------------------------------------------------
// Метаданные моделей (генерируются скриптами Blender: models/<id>.json)
// ---------------------------------------------------------------------------
export type MaterialRole =
  | 'print'
  | 'inside'
  | 'lid'
  | 'corrugated'
  | 'corrugatedEdge'
  | 'handle'
  | 'board'
  | 'boardEdge'
  | 'film'
  | 'zip'
  | 'seal';

export interface DielineLabel {
  text: string;
  at: [number, number];
  rotate?: number;
}

export interface Dieline {
  cut: string[];
  bleed: string[];
  fold: string[];
  safe: string[];
  glue: string[];
  hidden: string[];
  labels: DielineLabel[];
}

export interface Zone {
  id: string;
  name: string;
  center: [number, number];
  rotation: number;
  /** прямоугольник панели [x, y, w, h] в мм (для плоских развёрток) */
  rect?: [number, number, number, number];
}

export interface ConeWrap {
  type: 'cone';
  cx: number;
  cy: number;
  k: number;
  rho0: number;
  rho1: number;
  phi0: number;
  phi1: number;
}

export interface SurfaceMeta {
  id: string;
  name: string;
  material: string;
  part?: string;
  canvas: { width: number; height: number };
  tileMM: number;
  defaultPaper?: PaperType;
  wrap?: ConeWrap | { type: 'flat' };
  dieline: Dieline;
  zones: Zone[];
}

export interface PartMeta {
  node: string;
  label: string;
  default: boolean;
  removeOffset?: [number, number, number];
  removeTilt?: number;
}

export interface Joint {
  node: string;
  /** ось вращения в локальных координатах узла glTF */
  axis: 'x' | 'y' | 'z';
  openAngle: number;
  closedAngle?: number;
  /** задержка в долях анимации (для последовательного раскрытия клапанов) */
  delay?: number;
}

export interface ModelMeta {
  id: string;
  name: string;
  category: string[];
  units: 'mm';
  dimensions: Record<string, number>;
  note?: string;
  stats?: { vertices: number; faces: number };
  materials: Record<string, { role: MaterialRole; surface?: string }>;
  parts?: Record<string, PartMeta>;
  surfaces: SurfaceMeta[];
  camera: { target: [number, number, number]; distance: number; fov: number };
  open?: { label?: string; joints: Joint[]; defaultOpen?: boolean };
  ready?: boolean;
}

// ---------------------------------------------------------------------------
// Проект пользователя
// ---------------------------------------------------------------------------
export type PaperType = 'white' | 'kraft' | 'color';
export type Finish = 'matte' | 'soft' | 'gloss';

interface ElementBase {
  id: string;
  name: string;
  /** центр элемента, мм в координатах холста поверхности */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  locked?: boolean;
  hidden?: boolean;
  flipX?: boolean;
  flipY?: boolean;
}

export interface TextElement extends ElementBase {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number; // мм (высота кегля)
  fontWeight: number;
  italic: boolean;
  underline?: boolean;
  uppercase?: boolean;
  color: string;
  letterSpacing: number; // в долях кегля (em)
  lineHeight: number;
  align: 'left' | 'center' | 'right';
}

export interface ImageElement extends ElementBase {
  type: 'image';
  assetId: string;
  /** обрезка в долях исходного изображения */
  crop: { x: number; y: number; w: number; h: number };
  keepAspect: boolean;
  tint?: string | null;
}

export type ShapeKind = 'rect' | 'ellipse' | 'triangle' | 'star' | 'line' | 'polygon' | 'arc-badge';

export interface ShapeElement extends ElementBase {
  type: 'shape';
  shape: ShapeKind;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  radius: number;
  sides?: number;
}

export interface QrElement extends ElementBase {
  type: 'qr';
  value: string;
  fg: string;
  bg: string | null;
}

export interface PatternElement extends ElementBase {
  type: 'pattern';
  pattern: string;
  color1: string;
  color2: string;
  scale: number; // мм на ячейку
}

export interface GroupElement extends ElementBase {
  type: 'group';
  children: DesignElement[];
  /** исходный размер группы: дети масштабируются как w/baseW, h/baseH */
  baseW: number;
  baseH: number;
}

export type DesignElement = TextElement | ImageElement | ShapeElement | QrElement | PatternElement | GroupElement;

export interface SurfaceDesign {
  background: string | null;
  elements: DesignElement[];
}

export interface ProjectConfig {
  paper: PaperType;
  paperColor: string;
  finish: Finish;
  lidColor: string;
  insideColor: string;
  inkMode: 'normal' | 'multiply';
  parts: Record<string, boolean>;
  open: boolean;
  sizeId: string;
  /** бумага по поверхностям (если отличается от основной) */
  surfacePaper?: Record<string, PaperType>;
}

export interface SceneConfig {
  lighting: string;
  background: string;
  showShadow: boolean;
}

export interface Project {
  id: string;
  name: string;
  modelId: string;
  createdAt: number;
  updatedAt: number;
  version: 1;
  config: ProjectConfig;
  surfaces: Record<string, SurfaceDesign>;
  scene: SceneConfig;
  thumbnail?: string;
  brandId?: string;
}

/** Ассет пользователя (изображение), хранится в IndexedDB отдельно от проекта */
export interface StoredAsset {
  id: string;
  name: string;
  type: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: number;
}
