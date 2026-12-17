// Состояние редактора: проект, выбор, история изменений (Undo/Redo).
// История хранит снимки проекта; во время перетаскивания изменения идут
// «транзакцией» (beginTransient/endTransient), чтобы один жест = один шаг истории.
import { create } from 'zustand';
import type { DesignElement, GroupElement, ModelMeta, Project, ProjectConfig } from '../lib/types';
import { bounds, measureText } from '../lib/design/render';
import { cloneElement, uid } from '../lib/design/elements';
import { localProjects } from '../lib/storage/db';

export type ViewMode = '3d' | '2d' | 'split';
export type LeftTab = 'models' | 'text' | 'images' | 'logos' | 'shapes' | 'patterns' | 'qr' | 'templates' | 'layers' | 'library';

const HISTORY_LIMIT = 100;

interface EditorState {
  project: Project | null;
  meta: ModelMeta | null;
  surfaceId: string;
  selection: string[];
  mode: ViewMode;
  leftTab: LeftTab;
  leftOpen: boolean;
  rightOpen: boolean;
  past: Project[];
  future: Project[];
  transient: boolean;
  dirty: boolean;
  savedAt: number | null;
  autoRotate: boolean;
  cameraRequest: { view: string; n: number } | null;
  editingTextId: string | null;
  snapping: boolean;
  showGuides: boolean;
  /** режим размещения: следующий клик по модели ставит элемент */
  placing: DesignElement | null;

  load(project: Project, meta: ModelMeta): void;
  update(fn: (p: Project) => void, opts?: { history?: boolean }): void;
  beginTransient(): void;
  endTransient(): void;
  undo(): void;
  redo(): void;
  save(): Promise<void>;
  setUI(patch: Partial<Pick<EditorState, 'mode' | 'leftTab' | 'leftOpen' | 'rightOpen' | 'autoRotate' | 'snapping' | 'showGuides' | 'editingTextId' | 'surfaceId' | 'placing'>>): void;
  requestView(view: string): void;
  select(ids: string[]): void;

  // элементы активной поверхности
  elements(): DesignElement[];
  addElement(el: DesignElement, select?: boolean): void;
  updateElement(id: string, patch: Partial<DesignElement>, opts?: { history?: boolean }): void;
  removeSelected(): void;
  duplicateSelected(): void;
  reorder(dir: 'up' | 'down' | 'top' | 'bottom'): void;
  toggle(id: string, key: 'locked' | 'hidden'): void;
  groupSelected(): void;
  ungroupSelected(): void;
  align(kind: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'): void;
  setConfig(patch: Partial<ProjectConfig>, opts?: { history?: boolean }): void;
}

function surfaceOf(p: Project, sid: string) {
  return p.surfaces[sid];
}

const isNarrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 820px)').matches;

