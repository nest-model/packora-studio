// Шрифты для дизайна (локальные, Fontsource, лицензия OFL; с кириллицей).
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/playfair-display/400-italic.css';
import '@fontsource/oswald/400.css';
import '@fontsource/oswald/600.css';
import '@fontsource/roboto-slab/400.css';
import '@fontsource/roboto-slab/700.css';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/700.css';
import '@fontsource/unbounded/400.css';
import '@fontsource/unbounded/700.css';
import '@fontsource/jetbrains-mono/400.css';

export const DESIGN_FONTS: { family: string; label: string; weights: number[] }[] = [
  { family: 'Manrope', label: 'Manrope', weights: [400, 600, 700, 800] },
  { family: 'Inter', label: 'Inter', weights: [400, 500, 600, 700] },
  { family: 'Montserrat', label: 'Montserrat', weights: [400, 600, 800] },
  { family: 'Playfair Display', label: 'Playfair Display', weights: [400, 700] },
  { family: 'Oswald', label: 'Oswald', weights: [400, 600] },
  { family: 'Roboto Slab', label: 'Roboto Slab', weights: [400, 700] },
  { family: 'Caveat', label: 'Caveat', weights: [400, 700] },
  { family: 'Unbounded', label: 'Unbounded', weights: [400, 700] },
  { family: 'JetBrains Mono', label: 'JetBrains Mono', weights: [400] },
];

/** Предзагрузка всех начертаний, чтобы Canvas сразу рисовал нужным шрифтом */
export function preloadDesignFonts() {
  if (!document.fonts) return Promise.resolve();
  const jobs: Promise<unknown>[] = [];
  for (const f of DESIGN_FONTS)
    for (const w of f.weights) jobs.push(document.fonts.load(`${w} 32px "${f.family}"`, 'АаZz').catch(() => null));
  jobs.push(document.fonts.load(`italic 400 32px "Playfair Display"`, 'Аа').catch(() => null));
  return Promise.all(jobs);
}
