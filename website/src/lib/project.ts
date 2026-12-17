import type { ModelMeta, Project, ProjectConfig } from './types';
import { uid, collectAssetIds } from './design/elements';
import { getAssetRecord, putAssetRecord, localProjects } from './storage/db';
import { CATALOG } from './models';

export function defaultConfig(meta: ModelMeta): ProjectConfig {
  const parts: Record<string, boolean> = {};
  for (const [k, p] of Object.entries(meta.parts ?? {})) parts[k] = p.default;
  const surfacePaper: ProjectConfig['surfacePaper'] = {};
  for (const s of meta.surfaces) if (s.defaultPaper) surfacePaper[s.id] = s.defaultPaper;
  return {
    paper: 'white',
    paperColor: '#2f4f46',
    finish: 'matte',
    lidColor: '#1b1c1e',
    insideColor: '#f2f1ec',
    inkMode: 'multiply',
    parts,
    open: meta.open?.defaultOpen ?? false,
    sizeId: 'base',
    surfacePaper,
  };
}

export function createProject(meta: ModelMeta, name?: string): Project {
  const surfaces: Project['surfaces'] = {};
  for (const s of meta.surfaces) surfaces[s.id] = { background: null, elements: [] };
  const now = Date.now();
  return {
    id: uid('prj'),
    name: name ?? CATALOG[meta.id]?.title ?? meta.name,
    modelId: meta.id,
    createdAt: now,
    updatedAt: now,
    version: 1,
    config: defaultConfig(meta),
    surfaces,
    scene: { lighting: 'soft', background: '#ecebe7', showShadow: true },
  };
}

export async function duplicateProject(p: Project): Promise<Project> {
  const copy: Project = { ...structuredClone(p), id: uid('prj'), name: `${p.name} (копия)`, createdAt: Date.now(), updatedAt: Date.now() };
  await localProjects.put(copy);
  return copy;
}

// ---------------------------------------------------------------------------
// Файл проекта (.packora.json): проект + все используемые изображения в base64
// ---------------------------------------------------------------------------
interface ProjectFile {
  format: 'packora-project';
  version: 1;
  project: Project;
  assets: { id: string; name: string; type: string; width: number; height: number; data: string }[];
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
}

export async function exportProjectFile(p: Project): Promise<Blob> {
  const ids = new Set<string>();
  for (const s of Object.values(p.surfaces)) collectAssetIds(s.elements, ids);
  const assets: ProjectFile['assets'] = [];
  for (const id of ids) {
    const rec = await getAssetRecord(id);
    if (rec) assets.push({ id, name: rec.name, type: rec.type, width: rec.width, height: rec.height, data: await blobToDataUrl(rec.blob) });
  }
  const file: ProjectFile = { format: 'packora-project', version: 1, project: p, assets };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

export async function importProjectFile(file: File): Promise<Project> {
  let data: ProjectFile;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Файл повреждён или не является проектом PACKORA');
  }
  if (data.format !== 'packora-project' || !data.project?.modelId) throw new Error('Неизвестный формат файла проекта');
  for (const a of data.assets ?? []) {
    if (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(a.data)) continue;
    const blob = await (await fetch(a.data)).blob();
    await putAssetRecord({ id: a.id, name: a.name, type: a.type, blob, width: a.width, height: a.height, createdAt: Date.now() });
  }
  const p: Project = { ...data.project, id: uid('prj'), updatedAt: Date.now() };
  await localProjects.put(p);
  return p;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function safeFileName(s: string) {
  return s.replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 80) || 'packora';
}
