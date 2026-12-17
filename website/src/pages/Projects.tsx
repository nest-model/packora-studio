import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Download, FolderOpen, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import type { Project } from '../lib/types';
import { localProjects } from '../lib/storage/db';
import { downloadBlob, duplicateProject, exportProjectFile, importProjectFile, safeFileName } from '../lib/project';
import { CATALOG } from '../lib/models';
import { toast } from '../components/ui';

export default function Projects() {
  const [list, setList] = useState<Project[] | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const reload = () => void localProjects.list().then(setList);
  useEffect(() => {
    reload();
    document.title = 'Мои проекты — PACKORA Studio';
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Мои проекты</h1>
          <p className="muted">Проекты хранятся локально в этом браузере (IndexedDB) вместе с изображениями, слоями, материалами и настройками сцены.</p>
        </div>
        <div className="row">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            data-testid="import-input"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const p = await importProjectFile(f);
                toast(`Проект «${p.name}» импортирован`);
                reload();
              } catch (err) {
                toast((err as Error).message, 'error');
              }
            }}
          />
          <button className="btn" onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> Импорт
          </button>
          <Link className="btn btn-primary" to="/catalog">
            <Plus size={15} /> Новый проект
          </Link>
        </div>
      </div>
      {list && !list.length && (
        <div className="empty">
          <FolderOpen size={28} strokeWidth={1.4} />
          <strong>Пока нет проектов</strong>
          <span className="muted">Выберите упаковку в каталоге, чтобы начать.</span>
          <Link className="btn btn-primary" to="/catalog">
            Открыть каталог
          </Link>
        </div>
      )}
      <div className="card-grid projects" data-testid="projects-list">
        {list?.map((p) => (
          <article key={p.id} className="project-card">
            <button className="pc-img" onClick={() => navigate(`/editor/${p.id}`)} aria-label={`Открыть ${p.name}`}>
              {p.thumbnail ? <img src={p.thumbnail} alt="" /> : <span className="muted">{CATALOG[p.modelId]?.title}</span>}
            </button>
            <div className="pc-body">
              {renaming === p.id ? (
                <input
                  className="input"
                  autoFocus
                  defaultValue={p.name}
                  onBlur={async (e) => {
                    const name = e.target.value.trim() || p.name;
                    await localProjects.put({ ...p, name, updatedAt: Date.now() });
                    setRenaming(null);
                    reload();
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
              ) : (
                <strong title={p.name}>{p.name}</strong>
              )}
              <span className="muted">
                {CATALOG[p.modelId]?.title} · {new Date(p.updatedAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </span>
              <div className="pc-actions">
                <button className="icon-btn" title="Переименовать" onClick={() => setRenaming(p.id)}>
                  <Pencil size={15} />
                </button>
                <button
                  className="icon-btn"
                  title="Дублировать"
                  onClick={async () => {
                    await duplicateProject(p);
                    reload();
                  }}
                >
                  <Copy size={15} />
                </button>
                <button className="icon-btn" title="Экспорт файла проекта" onClick={async () => downloadBlob(await exportProjectFile(p), `${safeFileName(p.name)}.packora.json`)}>
                  <Download size={15} />
                </button>
                <span className="grow" />
                <button
                  className="icon-btn danger"
                  title="Удалить"
                  onClick={async () => {
                    if (!confirm(`Удалить проект «${p.name}»? Это действие нельзя отменить.`)) return;
                    await localProjects.remove(p.id);
                    reload();
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