export const useEditor = create<EditorState>((set, get) => ({
  project: null,
  meta: null,
  surfaceId: '',
  selection: [],
  mode: '3d',
  leftTab: 'text',
  // на телефоне панели — выдвижные листы, при открытии они закрыты, чтобы модель была видна
  leftOpen: !isNarrow(),
  rightOpen: !isNarrow(),
  past: [],
  future: [],
  transient: false,
  dirty: false,
  savedAt: null,
  autoRotate: false,
  cameraRequest: null,
  editingTextId: null,
  snapping: true,
  showGuides: true,
  placing: null,

  load(project, meta) {
    // Восстановление размеров текстовых блоков (шрифты могли загрузиться позже)
    for (const s of Object.values(project.surfaces))
      for (const e of s.elements)
        if (e.type === 'text') {
          const m = measureText(e);
          e.w = m.w;
          e.h = m.h;
        }
    set({
      project,
      meta,
      surfaceId: meta.surfaces[0]?.id ?? '',
      selection: [],
      past: [],
      future: [],
      dirty: false,
      savedAt: project.updatedAt,
      editingTextId: null,
      placing: null,
    });
  },

  update(fn, opts = {}) {
    const { project, transient, past } = get();
    if (!project) return;
    const next = structuredClone(project);
    fn(next);
    const history = opts.history !== false && !transient;
    set({
      project: next,
      past: history ? [...past, project].slice(-HISTORY_LIMIT) : past,
      future: history ? [] : get().future,
      dirty: true,
    });
  },

  beginTransient() {
    const { project, past } = get();
    if (!project || get().transient) return;
    set({ transient: true, past: [...past, project].slice(-HISTORY_LIMIT), future: [] });
  },
  endTransient() {
    set({ transient: false });
  },

  undo() {
    const { past, project, future } = get();
    if (!past.length || !project) return;
    const prev = past[past.length - 1];
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], dirty: true, editingTextId: null });
    const ids = new Set(surfaceOf(prev, get().surfaceId)?.elements.map((e) => e.id));
    set({ selection: get().selection.filter((id) => ids.has(id)) });
  },
  redo() {
    const { past, project, future } = get();
    if (!future.length || !project) return;
    const next = future[0];
    set({ project: next, past: [...past, project], future: future.slice(1), dirty: true });
  },

  async save() {
    const { project } = get();
    if (!project) return;
    const p = { ...project, updatedAt: Date.now() };
    await localProjects.put(p);
    set({ project: p, dirty: false, savedAt: p.updatedAt });
  },

  setUI(patch) {
    set(patch as Partial<EditorState>);
    if (patch.surfaceId !== undefined) set({ selection: [], editingTextId: null });
  },
  requestView(view) {
    set({ cameraRequest: { view, n: (get().cameraRequest?.n ?? 0) + 1 } });
  },
  select(ids) {
    set({ selection: ids, editingTextId: ids.includes(get().editingTextId ?? '') ? get().editingTextId : null });
  },

  elements() {
    const { project, surfaceId } = get();
    return project ? surfaceOf(project, surfaceId)?.elements ?? [] : [];
  },

  addElement(el, select = true) {
    const sid = get().surfaceId;
    get().update((p) => {
      surfaceOf(p, sid).elements.push(el);
    });
    if (select) set({ selection: [el.id] });
    // на телефоне после добавления показываем модель, а не лист библиотеки
    if (isNarrow()) set({ leftOpen: false });
  },

  updateElement(id, patch, opts) {
    const sid = get().surfaceId;
    get().update((p) => {
      const list = surfaceOf(p, sid).elements;
      const i = list.findIndex((e) => e.id === id);
      if (i < 0) return;
      const el = { ...list[i], ...patch } as DesignElement;
      if (el.type === 'text' && ('text' in patch || 'fontSize' in patch || 'fontFamily' in patch || 'fontWeight' in patch || 'letterSpacing' in patch || 'lineHeight' in patch || 'italic' in patch || 'uppercase' in patch)) {
        const m = measureText(el);
        el.w = m.w;
        el.h = m.h;
        if ('text' in patch) el.name = el.text.split('\n')[0].slice(0, 24) || 'Текст';
      }
      list[i] = el;
    }, opts);
  },

  removeSelected() {
    const { selection, surfaceId } = get();
    if (!selection.length) return;
    get().update((p) => {
      const s = surfaceOf(p, surfaceId);
      s.elements = s.elements.filter((e) => !selection.includes(e.id) || e.locked);
    });
    set({ selection: [], editingTextId: null });
  },

  duplicateSelected() {
    const { selection, surfaceId } = get();
    if (!selection.length) return;
    const newIds: string[] = [];
    get().update((p) => {
      const s = surfaceOf(p, surfaceId);
      for (const id of selection) {
        const el = s.elements.find((e) => e.id === id);
        if (!el) continue;
        const c = cloneElement(el, 5, 5);
        c.name = `${el.name} копия`;
        c.locked = false;
        s.elements.push(c);
        newIds.push(c.id);
      }
    });
    set({ selection: newIds });
  },

  reorder(dir) {
    const { selection, surfaceId } = get();
    if (!selection.length) return;
    get().update((p) => {
      const s = surfaceOf(p, surfaceId);
      const list = s.elements;
      const sel = list.filter((e) => selection.includes(e.id));
      const rest = list.filter((e) => !selection.includes(e.id));
      if (dir === 'top') s.elements = [...rest, ...sel];
      else if (dir === 'bottom') s.elements = [...sel, ...rest];
      else {
        const arr = [...list];
        const idxs = arr.map((e, i) => (selection.includes(e.id) ? i : -1)).filter((i) => i >= 0);
        if (dir === 'up') {
          for (let k = idxs.length - 1; k >= 0; k--) {
            const i = idxs[k];
            if (i < arr.length - 1 && !selection.includes(arr[i + 1].id)) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
          }
        } else {
          for (const i of idxs) if (i > 0 && !selection.includes(arr[i - 1].id)) [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]];
        }
        s.elements = arr;
      }
    });
  },

  toggle(id, key) {
    const sid = get().surfaceId;
    get().update((p) => {
      const el = surfaceOf(p, sid).elements.find((e) => e.id === id);
      if (el) el[key] = !el[key];
    });
    if (key === 'hidden' || key === 'locked') set({ selection: get().selection.filter((s) => s !== id || key === 'locked') });
  },

  groupSelected() {
    const { selection, surfaceId } = get();
    if (selection.length < 2) return;
    const gid = uid('grp');
    get().update((p) => {
      const s = surfaceOf(p, surfaceId);
      const items = s.elements.filter((e) => selection.includes(e.id));
      const bb = items.map(bounds);
      const minX = Math.min(...bb.map((b) => b.minX));
      const maxX = Math.max(...bb.map((b) => b.maxX));
      const minY = Math.min(...bb.map((b) => b.minY));
      const maxY = Math.max(...bb.map((b) => b.maxY));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const g: GroupElement = {
        id: gid,
        type: 'group',
        name: 'Группа',
        x: cx,
        y: cy,
        w: maxX - minX,
        h: maxY - minY,
        baseW: maxX - minX,
        baseH: maxY - minY,
        rotation: 0,
        opacity: 1,
        children: items.map((e) => ({ ...e, x: e.x - cx, y: e.y - cy })),
      };
      const firstIdx = s.elements.findIndex((e) => selection.includes(e.id));
      const rest = s.elements.filter((e) => !selection.includes(e.id));
      rest.splice(Math.min(firstIdx, rest.length), 0, g);
      s.elements = rest;
    });
    set({ selection: [gid] });
  },

  ungroupSelected() {
    const { selection, surfaceId } = get();
    const ids: string[] = [];
    get().update((p) => {
      const s = surfaceOf(p, surfaceId);
      const out: DesignElement[] = [];
      for (const e of s.elements) {
        if (e.type === 'group' && selection.includes(e.id)) {
          const a = (e.rotation * Math.PI) / 180;
          const sx = e.w / Math.max(1e-6, e.baseW || e.w);
          const sy = e.h / Math.max(1e-6, e.baseH || e.h);
          for (const c of e.children) {
            const lx = c.x * sx;
            const ly = c.y * sy;
            const scaled = { ...c, w: c.w * sx, h: c.h * sy } as DesignElement;
            if (scaled.type === 'text') scaled.fontSize *= sy;
            out.push({
              ...scaled,
              x: e.x + lx * Math.cos(a) - ly * Math.sin(a),
              y: e.y + lx * Math.sin(a) + ly * Math.cos(a),
              rotation: c.rotation + e.rotation,
              opacity: c.opacity * e.opacity,
            });
            ids.push(c.id);
          }
        } else out.push(e);
      }
      s.elements = out;
    });
    if (ids.length) set({ selection: ids });
  },

  align(kind) {
    const { selection, surfaceId, meta } = get();
    if (!selection.length || !meta) return;
    const surf = meta.surfaces.find((s) => s.id === surfaceId)!;
    get().update((p) => {
      const s = surfaceOf(p, surfaceId);
      const items = s.elements.filter((e) => selection.includes(e.id) && !e.locked);
      // Один элемент выравнивается относительно безопасной зоны/холста, несколько — относительно общей рамки
      let ref: { minX: number; maxX: number; minY: number; maxY: number };
      if (items.length === 1) {
        ref = { minX: 0, maxX: surf.canvas.width, minY: 0, maxY: surf.canvas.height };
        const zone = surf.zones.find((z) => z.rect);
        if (zone?.rect) {
          const it = items[0];
          const z = surf.zones.find((zz) => zz.rect && it.x >= zz.rect[0] && it.x <= zz.rect[0] + zz.rect[2] && it.y >= zz.rect[1] && it.y <= zz.rect[1] + zz.rect[3]);
          if (z?.rect) ref = { minX: z.rect[0], maxX: z.rect[0] + z.rect[2], minY: z.rect[1], maxY: z.rect[1] + z.rect[3] };
        }
      } else {
        const bb = items.map(bounds);
        ref = {
          minX: Math.min(...bb.map((b) => b.minX)),
          maxX: Math.max(...bb.map((b) => b.maxX)),
          minY: Math.min(...bb.map((b) => b.minY)),
          maxY: Math.max(...bb.map((b) => b.maxY)),
        };
      }
      for (const e of items) {
        const b = bounds(e);
        if (kind === 'left') e.x += ref.minX - b.minX;
        if (kind === 'right') e.x += ref.maxX - b.maxX;
        if (kind === 'hcenter') e.x += (ref.minX + ref.maxX) / 2 - (b.minX + b.maxX) / 2;
        if (kind === 'top') e.y += ref.minY - b.minY;
        if (kind === 'bottom') e.y += ref.maxY - b.maxY;
        if (kind === 'vcenter') e.y += (ref.minY + ref.maxY) / 2 - (b.minY + b.maxY) / 2;
      }
    });
  },

  setConfig(patch, opts) {
    get().update((p) => {
      Object.assign(p.config, patch);
    }, opts);
  },
}));

/** Естественная ширина группы по детям (для пропорционального масштаба) */
export function groupNaturalW(g: GroupElement) {
  return g.baseW || g.w;
}

export function selectedElements(s: Pick<EditorState, 'project' | 'surfaceId' | 'selection'>) {
  if (!s.project) return [];
  const list = s.project.surfaces[s.surfaceId]?.elements ?? [];
  return list.filter((e) => s.selection.includes(e.id));
}
