import { useMemo } from 'react';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  Copy,
  Trash2,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  Group,
  Ungroup,
  FlipHorizontal,
  FlipVertical,
  Bold,
  Italic,
  Underline,
  CaseUpper,
  ChevronsRight,
  Compass,
} from 'lucide-react';
import { useEditor } from '../state/editor';
import type { DesignElement, ImageElement, PatternElement, QrElement, ShapeElement, TextElement, PaperType } from '../lib/types';
import { ColorField, NumField, Section } from '../components/ui';
import { DESIGN_FONTS } from '../lib/fonts';
import { PATTERNS } from '../lib/design/render';
import { uprightRotation } from '../lib/design/wrap';
import { FINISHES } from '../three/materials';
import { LIGHTING } from '../three/Stage';
import { CATALOG } from '../lib/models';
import { QUALITY, useSettings, type Quality } from '../state/settings';

export function RightPanel() {
  const project = useEditor((s) => s.project)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const selection = useEditor((s) => s.selection);
  const setUI = useEditor((s) => s.setUI);
  const selected = useMemo(() => (project.surfaces[surfaceId]?.elements ?? []).filter((e) => selection.includes(e.id)), [project, surfaceId, selection]);
  const title = selected.length > 1 ? `Выбрано: ${selected.length}` : selected[0] ? typeLabel(selected[0]) : 'Упаковка';
  return (
    <aside className="rpanel" aria-label="Свойства" data-testid="properties">
      <header className="panel-head">
        <span>{title}</span>
        <button className="icon-btn" onClick={() => setUI({ rightOpen: false })} title="Свернуть панель">
          <ChevronsRight size={16} />
        </button>
      </header>
      <div className="rpanel-body scroll">
        {selected.length === 0 && <PackageProps />}
        {selected.length > 1 && <MultiProps />}
        {selected.length === 1 && <ElementProps el={selected[0]} />}
      </div>
    </aside>
  );
}

function typeLabel(e: DesignElement) {
  return { text: 'Текст', image: 'Изображение', shape: 'Фигура', qr: 'QR-код', pattern: 'Паттерн', group: 'Группа' }[e.type];
}

// ---------------------------------------------------------------------------
// Упаковка
// ---------------------------------------------------------------------------
const LID_COLORS = [
  { c: '#1b1c1e', n: 'Чёрная' },
  { c: '#f4f4f1', n: 'Белая' },
  { c: '#6b4f3a', n: 'Коричневая' },
  { c: '#2f4f46', n: 'Зелёная' },
  { c: 'clear', n: 'Прозрачная' },
];

