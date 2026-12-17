// Настройки качества графики (сохраняются в localStorage).
import { create } from 'zustand';

export type Quality = 'low' | 'medium' | 'high';

export const QUALITY: Record<Quality, { label: string; dpr: number; texture: number; shadows: boolean; envRes: number }> = {
  low: { label: 'Экономное', dpr: 1, texture: 1024, shadows: false, envRes: 128 },
  medium: { label: 'Сбалансированное', dpr: 1.5, texture: 2048, shadows: true, envRes: 256 },
  high: { label: 'Высокое', dpr: 2, texture: 4096, shadows: true, envRes: 512 },
};

function detectDefault(): Quality {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (mobile || mem <= 4) return 'low';
  return 'medium';
}

interface SettingsState {
  quality: Quality;
  setQuality: (q: Quality) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  quality: (localStorage.getItem('packora.quality') as Quality) || detectDefault(),
  setQuality: (quality) => {
    localStorage.setItem('packora.quality', quality);
    set({ quality });
  },
}));
