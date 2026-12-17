// Тайлящиеся текстуры бумаги для 2D-композитинга (белая и крафт).
import { asset } from '../models';

const imgs: Record<string, HTMLImageElement | null> = { white: null, kraft: null };
const listeners = new Set<() => void>();
let started = false;

export function onPaperLoaded(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadPaperImages() {
  if (started) return;
  started = true;
  const map: Record<string, string> = { white: 'textures/paper_white_color.jpg', kraft: 'textures/kraft_color.jpg' };
  for (const [k, p] of Object.entries(map)) {
    const img = new Image();
    img.onload = () => {
      imgs[k] = img;
      listeners.forEach((f) => f());
    };
    img.src = asset(p);
  }
}

export function getPaperImage(kind: 'white' | 'kraft') {
  if (!started) loadPaperImages();
  return imgs[kind];
}