function PackageProps() {
  const meta = useEditor((s) => s.meta)!;
  const project = useEditor((s) => s.project)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const st = useEditor.getState();
  const cfg = project.config;
  const cat = CATALOG[meta.id];
  const hasLid = Object.values(meta.materials).some((m) => m.role === 'lid');
  const surface = meta.surfaces.find((s) => s.id === surfaceId)!;
  const surfacePaper = cfg.surfacePaper?.[surfaceId];
  const quality = useSettings((s) => s.quality);
  const setQuality = useSettings((s) => s.setQuality);
  const isFilm = meta.id === 'doypack';
  const paperLabel = (p: PaperType) => (isFilm ? { white: 'Белая плёнка', kraft: 'Крафт-ламинат', color: 'Цветная' }[p] : { white: 'Белая', kraft: 'Крафт', color: 'Цветная' }[p]);

  return (
    <>
      <Section title="Модель">
        <div className="info-grid">
          <span>Модель</span>
          <strong>{cat?.title ?? meta.name}</strong>
          {Object.entries(meta.dimensions)
            .slice(0, 4)
            .map(([k, v]) => (
              <DimRow key={k} k={k} v={v} />
            ))}
        </div>
        {cat && cat.sizes.length > 1 && (
          <label className="field">
            <span>Размер</span>
            <select className="select" value={cfg.sizeId} onChange={(e) => st.setConfig({ sizeId: e.target.value })}>
              {cat.sizes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.note ? ` (${s.note})` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {meta.note && <p className="hint-text">{meta.note}</p>}
      </Section>
      <Section title={isFilm ? 'Плёнка' : 'Материал'}>
        <div className="seg full" role="group" aria-label="Тип бумаги">
          {(['white', 'kraft', 'color'] as PaperType[]).map((p) => (
            <button key={p} aria-pressed={cfg.paper === p} onClick={() => st.setConfig({ paper: p })} data-testid={`paper-${p}`}>
              {paperLabel(p)}
            </button>
          ))}
        </div>
        {cfg.paper === 'color' && <ColorField label="Цвет основы" value={cfg.paperColor} onChange={(v) => v && st.setConfig({ paperColor: v })} />}
        <div className="field">
          <span>Покрытие</span>
          <div className="seg full">
            {FINISHES.map((f) => (
              <button key={f.id} aria-pressed={cfg.finish === f.id} onClick={() => st.setConfig({ finish: f.id })}>
                {f.name}
              </button>
            ))}
          </div>
        </div>
        {(cfg.paper === 'kraft' || surfacePaper === 'kraft') && (
          <label className="check">
            <input type="checkbox" checked={cfg.inkMode === 'multiply'} onChange={(e) => st.setConfig({ inkMode: e.target.checked ? 'multiply' : 'normal' })} />
            <span>Печать без белой подложки (краска просвечивает крафт)</span>
          </label>
        )}
        {meta.surfaces.length > 1 && (
          <label className="field">
            <span>Материал поверхности «{surface.name}»</span>
            <select
              className="select"
              value={surfacePaper ?? 'inherit'}
              onChange={(e) => {
                const v = e.target.value;
                const sp = { ...(cfg.surfacePaper ?? {}) };
                if (v === 'inherit') delete sp[surfaceId];
                else sp[surfaceId] = v as PaperType;
                st.setConfig({ surfacePaper: sp });
              }}
            >
              <option value="inherit">Как у упаковки</option>
              <option value="white">Белая</option>
              <option value="kraft">Крафт</option>
              <option value="color">Цветная</option>
            </select>
          </label>
        )}
        <ColorField label="Фон поверхности (печать)" value={project.surfaces[surfaceId]?.background ?? null} allowNone onChange={(v) => st.update((p) => void (p.surfaces[surfaceId].background = v))} />
      </Section>
      {(hasLid || Object.keys(meta.parts ?? {}).length > 0 || meta.open) && (
        <Section title="Детали">
          {Object.entries(meta.parts ?? {}).map(([k, p]) => (
            <label key={k} className="check">
              <input type="checkbox" checked={!!cfg.parts[k]} onChange={(e) => st.setConfig({ parts: { ...cfg.parts, [k]: e.target.checked } })} data-testid={`part-${k}`} />
              <span>{p.label}</span>
            </label>
          ))}
          {meta.open && (
            <label className="check">
              <input type="checkbox" checked={cfg.open} onChange={(e) => st.setConfig({ open: e.target.checked })} />
              <span>{meta.open.label ?? 'Открыта'}</span>
            </label>
          )}
          {hasLid && (
            <div className="field">
              <span>Цвет крышки</span>
              <div className="swatches">
                {LID_COLORS.map((l) => (
                  <button
                    key={l.c}
                    className={`swatch ${l.c === 'clear' ? 'clear' : ''}`}
                    style={{ background: l.c === 'clear' ? undefined : l.c }}
                    title={l.n}
                    aria-label={l.n}
                    aria-pressed={cfg.lidColor === l.c}
                    onClick={() => st.setConfig({ lidColor: l.c })}
                    data-testid={`lid-${l.c}`}
                  />
                ))}
                <input type="color" value={cfg.lidColor === 'clear' ? '#ffffff' : cfg.lidColor} onChange={(e) => st.setConfig({ lidColor: e.target.value })} aria-label="Свой цвет крышки" />
              </div>
            </div>
          )}
        </Section>
      )}
      <Section title="Сцена">
        <label className="field">
          <span>Освещение</span>
          <select className="select" value={project.scene.lighting} onChange={(e) => st.update((p) => void (p.scene.lighting = e.target.value), { history: false })} data-testid="lighting">
            {LIGHTING.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={project.scene.showShadow} onChange={(e) => st.update((p) => void (p.scene.showShadow = e.target.checked), { history: false })} />
          <span>Контактная тень</span>
        </label>
        <label className="field">
          <span>Качество графики</span>
          <select className="select" value={quality} onChange={(e) => setQuality(e.target.value as Quality)}>
            {(Object.keys(QUALITY) as Quality[]).map((q) => (
              <option key={q} value={q}>
                {QUALITY[q].label} (текстура до {QUALITY[q].texture}px)
              </option>
            ))}
          </select>
        </label>
      </Section>
    </>
  );
}

const DIM_LABELS: Record<string, string> = {
  topDiameter: 'Ø верх',
  bottomDiameter: 'Ø низ',
  height: 'Высота',
  width: 'Ширина',
  depth: 'Глубина',
  length: 'Длина',
  volumeMl: 'Объём, мл',
  paperThickness: 'Толщина',
  gusset: 'Складка',
  boardThickness: 'Картон',
};
function DimRow({ k, v }: { k: string; v: number }) {
  return (
    <>
      <span>{DIM_LABELS[k] ?? k}</span>
      <strong className="mono">{k === 'volumeMl' ? v : `${v} мм`}</strong>
    </>
  );
}

// ---------------------------------------------------------------------------
// Элементы
// ---------------------------------------------------------------------------
function ActionsRow({ el }: { el: DesignElement }) {
  const st = useEditor.getState();
  return (
    <div className="actions-row">
      <button className="icon-btn" title="Дублировать (Ctrl+D)" onClick={() => st.duplicateSelected()}>
        <Copy size={15} />
      </button>
      <button className="icon-btn" title={el.locked ? 'Разблокировать' : 'Заблокировать'} onClick={() => st.toggle(el.id, 'locked')}>
        {el.locked ? <Lock size={15} /> : <Unlock size={15} />}
      </button>
      <button className="icon-btn" title="На передний план" onClick={() => st.reorder('top')}>
        <ChevronsUp size={15} />
      </button>
      <button className="icon-btn" title="Выше" onClick={() => st.reorder('up')}>
        <ArrowUp size={15} />
      </button>
      <button className="icon-btn" title="Ниже" onClick={() => st.reorder('down')}>
        <ArrowDown size={15} />
      </button>
      <button className="icon-btn" title="На задний план" onClick={() => st.reorder('bottom')}>
        <ChevronsDown size={15} />
      </button>
      <span className="grow" />
      <button className="icon-btn danger" title="Удалить (Delete)" onClick={() => st.removeSelected()} data-testid="delete-element">
        <Trash2 size={15} />
      </button>
    </div>
  );
}

function AlignRow() {
  const st = useEditor.getState();
  return (
    <div className="actions-row">
      <button className="icon-btn" title="По левому краю" onClick={() => st.align('left')}>
        <AlignStartVertical size={15} />
      </button>
      <button className="icon-btn" title="По центру (горизонталь)" onClick={() => st.align('hcenter')}>
        <AlignCenterVertical size={15} />
      </button>
      <button className="icon-btn" title="По правому краю" onClick={() => st.align('right')}>
        <AlignEndVertical size={15} />
      </button>
      <button className="icon-btn" title="По верху" onClick={() => st.align('top')}>
        <AlignStartHorizontal size={15} />
      </button>
      <button className="icon-btn" title="По центру (вертикаль)" onClick={() => st.align('vcenter')}>
        <AlignCenterHorizontal size={15} />
      </button>
      <button className="icon-btn" title="По низу" onClick={() => st.align('bottom')}>
        <AlignEndHorizontal size={15} />
      </button>
    </div>
  );
}

function TransformProps({ el, sizeEditable = true }: { el: DesignElement; sizeEditable?: boolean }) {
  const st = useEditor.getState();
  const meta = useEditor((s) => s.meta)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const surface = meta.surfaces.find((s) => s.id === surfaceId)!;
  const up = uprightRotation(surface, el.x, el.y);
  const set = (patch: Partial<DesignElement>) => st.updateElement(el.id, patch);
  const keep = (el.type === 'image' && el.keepAspect) || el.type === 'qr' || el.type === 'group';
  return (
    <Section title="Положение и размер">
      <div className="grid2">
        <NumField label="X" value={el.x} onChange={(x) => set({ x })} suffix="мм" />
        <NumField label="Y" value={el.y} onChange={(y) => set({ y })} suffix="мм" />
        {sizeEditable && (
          <>
            <NumField label="Ш" value={el.w} min={0.5} onChange={(w) => set(keep ? { w, h: (el.h * w) / el.w } : { w })} suffix="мм" />
            <NumField label="В" value={el.h} min={0.5} onChange={(h) => set(keep ? { h, w: (el.w * h) / el.h } : { h })} suffix="мм" />
          </>
        )}
        <NumField label="°" value={el.rotation} onChange={(rotation) => set({ rotation })} suffix="градусы" />
        <NumField label="%" value={Math.round(el.opacity * 100)} min={0} max={100} precision={0} onChange={(o) => set({ opacity: o / 100 })} suffix="прозрачность" />
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn btn-sm" onClick={() => set({ flipX: !el.flipX })} aria-pressed={!!el.flipX}>
          <FlipHorizontal size={14} /> Отразить
        </button>
        <button className="btn btn-sm" onClick={() => set({ flipY: !el.flipY })} aria-pressed={!!el.flipY}>
          <FlipVertical size={14} />
        </button>
        {up !== null && (
          <button className="btn btn-sm" onClick={() => set({ rotation: up })} title="Повернуть элемент вертикально относительно стенки стакана">
            <Compass size={14} /> Вертикально на конусе
          </button>
        )}
      </div>
      <AlignRow />
    </Section>
  );
}

function ElementProps({ el }: { el: DesignElement }) {
  return (
    <>
      <ActionsRow el={el} />
      {el.type === 'text' && <TextProps el={el} />}
      {el.type === 'image' && <ImageProps el={el} />}
      {el.type === 'shape' && <ShapeProps el={el} />}
      {el.type === 'qr' && <QrProps el={el} />}
      {el.type === 'pattern' && <PatternProps el={el} />}
      {el.type === 'group' && (
        <Section title="Группа">
          <button className="btn" onClick={() => useEditor.getState().ungroupSelected()}>
            <Ungroup size={15} /> Разгруппировать
          </button>
        </Section>
      )}
      <TransformProps el={el} sizeEditable={el.type !== 'text'} />
    </>
  );
}

function TextProps({ el }: { el: TextElement }) {
  const st = useEditor.getState();
  const set = (patch: Partial<TextElement>) => st.updateElement(el.id, patch);
  const font = DESIGN_FONTS.find((f) => f.family === el.fontFamily) ?? DESIGN_FONTS[0];
  return (
    <Section title="Текст">
      <textarea className="textarea" rows={2} value={el.text} onChange={(e) => set({ text: e.target.value })} data-testid="text-content" />
      <label className="field">
        <span>Шрифт</span>
        <select
          className="select"
          value={el.fontFamily}
          style={{ fontFamily: el.fontFamily }}
          onChange={(e) => {
            const f = DESIGN_FONTS.find((x) => x.family === e.target.value)!;
            const w = f.weights.includes(el.fontWeight) ? el.fontWeight : f.weights[f.weights.length - 1];
            set({ fontFamily: f.family, fontWeight: w });
          }}
        >
          {DESIGN_FONTS.map((f) => (
            <option key={f.family} value={f.family}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid2">
        <label className="field">
          <span>Начертание</span>
          <select className="select" value={el.fontWeight} onChange={(e) => set({ fontWeight: Number(e.target.value) })}>
            {font.weights.map((w) => (
              <option key={w} value={w}>
                {{ 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extrabold' }[w] ?? w}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>Кегль, мм ({Math.round(el.fontSize / 0.3528)} pt)</span>
          <NumField label="мм" value={el.fontSize} min={0.8} step={0.5} onChange={(fontSize) => set({ fontSize })} />
        </div>
      </div>
      <div className="row">
        <button className="icon-btn" aria-pressed={el.fontWeight >= 700} title="Жирный" onClick={() => set({ fontWeight: el.fontWeight >= 700 ? font.weights[0] : font.weights[font.weights.length - 1] })}>
          <Bold size={15} />
        </button>
        <button className="icon-btn" aria-pressed={el.italic} title="Курсив" onClick={() => set({ italic: !el.italic })}>
          <Italic size={15} />
        </button>
        <button className="icon-btn" aria-pressed={!!el.underline} title="Подчёркивание" onClick={() => set({ underline: !el.underline })}>
          <Underline size={15} />
        </button>
        <button className="icon-btn" aria-pressed={!!el.uppercase} title="Прописные" onClick={() => set({ uppercase: !el.uppercase })}>
          <CaseUpper size={15} />
        </button>
        <span className="grow" />
        <div className="seg">
          {(['left', 'center', 'right'] as const).map((a) => (
            <button key={a} aria-pressed={el.align === a} onClick={() => set({ align: a })} title={{ left: 'Влево', center: 'По центру', right: 'Вправо' }[a]}>
              {a === 'left' ? <AlignLeft size={14} /> : a === 'center' ? <AlignCenter size={14} /> : <AlignRight size={14} />}
            </button>
          ))}
        </div>
      </div>
      <div className="grid2">
        <div className="field">
          <span>Межбуквенный, em</span>
          <NumField label="↔" value={el.letterSpacing} step={0.01} precision={2} onChange={(letterSpacing) => set({ letterSpacing })} />
        </div>
        <div className="field">
          <span>Интерлиньяж</span>
          <NumField label="↕" value={el.lineHeight} step={0.05} min={0.6} precision={2} onChange={(lineHeight) => set({ lineHeight })} />
        </div>
      </div>
      <ColorField label="Цвет" value={el.color} onChange={(v) => v && set({ color: v })} />
    </Section>
  );
}

function ImageProps({ el }: { el: ImageElement }) {
  const st = useEditor.getState();
  const set = (patch: Partial<ImageElement>) => st.updateElement(el.id, patch);
  const c = el.crop;
  const setCrop = (k: keyof typeof c, v: number) => {
    const n = { ...c, [k]: v };
    n.w = Math.min(n.w, 1 - n.x);
    n.h = Math.min(n.h, 1 - n.y);
    // при сохранении пропорций высота элемента следует за обрезкой
    const ratio = (n.w / c.w) * (c.h / n.h);
    set({ crop: n, h: el.keepAspect ? el.h / ratio : el.h });
  };
  return (
    <Section title="Изображение">
      <label className="check">
        <input type="checkbox" checked={el.keepAspect} onChange={(e) => set({ keepAspect: e.target.checked })} />
        <span>Сохранять пропорции</span>
      </label>
      <div className="field">
        <span>Обрезка</span>
        <div className="crop-grid">
          <label>Слева<input type="range" min={0} max={0.9} step={0.01} value={c.x} onChange={(e) => setCrop('x', Number(e.target.value))} /></label>
          <label>Сверху<input type="range" min={0} max={0.9} step={0.01} value={c.y} onChange={(e) => setCrop('y', Number(e.target.value))} /></label>
          <label>Ширина<input type="range" min={0.05} max={1} step={0.01} value={c.w} onChange={(e) => setCrop('w', Number(e.target.value))} /></label>
          <label>Высота<input type="range" min={0.05} max={1} step={0.01} value={c.h} onChange={(e) => setCrop('h', Number(e.target.value))} /></label>
        </div>
        <button className="btn btn-sm" onClick={() => set({ crop: { x: 0, y: 0, w: 1, h: 1 } })}>
          Сбросить обрезку
        </button>
      </div>
      <ColorField label="Перекрасить (одноцветный логотип)" value={el.tint ?? null} allowNone onChange={(tint) => set({ tint })} />
    </Section>
  );
}

function ShapeProps({ el }: { el: ShapeElement }) {
  const st = useEditor.getState();
  const set = (patch: Partial<ShapeElement>) => st.updateElement(el.id, patch);
  return (
    <Section title="Фигура">
      {el.shape !== 'line' && <ColorField label="Заливка" value={el.fill} allowNone onChange={(fill) => set({ fill })} />}
      <ColorField label="Обводка" value={el.stroke} allowNone onChange={(stroke) => set({ stroke })} />
      <div className="grid2">
        <div className="field">
          <span>Толщина обводки, мм</span>
          <NumField label="—" value={el.strokeWidth} min={0} step={0.1} precision={2} onChange={(strokeWidth) => set({ strokeWidth })} />
        </div>
        {el.shape === 'rect' && (
          <div className="field">
            <span>Скругление, мм</span>
            <NumField label="◜" value={el.radius} min={0} step={0.5} onChange={(radius) => set({ radius })} />
          </div>
        )}
        {(el.shape === 'polygon' || el.shape === 'star') && (
          <div className="field">
            <span>{el.shape === 'star' ? 'Лучи' : 'Стороны'}</span>
            <NumField label="#" value={el.sides ?? 5} min={3} max={24} precision={0} onChange={(sides) => set({ sides: Math.round(sides) })} />
          </div>
        )}
      </div>
    </Section>
  );
}

function QrProps({ el }: { el: QrElement }) {
  const st = useEditor.getState();
  const set = (patch: Partial<QrElement>) => st.updateElement(el.id, patch);
  return (
    <Section title="QR-код">
      <label className="field">
        <span>Содержимое</span>
        <input className="input" value={el.value} onChange={(e) => set({ value: e.target.value })} />
      </label>
      <ColorField label="Цвет модулей" value={el.fg} onChange={(v) => v && set({ fg: v })} />
      <ColorField label="Фон" value={el.bg} allowNone onChange={(bg) => set({ bg })} />
      {el.w < 18 && <p className="hint-text warn">Размер меньше 18 мм — код может плохо считываться.</p>}
    </Section>
  );
}

function PatternProps({ el }: { el: PatternElement }) {
  const st = useEditor.getState();
  const set = (patch: Partial<PatternElement>) => st.updateElement(el.id, patch);
  return (
    <Section title="Паттерн">
      <label className="field">
        <span>Узор</span>
        <select className="select" value={el.pattern} onChange={(e) => set({ pattern: e.target.value })}>
          {PATTERNS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="field">
        <span>Размер ячейки, мм</span>
        <NumField label="▦" value={el.scale} min={1} step={0.5} onChange={(scale) => set({ scale })} />
      </div>
      <ColorField label="Цвет узора" value={el.color1} onChange={(v) => v && set({ color1: v })} />
      <ColorField label="Цвет фона" value={el.color2} onChange={(v) => v && set({ color2: v })} />
    </Section>
  );
}

function MultiProps() {
  const st = useEditor.getState();
  return (
    <>
      <Section title="Выравнивание">
        <AlignRow />
      </Section>
      <Section title="Действия">
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-sm" onClick={() => st.groupSelected()} data-testid="group">
            <Group size={14} /> Сгруппировать
          </button>
          <button className="btn btn-sm" onClick={() => st.duplicateSelected()}>
            <Copy size={14} /> Дублировать
          </button>
          <button className="btn btn-sm" onClick={() => st.removeSelected()}>
            <Trash2 size={14} /> Удалить
          </button>
        </div>
      </Section>
    </>
  );
}
