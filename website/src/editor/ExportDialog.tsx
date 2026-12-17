import { useState } from 'react';
import { Download } from 'lucide-react';
import { Modal, toast } from '../components/ui';
import { useEditor } from '../state/editor';
import { exportImage, EXPORT_SIZES } from '../three/exportImage';
import { renderSurface } from '../lib/design/render';
import { downloadBlob, exportProjectFile, safeFileName } from '../lib/project';
import { paperOf } from '../three/materials';
import type { GLHandle } from './Viewport3D';

type Kind = 'image' | 'dieline-png' | 'dieline-svg' | 'project';

export function ExportDialog({ gl, onClose }: { gl: GLHandle | null; onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const meta = useEditor((s) => s.meta)!;
  const surfaceId = useEditor((s) => s.surfaceId);
  const [kind, setKind] = useState<Kind>('image');
  const [size, setSize] = useState('2048');
  const [format, setFormat] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [transparent, setTransparent] = useState(false);
  const [withPaper, setWithPaper] = useState(true);
  const [dpi, setDpi] = useState(300);
  const [busy, setBusy] = useState(false);
  const surface = meta.surfaces.find((s) => s.id === surfaceId)!;
  const base = safeFileName(project.name);

  const renderDieline = (scale: number) => {
    const c = document.createElement('canvas');
    c.width = Math.round(surface.canvas.width * scale);
    c.height = Math.round(surface.canvas.height * scale);
    renderSurface(c.getContext('2d')!, project.surfaces[surfaceId], surface.canvas.width, surface.canvas.height, {
      scale,
      paper: withPaper ? { type: paperOf(project.config, surfaceId), color: project.config.paperColor, tileMM: surface.tileMM } : null,
      inkMode: project.config.inkMode,
    });
    return c;
  };
  const maxDim = Math.max(surface.canvas.width, surface.canvas.height);
  const effDpi = Math.min(dpi, Math.floor((8192 / maxDim) * 25.4));

  const run = async () => {
    setBusy(true);
    try {
      if (kind === 'image') {
        if (!gl) throw new Error('3D-сцена ещё не готова');
        const s = EXPORT_SIZES.find((x) => x.id === size)!;
        const blob = await exportImage(gl.gl, gl.scene, gl.camera, { width: s.w, height: s.h, type: format, transparent: transparent && format === 'image/png' });
        downloadBlob(blob, `${base}_${s.w}x${s.h}.${format === 'image/png' ? 'png' : 'jpg'}`);
      } else if (kind === 'dieline-png') {
        const c = renderDieline(effDpi / 25.4);
        const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Не удалось создать PNG'))), 'image/png'));
        downloadBlob(blob, `${base}_${surface.id}_развёртка_${effDpi}dpi_DEMO.png`);
      } else if (kind === 'dieline-svg') {
        const c = renderDieline(150 / 25.4);
        const png = c.toDataURL('image/png');
        const dl = surface.dieline;
        const W = surface.canvas.width.toFixed(2);
        const H = surface.canvas.height.toFixed(2);
        const paths = (arr: string[], style: string, id: string) => `<g id="${id}" ${style}>${arr.map((d) => `<path d="${d}"/>`).join('')}</g>`;
        const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">
<!-- PACKORA Studio: демонстрационная развёртка «${meta.name}», поверхность «${surface.name}». Не является производственным файлом: для печати необходимы спецификации типографии. -->
<image id="design" x="0" y="0" width="${W}" height="${H}" xlink:href="${png}"/>
${paths(dl.bleed, 'fill="none" stroke="#e6007e" stroke-width="0.25" stroke-dasharray="2 1"', 'bleed')}
${paths(dl.safe, 'fill="none" stroke="#00a651" stroke-width="0.25" stroke-dasharray="2 1"', 'safe')}
${paths(dl.glue, 'fill="#2f6fed" fill-opacity="0.12" stroke="#2f6fed" stroke-width="0.25"', 'glue')}
${paths(dl.fold, 'fill="none" stroke="#2f6fed" stroke-width="0.3" stroke-dasharray="3 1.5"', 'fold')}
${paths(dl.cut, 'fill="none" stroke="#000" stroke-width="0.35"', 'cut')}
</svg>`;
        downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${base}_${surface.id}_развёртка_DEMO.svg`);
      } else {
        downloadBlob(await exportProjectFile(project), `${base}.packora.json`);
      }
      toast('Файл сохранён');
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Экспорт"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Отмена
          </button>
          <button className="btn btn-primary" onClick={() => void run()} disabled={busy} data-testid="export-run">
            <Download size={15} /> {busy ? 'Экспорт…' : 'Скачать'}
          </button>
        </>
      }
    >
      <div className="seg full">
        <button aria-pressed={kind === 'image'} onClick={() => setKind('image')}>
          Изображение
        </button>
        <button aria-pressed={kind === 'dieline-png'} onClick={() => setKind('dieline-png')}>
          Развёртка PNG
        </button>
        <button aria-pressed={kind === 'dieline-svg'} onClick={() => setKind('dieline-svg')}>
          Развёртка SVG
        </button>
        <button aria-pressed={kind === 'project'} onClick={() => setKind('project')}>
          Проект
        </button>
      </div>
      {kind === 'image' && (
        <>
          <p className="hint-text">Кадр текущего ракурса 3D-сцены.</p>
          <div className="grid2">
            <label className="field">
              <span>Разрешение</span>
              <select className="select" value={size} onChange={(e) => setSize(e.target.value)} data-testid="export-size">
                {EXPORT_SIZES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Формат</span>
              <select className="select" value={format} onChange={(e) => setFormat(e.target.value as 'image/png')}>
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPEG</option>
              </select>
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={transparent} disabled={format !== 'image/png'} onChange={(e) => setTransparent(e.target.checked)} />
            <span>Прозрачный фон (только PNG)</span>
          </label>
        </>
      )}
      {(kind === 'dieline-png' || kind === 'dieline-svg') && (
        <>
          <p className="hint-text warn">
            Демонстрационная развёртка поверхности «{surface.name}». Это не производственный файл: перед печатью необходимо получить и подтвердить спецификации типографии.
          </p>
          {kind === 'dieline-png' && (
            <label className="field">
              <span>Разрешение, dpi {effDpi < dpi ? `(ограничено до ${effDpi} dpi размером холста)` : ''}</span>
              <select className="select" value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                <option value={150}>150</option>
                <option value={300}>300</option>
              </select>
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={withPaper} onChange={(e) => setWithPaper(e.target.checked)} />
            <span>Включить имитацию бумаги (для превью)</span>
          </label>
        </>
      )}
      {kind === 'project' && <p className="hint-text">Файл .packora.json содержит все слои, настройки материалов и сцены, а также встроенные изображения. Его можно импортировать на странице «Проекты».</p>}
    </Modal>
  );
}
