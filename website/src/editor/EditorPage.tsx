import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Undo2,
  Redo2,
  Save,
  Download,
  Settings,
  Box,
  PanelsTopLeft,
  Columns2,
  ChevronsRight,
  ChevronsLeft,
  Magnet,
  Ruler,
  Check,
} from 'lucide-react';
import { useEditor, type ViewMode } from '../state/editor';
import { loadMeta } from '../lib/models';
import { createProject } from '../lib/project';
import { localProjects } from '../lib/storage/db';
import { ensureAssets } from '../lib/design/assets';
import { collectAssetIds } from '../lib/design/elements';
import { preloadDesignFonts } from '../lib/fonts';
import { loadPaperImages } from '../lib/design/paper';
import { useSurfaceTextures } from '../three/useSurfaceTextures';
import { QUALITY, useSettings } from '../state/settings';
import { Viewport3D, type GLHandle } from './Viewport3D';
import { DielineEditor } from './DielineEditor';
import { LeftPanel, LeftRail } from './LeftPanel';
import { RightPanel } from './RightPanel';
import { ExportDialog } from './ExportDialog';
import { Modal, toast } from '../components/ui';
import { exportImage } from '../three/exportImage';
import { LANGS, useLang } from '../i18n';
import { Logo } from './Logo';
import './editor.css';

export function EditorPage() {
  const { id, modelId } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const project = useEditor((s) => s.project);
  const meta = useEditor((s) => s.meta);
  const [error, setError] = useState<string | null>(null);

  // Загрузка или создание проекта
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        loadPaperImages();
        void preloadDesignFonts();
        if (modelId) {
          const m = await loadMeta(modelId);
          const p = createProject(m);
          const paper = params.get('paper');
          if (paper === 'white' || paper === 'kraft' || paper === 'color') p.config.paper = paper;
          const size = params.get('size');
          if (size) p.config.sizeId = size;
          await localProjects.put(p);
          if (!cancelled) navigate(`/editor/${p.id}`, { replace: true });
          return;
        }
        if (!id) return;
        const p = await localProjects.get(id);
        if (!p) throw new Error('Проект не найден. Возможно, он был удалён или создан в другом браузере.');
        const m = await loadMeta(p.modelId);
        const ids = new Set<string>();
        Object.values(p.surfaces).forEach((s) => collectAssetIds(s.elements, ids));
        await Promise.all([ensureAssets([...ids]), preloadDesignFonts()]);
        if (!cancelled) useEditor.getState().load(p, m);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, modelId, navigate]);

  if (error)
    return (
      <div className="page-center">
        <h2>Не удалось открыть проект</h2>
        <p className="muted">{error}</p>
        <Link className="btn" to="/projects">
          К проектам
        </Link>
      </div>
    );
  if (!project || !meta || project.id !== id)
    return (
      <div className="page-center">
        <div className="spinner" />
        <span className="muted">Открываем проект…</span>
      </div>
    );
  return <Editor />;
}

