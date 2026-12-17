import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Box, Download, FolderOpen, Layers, MousePointer2, PenTool, Ruler, ScanLine, Type } from 'lucide-react';
import { ModelPreview } from '../components/ModelPreview';
import { BUSINESS, CATALOG, asset, loadModelIndex, previewUrl } from '../lib/models';
import { useBrandDesign } from '../lib/design/useBrandDesign';
import { localProjects } from '../lib/storage/db';
import type { PaperType, Project } from '../lib/types';

type Look = 'brand' | 'white' | 'kraft';
const LOOKS: { id: Look; label: string }[] = [
  { id: 'brand', label: 'С брендом' },
  { id: 'white', label: 'Белый' },
  { id: 'kraft', label: 'Крафт' },
];

const SHOWCASE = [
  { src: 'renders/cup_350/brand_threequarter.webp', caption: 'Фирменный стакан с холдером' },
  { src: 'renders/cup_350/kraft_open.webp', caption: 'Крафт, крышка снята' },
  { src: 'renders/cup_350/dark_threequarter.webp', caption: 'Тёмная студия' },
  { src: 'renders/cup_350/uvtest_front.webp', caption: 'Проверка UV-развёртки' },
];

const FEATURES = [
  { icon: Type, title: 'Текст, логотипы, фигуры', text: 'PNG, JPEG, WebP и безопасный SVG. Слои, группы, выравнивание, привязки.' },
  { icon: ScanLine, title: 'Печать по UV, а не наклейка', text: 'Дизайн рисуется прямо в текстуру по развёртке — элемент огибает конус и сгибы.' },
  { icon: Ruler, title: 'Развёртка в миллиметрах', text: 'Линии реза, сгиба, вылета, безопасной зоны и склейки. 2D и 3D синхронны.' },
  { icon: MousePointer2, title: 'Перетаскивание по модели', text: 'Выберите элемент и двигайте его прямо по поверхности упаковки в 3D.' },
  { icon: Layers, title: 'Материалы и свет', text: 'Белая бумага, крафт, цветная основа; матовое, soft-touch и глянцевое покрытие.' },
  { icon: Download, title: 'Экспорт', text: 'Изображения до 4K с прозрачным фоном, демо-развёртка PNG/SVG, файл проекта.' },
];

export default function Home() {
  const [look, setLook] = useState<Look>('brand');
  const [ids, setIds] = useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const brand = useBrandDesign('cup_350', 'bold');
  useEffect(() => {
    document.title = 'PACKORA Studio — дизайн упаковки в 3D';
    void loadModelIndex().then(setIds);
    void localProjects
      .list()
      .then((p) => setProjects(p.slice(0, 4)))
      .catch(() => setProjects([]));
  }, []);
  const config = useMemo(
    () => ({ paper: (look === 'kraft' ? 'kraft' : 'white') as PaperType, parts: { lid: true, sleeve: look === 'brand' } }),
    [look],
  );

  return (
    <main className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Платформа дизайна упаковки</p>
          <h1>Брендированная упаковка в 3D — до того, как её напечатают</h1>
          <p className="lead">
            Выберите модель, нанесите логотип и текст прямо на поверхность, проверьте развёртку и сохраните готовые изображения. Всё работает в браузере, без
            установки.
          </p>
          <div className="hero-cta">
            <Link className="btn btn-primary btn-lg" to="/editor/new/cup_350" data-testid="hero-create">
              Создать дизайн стакана <ArrowRight size={16} />
            </Link>
            <Link className="btn btn-lg" to="/catalog">
              Открыть каталог
            </Link>
          </div>
          <dl className="hero-facts">
            <div>
              <dt>Модели</dt>
              <dd>сделаны в Blender, с толщиной и сгибами</dd>
            </div>
            <div>
              <dt>Развёртки</dt>
              <dd>точные, в миллиметрах</dd>
            </div>
            <div>
              <dt>Проекты</dt>
              <dd>хранятся у вас в браузере</dd>
            </div>
          </dl>
        </div>
        <div className="hero-stage">
          <ModelPreview
            modelId="cup_350"
            className="hero-3d"
            config={config}
            surfaces={look === 'brand' ? brand : undefined}
            maxTex={2048}
            autoRotate
          />
          <div className="hero-looks seg" role="group" aria-label="Вариант оформления">
            {LOOKS.map((l) => (
              <button key={l.id} aria-pressed={look === l.id} onClick={() => setLook(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="hero-note muted">Живая 3D-модель: вращайте мышью или пальцем</p>
        </div>
      </section>

      <section className="home-sec">
        <div className="sec-head">
          <h2>Готовые модели</h2>
          <Link to="/catalog" className="link-more">
            Весь каталог <ArrowRight size={14} />
          </Link>
        </div>
        <div className="card-grid">
          {ids.map((id) => (
            <Link key={id} to={`/catalog/${id}`} className="model-card">
              <div className="mc-img">
                <img src={previewUrl(id, 'white')} alt={CATALOG[id].title} loading="lazy" />
                <img className="alt" src={previewUrl(id, 'brand')} alt="" loading="lazy" />
              </div>
              <div className="mc-body">
                <strong>{CATALOG[id].title}</strong>
                <span className="muted">{CATALOG[id].sizes[0].label}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-sec">
        <div className="sec-head">
          <h2>Примеры брендирования</h2>
          <span className="muted">Рендеры Blender Cycles из тех же моделей, что и в редакторе</span>
        </div>
        <div className="showcase">
          {SHOWCASE.map((s) => (
            <figure key={s.src}>
              <img src={asset(s.src)} alt={s.caption} loading="lazy" />
              <figcaption>{s.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="home-sec">
        <div className="sec-head">
          <h2>Возможности редактора</h2>
        </div>
        <div className="features">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature">
              <f.icon size={20} strokeWidth={1.6} />
              <h3>{f.title}</h3>
              <p className="muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {projects.length > 0 && (
        <section className="home-sec">
          <div className="sec-head">
            <h2>Ваши проекты</h2>
            <Link to="/projects" className="link-more">
              Все проекты <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-grid projects-mini">
            {projects.map((p) => (
              <Link key={p.id} to={`/editor/${p.id}`} className="model-card">
                <div className="mc-img">{p.thumbnail ? <img src={p.thumbnail} alt={p.name} /> : <FolderOpen size={28} />}</div>
                <div className="mc-body">
                  <strong>{p.name}</strong>
                  <span className="muted">{new Date(p.updatedAt).toLocaleDateString('ru-RU')}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="home-sec">
        <div className="sec-head">
          <h2>Для какого бизнеса</h2>
        </div>
        <div className="biz">
          {BUSINESS.map((b) => (
            <Link key={b.id} to={`/catalog?cat=${b.id}`} className="biz-item">
              <strong>{b.label}</strong>
              <span className="muted">{b.hint}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-cta">
        <div>
          <h2>Начните с модели и своего логотипа</h2>
          <p className="muted">Проект сохраняется автоматически в этом браузере. Его можно экспортировать в файл и открыть на другом компьютере.</p>
        </div>
        <div className="hero-cta">
          <Link className="btn btn-primary btn-lg" to="/catalog">
            <Box size={16} /> Выбрать модель
          </Link>
          <Link className="btn btn-lg" to="/projects">
            <PenTool size={16} /> Мои проекты
          </Link>
        </div>
      </section>
      <footer className="site-foot muted">
        PACKORA Studio · демонстрационная версия · цены и развёртки носят ознакомительный характер
      </footer>
    </main>
  );
}
