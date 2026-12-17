import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Type,
  Image as ImageIcon,
  BadgeCheck,
  Shapes,
  Grid3x3,
  QrCode,
  LayoutTemplate,
  Layers,
  Library,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Upload,
  ChevronsLeft,
  Square,
  Circle,
  Triangle,
  Star,
  Hexagon,
  Minus,
  Award,
  MousePointerClick,
  Group as GroupIcon,
} from 'lucide-react';
import { useEditor, type LeftTab } from '../state/editor';
import type { DesignElement, ShapeKind, SurfaceMeta } from '../lib/types';
import { newImage, newPattern, newQr, newShape, newText } from '../lib/design/elements';
import { defaultPlacement } from '../lib/design/wrap';
import { ACCEPT, importImageFile, importSvgText } from '../lib/design/upload';
import { PATTERNS, renderSurface } from '../lib/design/render';
import { LIBRARY } from '../lib/design/library';
import { DEMO_BRAND, TEMPLATE_STYLES, generateSurface, type TemplateStyle } from '../lib/design/templates';
import { CATALOG, loadModelIndex } from '../lib/models';
import { listBrands, type BrandKit } from '../lib/storage/db';
import { getAsset } from '../lib/design/assets';
import { toast } from '../components/ui';

const TABS: { id: LeftTab; label: string; icon: typeof Type }[] = [
  { id: 'models', label: 'Модели', icon: Boxes },
  { id: 'text', label: 'Текст', icon: Type },
  { id: 'images', label: 'Изображения', icon: ImageIcon },
  { id: 'logos', label: 'Логотипы', icon: BadgeCheck },
  { id: 'shapes', label: 'Фигуры', icon: Shapes },
  { id: 'patterns', label: 'Паттерны', icon: Grid3x3 },
  { id: 'qr', label: 'QR-код', icon: QrCode },
  { id: 'templates', label: 'Шаблоны', icon: LayoutTemplate },
  { id: 'layers', label: 'Слои', icon: Layers },
  { id: 'library', label: 'Библиотека', icon: Library },
];

