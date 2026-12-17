// Локальное хранилище проектов (IndexedDB).
// Интерфейс ProjectStore позволяет позднее подключить облачную реализацию
// (например, Supabase) без изменения компонентов.
import { openDB, type IDBPDatabase } from 'idb';
import type { Project, StoredAsset } from '../types';

const DB_NAME = 'packora-studio';
const DB_VERSION = 1;

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  if (!dbp) {
    dbp = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains('projects')) {
          const s = d.createObjectStore('projects', { keyPath: 'id' });
          s.createIndex('updatedAt', 'updatedAt');
        }
        if (!d.objectStoreNames.contains('assets')) d.createObjectStore('assets', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('brands')) d.createObjectStore('brands', { keyPath: 'id' });
      },
    });
  }
  return dbp;
}

export interface ProjectStore {
  list(): Promise<Project[]>;
  get(id: string): Promise<Project | undefined>;
  put(p: Project): Promise<void>;
  remove(id: string): Promise<void>;
}

export const localProjects: ProjectStore = {
  async list() {
    const all = (await (await db()).getAll('projects')) as Project[];
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async get(id) {
    return (await (await db()).get('projects', id)) as Project | undefined;
  },
  async put(p) {
    await (await db()).put('projects', p);
  },
  async remove(id) {
    await (await db()).delete('projects', id);
  },
};

export async function putAssetRecord(a: StoredAsset) {
  await (await db()).put('assets', a);
}
export async function getAssetRecord(id: string) {
  return (await (await db()).get('assets', id)) as StoredAsset | undefined;
}

export interface BrandKit {
  id: string;
  name: string;
  logoAssetId: string | null;
  primary: string;
  secondary: string;
  accent: string;
  headingFont: string;
  bodyFont: string;
  style: string;
  tagline: string;
  business: string;
  createdAt: number;
}
export async function putBrand(b: BrandKit) {
  await (await db()).put('brands', b);
}
export async function listBrands() {
  return ((await (await db()).getAll('brands')) as BrandKit[]).sort((a, b) => b.createdAt - a.createdAt);
}