function Editor() {
  const meta = useEditor((s) => s.meta)!;
  const project = useEditor((s) => s.project)!;
  const mode = useEditor((s) => s.mode);
  const leftOpen = useEditor((s) => s.leftOpen);
  const rightOpen = useEditor((s) => s.rightOpen);
  const surfaceId = useEditor((s) => s.surfaceId);
  const quality = useSettings((s) => s.quality);
  const [version, setVersion] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const glRef = useRef<GLHandle | null>(null);

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const textures = useSurfaceTextures(meta, project, QUALITY[quality].texture, bump);
  const surface = meta.surfaces.find((s) => s.id === surfaceId)!;

  useShortcuts(() => setExportOpen(true));
  useAutosave(glRef);

  useEffect(() => {
    document.title = `${project.name} — PACKORA Studio`;
  }, [project.name]);

  return (
    <div className={`editor mode-${mode} ${leftOpen ? 'left-open' : ''} ${rightOpen ? 'right-open' : ''}`}>
      <TopBar onExport={() => setExportOpen(true)} onSettings={() => setSettingsOpen(true)} />
      <div className="editor-body">
        <LeftRail />
        {leftOpen && <LeftPanel />}
        <main className="workspace">
          <div className="ws-3d">
            <Viewport3D meta={meta} textures={textures} version={version} onGL={(h) => (glRef.current = h)} />
          </div>
          <div className="ws-2d">
            <DielineEditor surface={surface} texture={(textures[surfaceId]?.image as HTMLCanvasElement) ?? null} version={version} />
          </div>
          {!rightOpen && (
            <button className="reopen right" onClick={() => useEditor.getState().setUI({ rightOpen: true })} title="Показать свойства">
              <ChevronsLeft size={16} />
            </button>
          )}
          {!leftOpen && (
            <button className="reopen left" onClick={() => useEditor.getState().setUI({ leftOpen: true })} title="Показать панель">
              <ChevronsRight size={16} />
            </button>
          )}
        </main>
        {rightOpen && <RightPanel />}
      </div>
      {exportOpen && <ExportDialog gl={glRef.current} onClose={() => setExportOpen(false)} />}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

function TopBar({ onExport, onSettings }: { onExport: () => void; onSettings: () => void }) {
  const project = useEditor((s) => s.project)!;
  const dirty = useEditor((s) => s.dirty);
  const savedAt = useEditor((s) => s.savedAt);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const mode = useEditor((s) => s.mode);
  const snapping = useEditor((s) => s.snapping);
  const showGuides = useEditor((s) => s.showGuides);
  const st = useEditor.getState();
  const modes: { id: ViewMode; label: string; icon: typeof Box }[] = [
    { id: '3d', label: '3D', icon: Box },
    { id: '2d', label: 'Развёртка', icon: PanelsTopLeft },
    { id: 'split', label: '2D + 3D', icon: Columns2 },
  ];
  return (
    <header className="topbar">
      <Link to="/" className="brand-mark" title="На главную">
        <Logo />
      </Link>
      <span className="tb-sep" />
      <input
        className="project-name"
        value={project.name}
        aria-label="Название проекта"
        onChange={(e) => st.update((p) => void (p.name = e.target.value), { history: false })}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span className={`save-state ${dirty ? 'dirty' : ''}`} data-testid="save-state">
        {dirty ? 'Есть изменения' : savedAt ? <><Check size={12} /> Сохранено {new Date(savedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</> : ''}
      </span>
      <span className="grow" />
      <div className="tb-group">
        <button className="icon-btn" onClick={() => st.undo()} disabled={!canUndo} title="Отменить (Ctrl+Z)" data-testid="undo">
          <Undo2 size={16} />
        </button>
        <button className="icon-btn" onClick={() => st.redo()} disabled={!canRedo} title="Повторить (Ctrl+Shift+Z)" data-testid="redo">
          <Redo2 size={16} />
        </button>
      </div>
      <div className="seg" role="group" aria-label="Режим просмотра">
        {modes.map((m) => (
          <button key={m.id} aria-pressed={mode === m.id} onClick={() => st.setUI({ mode: m.id })} data-testid={`mode-${m.id}`}>
            <m.icon size={14} /> <span className="hide-sm">{m.label}</span>
          </button>
        ))}
      </div>
      {mode !== '3d' && (
        <div className="tb-group">
          <button className="icon-btn" aria-pressed={snapping} onClick={() => st.setUI({ snapping: !snapping })} title="Привязка и направляющие">
            <Magnet size={16} />
          </button>
          <button className="icon-btn" aria-pressed={showGuides} onClick={() => st.setUI({ showGuides: !showGuides })} title="Служебные линии развёртки">
            <Ruler size={16} />
          </button>
        </div>
      )}
      <span className="grow" />
      <button className="icon-btn" onClick={onSettings} title="Настройки проекта">
        <Settings size={16} />
      </button>
      <button
        className="btn"
        onClick={() =>
          void st.save().then(
            () => toast('Проект сохранён'),
            (e) => toast(`Ошибка сохранения: ${(e as Error).message}`, 'error'),
          )
        }
        data-testid="save"
      >
        <Save size={15} /> <span className="hide-sm">Сохранить</span>
      </button>
      <button className="btn btn-primary" onClick={onExport} data-testid="export">
        <Download size={15} /> <span className="hide-sm">Экспорт</span>
      </button>
    </header>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const st = useEditor.getState();
  const { lang, setLang } = useLang();
  const { quality, setQuality } = useSettings();
  return (
    <Modal title="Настройки проекта" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Готово</button>}>
      <label className="field">
        <span>Название</span>
        <input className="input" value={project.name} onChange={(e) => st.update((p) => void (p.name = e.target.value), { history: false })} />
      </label>
      <label className="field">
        <span>Язык интерфейса</span>
        <select className="select" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>
          {LANGS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Качество графики</span>
        <select className="select" value={quality} onChange={(e) => setQuality(e.target.value as typeof quality)}>
          {Object.entries(QUALITY).map(([k, q]) => (
            <option key={k} value={k}>
              {q.label}
            </option>
          ))}
        </select>
      </label>
      <p className="hint-text">Проект хранится локально в этом браузере (IndexedDB). Для переноса используйте «Экспорт → Проект».</p>
    </Modal>
  );
}


// ---------------------------------------------------------------------------
// Горячие клавиши
// ---------------------------------------------------------------------------
function useShortcuts(onExport: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      const st = useEditor.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) (e.preventDefault(), st.undo());
      else if (mod && ((k === 'z' && e.shiftKey) || k === 'y')) (e.preventDefault(), st.redo());
      else if (mod && k === 's') (e.preventDefault(), void st.save().then(() => toast('Проект сохранён')));
      else if (mod && k === 'd') (e.preventDefault(), st.duplicateSelected());
      else if (mod && k === 'g' && !e.shiftKey) (e.preventDefault(), st.groupSelected());
      else if (mod && k === 'g' && e.shiftKey) (e.preventDefault(), st.ungroupSelected());
      else if (mod && k === 'e') (e.preventDefault(), onExport());
      else if (mod && k === 'a') {
        e.preventDefault();
        st.select(st.elements().filter((x) => !x.locked && !x.hidden).map((x) => x.id));
      } else if (k === 'delete' || k === 'backspace') {
        if (st.selection.length) (e.preventDefault(), st.removeSelected());
      } else if (k === 'escape') {
        st.select([]);
        st.setUI({ placing: null });
      } else if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k) && st.selection.length) {
        e.preventDefault();
        const d = e.shiftKey ? 5 : 0.5;
        const dx = k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0;
        const dy = k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0;
        st.update((p) => {
          for (const el of p.surfaces[st.surfaceId].elements)
            if (st.selection.includes(el.id) && !el.locked) {
              el.x += dx;
              el.y += dy;
            }
        });
      } else if (k === '1') st.setUI({ mode: '3d' });
      else if (k === '2') st.setUI({ mode: '2d' });
      else if (k === '3') st.setUI({ mode: 'split' });
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onExport]);
}

// ---------------------------------------------------------------------------
// Автосохранение + миниатюра проекта
// ---------------------------------------------------------------------------
function useAutosave(glRef: React.RefObject<GLHandle | null>) {
  const project = useEditor((s) => s.project);
  const dirty = useEditor((s) => s.dirty);
  const transient = useEditor((s) => s.transient);
  useEffect(() => {
    if (!dirty || transient) return;
    const t = setTimeout(async () => {
      const st = useEditor.getState();
      const g = glRef.current;
      if (g && st.mode !== '2d') {
        try {
          const blob = await exportImage(g.gl, g.scene, g.camera, { width: 360, height: 360, type: 'image/jpeg', quality: 0.8 });
          const url = await new Promise<string>((res) => {
            const r = new FileReader();
            r.onload = () => res(r.result as string);
            r.readAsDataURL(blob);
          });
          st.update((p) => void (p.thumbnail = url), { history: false });
        } catch {
          /* миниатюра необязательна */
        }
      }
      await useEditor.getState().save().catch(() => toast('Не удалось сохранить проект локально', 'error'));
    }, 1800);
    return () => clearTimeout(t);
  }, [project, dirty, transient, glRef]);
}
