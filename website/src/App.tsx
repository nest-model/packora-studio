import { lazy, Suspense, type ReactNode } from 'react';
import { HashRouter, Route, Routes, NavLink, Link, useLocation } from 'react-router-dom';
import { Toasts } from './components/ui';
import { Logo } from './editor/Logo';
import { useT } from './i18n';

// Маршрутизация через hash: страницы корректно открываются после перезагрузки
// на любом статическом хостинге (GitHub Pages), без серверных правил.
const Home = lazy(() => import('./pages/Home'));
const Catalog = lazy(() => import('./pages/Catalog'));
const Projects = lazy(() => import('./pages/Projects'));
const EditorPage = lazy(() => import('./editor/EditorPage').then((m) => ({ default: m.EditorPage })));
const BrandStudio = lazy(() => import('./pages/BrandStudio'));
const PhotoStudio = lazy(() => import('./pages/PhotoStudio'));
const MotionStudio = lazy(() => import('./pages/MotionStudio'));
const Pricing = lazy(() => import('./pages/Pricing'));
// Разделы появляются в навигации только после реализации и проверки
const READY_SECTIONS = { brand: false, photo: false, motion: false, pricing: false };

const DevTexture = lazy(() => import('./pages/DevTexture'));

function Loading() {
  return (
    <div className="page-center">
      <div className="spinner" />
    </div>
  );
}

export function SiteHeader() {
  const t = useT();
  return (
    <header className="site-header">
      <Link to="/" className="site-logo">
        <Logo size={24} />
        <span>PACKORA</span>
        <em>Studio</em>
      </Link>
      <nav className="site-nav">
        <NavLink to="/catalog">{t('Каталог')}</NavLink>
        {READY_SECTIONS.brand && <NavLink to="/brand">Brand Studio</NavLink>}
        {READY_SECTIONS.photo && <NavLink to="/photo">Photo Studio</NavLink>}
        {READY_SECTIONS.motion && <NavLink to="/motion">Motion Studio</NavLink>}
        {READY_SECTIONS.pricing && <NavLink to="/pricing">Тираж</NavLink>}
        <NavLink to="/projects">{t('Проекты')}</NavLink>
      </nav>
      <Link to="/catalog" className="btn btn-primary site-cta">
        {t('Создать проект')}
      </Link>
    </header>
  );
}

function Shell({ children, full }: { children: ReactNode; full?: boolean }) {
  return (
    <div className={`site ${full ? 'full' : ''}`}>
      <SiteHeader />
      {children}
    </div>
  );
}

function NotFound() {
  const loc = useLocation();
  return (
    <Shell>
      <div className="page-center">
        <h2>Страница не найдена</h2>
        <p className="muted">{loc.pathname}</p>
        <Link className="btn" to="/">
          На главную
        </Link>
      </div>
    </Shell>
  );
}

export function App() {
  return (
    <HashRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Shell><Home /></Shell>} />
          <Route path="/catalog" element={<Shell><Catalog /></Shell>} />
          <Route path="/catalog/:modelId" element={<Shell><Catalog /></Shell>} />
          <Route path="/projects" element={<Shell><Projects /></Shell>} />
          <Route path="/brand" element={<Shell><BrandStudio /></Shell>} />
          <Route path="/photo" element={<Shell full><PhotoStudio /></Shell>} />
          <Route path="/motion" element={<Shell full><MotionStudio /></Shell>} />
          <Route path="/pricing" element={<Shell><Pricing /></Shell>} />
          <Route path="/editor/new/:modelId" element={<EditorPage />} />
          <Route path="/editor/:id" element={<EditorPage />} />
          <Route path="/dev/texture" element={<DevTexture />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Toasts />
    </HashRouter>
  );
}
