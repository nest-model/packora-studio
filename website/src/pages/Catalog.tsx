import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Search, ArrowLeft, ArrowRight } from 'lucide-react';
import { BUSINESS, CATALOG, loadModelIndex, previewUrl, type BusinessCategory } from '../lib/models';
import { ModelPreview } from '../components/ModelPreview';
import type { PaperType } from '../lib/types';

const PAPER_LABEL: Record<PaperType, string> = { white: 'Белая', kraft: 'Крафт', color: 'Цветная' };

export default function Catalog() {
  const { modelId } = useParams();
  const [ids, setIds] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [params] = useSearchParams();
  const [cat, setCat] = useState<BusinessCategory | 'all'>(() => (BUSINESS.some((b) => b.id === params.get('cat')) ? (params.get('cat') as BusinessCategory) : 'all'));
  const [mat, setMat] = useState<PaperType | 'all'>('all');
  useEffect(() => {
    void loadModelIndex().then(setIds);
    document.title = 'Каталог упаковки — PACKORA Studio';
  }, []);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return ids.filter((id) => {
      const c = CATALOG[id];
      if (cat !== 'all' && !c.business.includes(cat)) return false;
      if (mat !== 'all' && !c.materials.includes(mat)) return false;
      if (s && ![c.title, c.short, c.description, ...c.tags].join(' ').toLowerCase().includes(s)) return false;
      return true;
    });
  }, [ids, q, cat, mat]);

  if (modelId && CATALOG[modelId]) return <ModelDetail id={modelId} />;

  return (
    <main className="page catalog">
      <div className="page-head">
        <div>
          <h1>Каталог упаковки</h1>
          <p className="muted">Каждая модель — настоящая 3D-геометрия с толщиной материала, линиями сгиба и точной UV-развёрткой. В каталоге только готовые и проверенные модели.</p>
        </div>
      </div>
      <div className="filters">
        <label className="search">
          <Search size={15} />
          <input className="input" placeholder="Поиск: стакан, пицца, пакет…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="catalog-search" />
        </label>
        <div className="chips">
          <button className="chip" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
            Все
          </button>
          {BUSINESS.map((b) => (
            <button key={b.id} className="chip" aria-pressed={cat === b.id} onClick={() => setCat(b.id)}>
              {b.label}
            </button>
          ))}
        </div>
        <select className="select" style={{ width: 170 }} value={mat} onChange={(e) => setMat(e.target.value as PaperType | 'all')} aria-label="Материал">
          <option value="all">Любой материал</option>
          <option value="white">Белая бумага/картон</option>
          <option value="kraft">Крафт</option>
          <option value="color">Цветная основа</option>
        </select>
      </div>
      <div className="card-grid">
        {list.map((id) => (
          <Link key={id} to={`/catalog/${id}`} className="model-card" data-testid={`card-${id}`}>
            <div className="mc-img">
              <img src={previewUrl(id, 'white')} alt={CATALOG[id].title} loading="lazy" />
              <img className="alt" src={previewUrl(id, 'brand')} alt="" loading="lazy" />
            </div>
            <div className="mc-body">
              <strong>{CATALOG[id].title}</strong>
              <span className="muted">{CATALOG[id].sizes[0].label}</span>
              <div className="mc-tags">
                {CATALOG[id].materials.map((m) => (
                  <span key={m} className="badge">
                    {PAPER_LABEL[m]}
                  </span>
                ))}
              </div>
            </div>
          </Link>
        ))}
        {!list.length && ids.length > 0 && <p className="muted">Ничего не найдено. Измените условия поиска.</p>}
      </div>
    </main>
  );
}

function ModelDetail({ id }: { id: string }) {
  const c = CATALOG[id];
  const navigate = useNavigate();
  const [size, setSize] = useState(c.sizes[0].id);
  const [paper, setPaper] = useState<PaperType>(c.materials.includes('kraft') && id === 'paper_bag' ? 'kraft' : 'white');
  const config = useMemo(() => ({ paper, sizeId: size }), [paper, size]);
  useEffect(() => {
    document.title = `${c.title} — PACKORA Studio`;
  }, [c.title]);
  return (
    <main className="page detail">
      <Link to="/catalog" className="back-link">
        <ArrowLeft size={15} /> Каталог
      </Link>
      <div className="detail-grid">
        <div className="detail-view">
          <ModelPreview modelId={id} config={config} lighting="soft" autoRotate={false} maxTex={1024} />
          <span className="detail-hint">Вращайте модель мышью · колесо — масштаб</span>
        </div>
        <aside className="detail-side">
          <h1>{c.title}</h1>
          <p className="muted">{c.description}</p>
          <label className="field">
            <span>Размер</span>
            <select className="select" value={size} onChange={(e) => setSize(e.target.value)}>
              {c.sizes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.note ? ` — ${s.note}` : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>Материал</span>
            <div className="seg full">
              {c.materials.map((m) => (
                <button key={m} aria-pressed={paper === m} onClick={() => setPaper(m)}>
                  {PAPER_LABEL[m]}
                </button>
              ))}
            </div>
          </div>
          <div className="chips">
            {c.business.map((b) => (
              <span key={b} className="badge">
                {BUSINESS.find((x) => x.id === b)?.label}
              </span>
            ))}
          </div>
          <button className="btn btn-accent btn-lg" onClick={() => navigate(`/editor/new/${id}?paper=${paper}&size=${size}`)} data-testid="create-from-model">
            Создать проект на основе модели <ArrowRight size={16} />
          </button>
          <p className="hint-text">Размеры указаны для демонстрационной модели. Для производства необходимы спецификации конкретной типографии.</p>
        </aside>
      </div>
    </main>
  );
}