export function LeftRail() {
  const tab = useEditor((s) => s.leftTab);
  const open = useEditor((s) => s.leftOpen);
  const setUI = useEditor((s) => s.setUI);
  return (
    <nav className="rail" aria-label="Инструменты">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={`rail-btn ${tab === t.id && open ? 'active' : ''}`}
          onClick={() => setUI(tab === t.id && open ? { leftOpen: false } : { leftTab: t.id, leftOpen: true })}
          title={t.label}
          data-testid={`tab-${t.id}`}
          aria-pressed={tab === t.id && open}
        >
          <t.icon size={18} strokeWidth={1.7} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

function usePlacement() {
  const meta = useEditor((s) => s.meta)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const surface = meta.surfaces.find((s) => s.id === surfaceId)!;
  return { surface, at: defaultPlacement(surface) };
}

export function LeftPanel() {
  const tab = useEditor((s) => s.leftTab);
  const setUI = useEditor((s) => s.setUI);
  const label = TABS.find((t) => t.id === tab)?.label;
  return (
    <aside className="lpanel" aria-label={label}>
      <header className="panel-head">
        <span>{label}</span>
        <button className="icon-btn" onClick={() => setUI({ leftOpen: false })} title="Свернуть панель">
          <ChevronsLeft size={16} />
        </button>
      </header>
      <div className="lpanel-body scroll">
        <SurfacePicker />
        {tab === 'models' && <ModelsTab />}
        {tab === 'text' && <TextTab />}
        {tab === 'images' && <ImagesTab />}
        {tab === 'logos' && <LogosTab />}
        {tab === 'shapes' && <ShapesTab />}
        {tab === 'patterns' && <PatternsTab />}
        {tab === 'qr' && <QrTab />}
        {tab === 'templates' && <TemplatesTab />}
        {tab === 'layers' && <LayersTab />}
        {tab === 'library' && <LibraryTab />}
      </div>
    </aside>
  );
}

/** Выбор печатной поверхности (если их несколько) */
function SurfacePicker() {
  const meta = useEditor((s) => s.meta)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const config = useEditor((s) => s.project!.config);
  const setUI = useEditor((s) => s.setUI);
  if (meta.surfaces.length < 2) return null;
  return (
    <div className="surface-picker">
      <span className="label">Поверхность</span>
      <div className="seg full">
        {meta.surfaces.map((s) => (
          <button
            key={s.id}
            aria-pressed={s.id === surfaceId}
            onClick={() => {
              setUI({ surfaceId: s.id });
              if (s.part && !config.parts[s.part]) useEditor.getState().setConfig({ parts: { ...config.parts, [s.part]: true } });
            }}
          >
            {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function ModelsTab() {
  const meta = useEditor((s) => s.meta)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const navigate = useNavigate();
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    void loadModelIndex().then(setIds);
  }, []);
  const surface = meta.surfaces.find((s) => s.id === surfaceId)!;
  return (
    <div className="col">
      <div className="label">Стороны и зоны</div>
      <div className="zone-list">
        {surface.zones.map((z) => (
          <button
            key={z.id}
            className="zone-btn"
            onClick={() => {
              const view = ['front', 'back', 'left', 'right', 'top'].includes(z.id) ? z.id : z.id === 'lid' ? 'top' : 'iso';
              useEditor.getState().requestView(view);
            }}
          >
            <MousePointerClick size={14} /> {z.name}
          </button>
        ))}
      </div>
      <hr className="divider" />
      <div className="label">Другие модели</div>
      {ids.map((id) => (
        <button
          key={id}
          className={`model-row ${id === meta.id ? 'current' : ''}`}
          onClick={() => {
            if (id === meta.id) return;
            if (useEditor.getState().dirty && !confirm('Несохранённые изменения будут потеряны. Создать новый проект с другой моделью?')) return;
            navigate(`/editor/new/${id}`);
          }}
        >
          <img src={`${import.meta.env.BASE_URL}assets/previews/${id}_white.webp`} alt="" loading="lazy" />
          <span>
            <strong>{CATALOG[id]?.title}</strong>
            <small>{CATALOG[id]?.sizes[0].label}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

const TEXT_PRESETS = [
  { label: 'Заголовок', opts: { text: 'Заголовок', fontSize: 12, fontWeight: 800, fontFamily: 'Manrope' } },
  { label: 'Подзаголовок', opts: { text: 'Подзаголовок', fontSize: 6.5, fontWeight: 600, fontFamily: 'Manrope' } },
  { label: 'Основной текст', opts: { text: 'Основной текст\nвторая строка', fontSize: 3.6, fontWeight: 400, fontFamily: 'Inter' } },
  { label: 'Акцидентный', opts: { text: 'Fresh & Local', fontSize: 11, fontWeight: 700, fontFamily: 'Caveat' } },
  { label: 'Антиква', opts: { text: 'Est. 2026', fontSize: 8, fontWeight: 400, fontFamily: 'Playfair Display', italic: true } },
  { label: 'Узкий', opts: { text: 'СВЕЖАЯ ВЫПЕЧКА', fontSize: 7, fontWeight: 600, fontFamily: 'Oswald', letterSpacing: 0.06 } },
];

function AddHint() {
  return <p className="hint-text">Элемент появится на лицевой стороне. Можно также выбрать «Разместить на модели» и щёлкнуть по упаковке.</p>;
}

function TextTab() {
  const { at } = usePlacement();
  const add = useEditor((s) => s.addElement);
  return (
    <div className="col">
      <button className="btn btn-primary" onClick={() => add(newText(at))} data-testid="add-text">
        <Type size={15} /> Добавить текст
      </button>
      <AddHint />
      <div className="preset-list">
        {TEXT_PRESETS.map((p) => (
          <button key={p.label} className="preset-text" onClick={() => add(newText(at, p.opts))} style={{ fontFamily: p.opts.fontFamily, fontWeight: p.opts.fontWeight, fontStyle: p.opts.italic ? 'italic' : undefined }}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function UploadButton({ label = 'Загрузить изображение', asLogo = false }: { label?: string; asLogo?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const { at } = usePlacement();
  const add = useEditor((s) => s.addElement);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        data-testid="upload-input"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          setBusy(true);
          for (const f of files) {
            try {
              const a = await importImageFile(f);
              add(newImage(a.id, a.width, a.height, at, asLogo ? 30 : 45, f.name.replace(/\.[^.]+$/, '')));
              recentAssets.unshift({ id: a.id, name: a.name, w: a.width, h: a.height });
            } catch (err) {
              toast((err as Error).message, 'error');
            }
          }
          setBusy(false);
        }}
      />
      <button className="btn btn-primary" onClick={() => ref.current?.click()} disabled={busy}>
        <Upload size={15} /> {busy ? 'Загрузка…' : label}
      </button>
      <p className="hint-text">PNG с прозрачностью, JPEG, WebP, SVG (очищается от скриптов). До 25 МБ. Можно перетащить файл на развёртку.</p>
    </>
  );
}

const recentAssets: { id: string; name: string; w: number; h: number }[] = [];

function ProjectAssets() {
  const project = useEditor((s) => s.project)!;
  const { at } = usePlacement();
  const add = useEditor((s) => s.addElement);
  const items = useMemo(() => {
    const map = new Map<string, { id: string; name: string; w: number; h: number }>();
    const walk = (els: DesignElement[]) => {
      for (const e of els) {
        if (e.type === 'image') map.set(e.assetId, { id: e.assetId, name: e.name, w: 0, h: 0 });
        if (e.type === 'group') walk(e.children);
      }
    };
    Object.values(project.surfaces).forEach((s) => walk(s.elements));
    for (const r of recentAssets) map.set(r.id, r);
    return [...map.values()];
  }, [project]);
  if (!items.length) return null;
  return (
    <>
      <div className="label">Изображения проекта</div>
      <div className="thumb-grid">
        {items.map((i) => {
          const a = getAsset(i.id);
          return (
            <button key={i.id} className="thumb" title={i.name} onClick={() => a && add(newImage(i.id, a.width, a.height, at, 40, i.name))}>
              {a ? <img src={a.url} alt={i.name} /> : <span className="spinner" />}
            </button>
          );
        })}
      </div>
    </>
  );
}

function ImagesTab() {
  return (
    <div className="col">
      <UploadButton />
      <ProjectAssets />
    </div>
  );
}

function LogosTab() {
  const { at } = usePlacement();
  const add = useEditor((s) => s.addElement);
  const [brands, setBrands] = useState<BrandKit[]>([]);
  useEffect(() => {
    void listBrands().then(setBrands);
  }, []);
  return (
    <div className="col">
      <UploadButton label="Загрузить логотип" asLogo />
      {brands.filter((b) => b.logoAssetId).length > 0 && (
        <>
          <div className="label">Логотипы брендов</div>
          <div className="thumb-grid">
            {brands
              .filter((b) => b.logoAssetId)
              .map((b) => {
                const a = getAsset(b.logoAssetId!);
                return (
                  <button key={b.id} className="thumb" title={b.name} onClick={() => a && add(newImage(b.logoAssetId!, a.width, a.height, at, 30, `Логотип ${b.name}`))}>
                    {a ? <img src={a.url} alt={b.name} /> : <span className="spinner" />}
                  </button>
                );
              })}
          </div>
        </>
      )}
      <div className="label">Знаки-заготовки</div>
      <LibraryGrid group="logos" />
    </div>
  );
}

const SHAPES: { kind: ShapeKind; label: string; icon: typeof Square }[] = [
  { kind: 'rect', label: 'Прямоугольник', icon: Square },
  { kind: 'ellipse', label: 'Эллипс', icon: Circle },
  { kind: 'triangle', label: 'Треугольник', icon: Triangle },
  { kind: 'star', label: 'Звезда', icon: Star },
  { kind: 'polygon', label: 'Многоугольник', icon: Hexagon },
  { kind: 'line', label: 'Линия', icon: Minus },
  { kind: 'arc-badge', label: 'Значок', icon: Award },
];

function ShapesTab() {
  const { at } = usePlacement();
  const add = useEditor((s) => s.addElement);
  return (
    <div className="col">
      <div className="tile-grid">
        {SHAPES.map((s) => (
          <button key={s.kind} className="tile" onClick={() => add(newShape(s.kind, at))} data-testid={`shape-${s.kind}`}>
            <s.icon size={22} strokeWidth={1.5} />
            <span>{s.label}</span>
          </button>
        ))}
      </div>
      <AddHint />
    </div>
  );
}

function PatternThumb({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    renderSurface(ctx, { background: null, elements: [newPattern(id, { x: 20, y: 20 }, 40, 40, { scale: 9, color1: '#1c1e21', color2: '#f1efe9' })] }, 40, 40, { scale: c.width / 40 });
  }, [id]);
  return <canvas ref={ref} width={96} height={96} />;
}

function PatternsTab() {
  const meta = useEditor((s) => s.meta)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const add = useEditor((s) => s.addElement);
  const s = meta.surfaces.find((x) => x.id === surfaceId)!;
  const [full, setFull] = useState(true);
  return (
    <div className="col">
      <div className="seg full">
        <button aria-pressed={full} onClick={() => setFull(true)}>
          На всю поверхность
        </button>
        <button aria-pressed={!full} onClick={() => setFull(false)}>
          Плашка
        </button>
      </div>
      <div className="thumb-grid">
        {PATTERNS.map((p) => (
          <button
            key={p.id}
            className="thumb pattern"
            title={p.name}
            onClick={() => {
              const at = defaultPlacement(s);
              const el = full
                ? newPattern(p.id, { x: s.canvas.width / 2, y: s.canvas.height / 2 }, s.canvas.width, s.canvas.height)
                : newPattern(p.id, at, 40, 40);
              el.name = `Паттерн: ${p.name}`;
              if (full) {
                // фон — под остальными элементами
                useEditor.getState().update((pr) => {
                  pr.surfaces[surfaceId].elements.unshift(el);
                });
                useEditor.getState().select([el.id]);
              } else add(el);
            }}
          >
            <PatternThumb id={p.id} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function QrTab() {
  const { at } = usePlacement();
  const add = useEditor((s) => s.addElement);
  const [value, setValue] = useState('https://');
  return (
    <div className="col">
      <label className="field">
        <span>Ссылка или текст</span>
        <input className="input" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button className="btn btn-primary" onClick={() => add(newQr(at, value))} disabled={value.length < 2}>
        <QrCode size={15} /> Добавить QR-код
      </button>
      <p className="hint-text">QR-код строится векторно модулями. Проверяйте читаемость на печати: рекомендуемый размер — от 18 мм.</p>
    </div>
  );
}

function TemplatesTab() {
  const meta = useEditor((s) => s.meta)!;
  const [brands, setBrands] = useState<BrandKit[]>([]);
  const [brandId, setBrandId] = useState('demo');
  useEffect(() => {
    void listBrands().then(setBrands);
  }, []);
  const apply = async (style: TemplateStyle) => {
    const st = useEditor.getState();
    const hasContent = Object.values(st.project!.surfaces).some((s) => s.elements.length);
    if (hasContent && !confirm('Шаблон заменит текущий дизайн всех поверхностей. Продолжить? (Действие можно отменить)')) return;
    const b = brands.find((x) => x.id === brandId);
    const spec = b
      ? { name: b.name, tagline: b.tagline, primary: b.primary, secondary: b.secondary, accent: b.accent, headingFont: b.headingFont, bodyFont: b.bodyFont, website: '', pattern: 'dots', logo: null as null | { assetId: string; width: number; height: number } }
      : { ...DEMO_BRAND, logo: null as null | { assetId: string; width: number; height: number } };
    if (b?.logoAssetId) {
      const a = getAsset(b.logoAssetId);
      if (a) spec.logo = { assetId: b.logoAssetId, width: a.width, height: a.height };
    }
    st.update((p) => {
      for (const s of meta.surfaces) p.surfaces[s.id] = generateSurface(s, spec, style);
    });
    st.select([]);
    toast('Шаблон применён');
  };
  return (
    <div className="col">
      <label className="field">
        <span>Бренд</span>
        <select className="select" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
          <option value="demo">Демо: «{DEMO_BRAND.name}»</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <div className="tpl-list">
        {TEMPLATE_STYLES.map((t) => (
          <button key={t.id} className="tpl" onClick={() => void apply(t.id)} data-testid={`tpl-${t.id}`}>
            <strong>{t.name}</strong>
            <small>{t.hint}</small>
          </button>
        ))}
      </div>
      <p className="hint-text">Шаблоны строятся программно по зонам развёртки этой модели. Свои бренды создаются в Brand Studio.</p>
    </div>
  );
}

function LayersTab() {
  const project = useEditor((s) => s.project)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const selection = useEditor((s) => s.selection);
  const st = useEditor.getState();
  const els = project.surfaces[surfaceId]?.elements ?? [];
  const [dragId, setDragId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  if (!els.length) return <p className="hint-text">На этой поверхности пока нет элементов.</p>;
  return (
    <div className="layers" data-testid="layers">
      {[...els].reverse().map((e) => (
        <div
          key={e.id}
          className={`layer ${selection.includes(e.id) ? 'sel' : ''} ${e.hidden ? 'dim' : ''}`}
          draggable
          onDragStart={() => setDragId(e.id)}
          onDragOver={(ev) => ev.preventDefault()}
          onDrop={() => {
            if (!dragId || dragId === e.id) return;
            st.update((p) => {
              const list = p.surfaces[surfaceId].elements;
              const from = list.findIndex((x) => x.id === dragId);
              const [item] = list.splice(from, 1);
              const to = list.findIndex((x) => x.id === e.id);
              list.splice(to + 1, 0, item);
            });
            setDragId(null);
          }}
          onClick={(ev) => st.select(ev.shiftKey ? (selection.includes(e.id) ? selection.filter((i) => i !== e.id) : [...selection, e.id]) : [e.id])}
          onDoubleClick={() => setRenaming(e.id)}
        >
          <LayerIcon el={e} />
          {renaming === e.id ? (
            <input
              className="input"
              autoFocus
              defaultValue={e.name}
              onBlur={(ev) => {
                st.updateElement(e.id, { name: ev.target.value || e.name });
                setRenaming(null);
              }}
              onKeyDown={(ev) => {
                ev.stopPropagation();
                if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur();
              }}
            />
          ) : (
            <span className="grow layer-name">{e.name}</span>
          )}
          <button className="icon-btn" title={e.hidden ? 'Показать' : 'Скрыть'} onClick={(ev) => (ev.stopPropagation(), st.toggle(e.id, 'hidden'))}>
            {e.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button className="icon-btn" title={e.locked ? 'Разблокировать' : 'Заблокировать'} onClick={(ev) => (ev.stopPropagation(), st.toggle(e.id, 'locked'))}>
            {e.locked ? <Lock size={14} /> : <Unlock size={14} />}
          </button>
        </div>
      ))}
      <p className="hint-text">Перетаскивайте слои для изменения порядка. Двойной щелчок — переименовать.</p>
    </div>
  );
}

function LayerIcon({ el }: { el: DesignElement }) {
  const I = el.type === 'text' ? Type : el.type === 'image' ? ImageIcon : el.type === 'qr' ? QrCode : el.type === 'pattern' ? Grid3x3 : el.type === 'group' ? GroupIcon : Shapes;
  return <I size={14} className="layer-ico" />;
}

function LibraryGrid({ group }: { group: 'icons' | 'stickers' | 'logos' }) {
  const { at } = usePlacement();
  const add = useEditor((s) => s.addElement);
  const [color, setColor] = useState('#1c1e21');
  return (
    <>
      <div className="row">
        <span className="label grow">Цвет</span>
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Цвет элемента" />
      </div>
      <div className="thumb-grid">
        {LIBRARY.filter((l) => l.group === group).map((l) => (
          <button
            key={l.id}
            className="thumb"
            title={l.name}
            onClick={async () => {
              try {
                const a = await importSvgText(l.svg(color), l.name);
                add(newImage(a.id, a.width, a.height, at, group === 'logos' ? 28 : 22, l.name));
              } catch (err) {
                toast((err as Error).message, 'error');
              }
            }}
          >
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(l.svg(color))}`} alt={l.name} />
          </button>
        ))}
      </div>
    </>
  );
}

function LibraryTab() {
  return (
    <div className="col">
      <div className="label">Иконки</div>
      <LibraryGrid group="icons" />
      <div className="label">Стикеры и значки</div>
      <LibraryGrid group="stickers" />
    </div>
  );
}

export function surfaceOf(meta: { surfaces: SurfaceMeta[] }, id: string) {
  return meta.surfaces.find((s) => s.id === id)!;
}
