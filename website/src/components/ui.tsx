import { useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { X } from 'lucide-react';

// ---------------------------------------------------------------------------
// Тосты
// ---------------------------------------------------------------------------
interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}
export const useToasts = create<{ items: Toast[]; push: (text: string, kind?: Toast['kind']) => void }>((set, get) => ({
  items: [],
  push(text, kind = 'info') {
    const id = Date.now() + Math.random();
    set({ items: [...get().items, { id, text, kind }] });
    setTimeout(() => set({ items: get().items.filter((t) => t.id !== id) }), kind === 'error' ? 5200 : 2600);
  },
}));
export const toast = (text: string, kind: Toast['kind'] = 'info') => useToasts.getState().push(text, kind);

export function Toasts() {
  const items = useToasts((s) => s.items);
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.kind === 'error' ? 'error' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Модальное окно
// ---------------------------------------------------------------------------
export function Modal({ title, children, footer, onClose, width }: { title: string; children: ReactNode; footer?: ReactNode; onClose: () => void; width?: number }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title} style={width ? { width: `min(${width}px, 100%)` } : undefined}>
        <header>
          <span className="grow">{title}</span>
          <button className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={16} />
          </button>
        </header>
        <div className="body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Поля ввода
// ---------------------------------------------------------------------------
export function NumField({ label, value, onChange, step = 1, min, max, suffix, precision = 1, onCommit }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  onCommit?: () => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  precision?: number;
}) {
  const [text, setText] = useState(fmt(value, precision));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(fmt(value, precision));
  }, [value, precision]);
  const commit = (s: string) => {
    let v = parseFloat(s.replace(',', '.'));
    if (Number.isNaN(v)) {
      setText(fmt(value, precision));
      return;
    }
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    onChange(v);
    onCommit?.();
  };
  return (
    <label className="num" title={suffix ? `${label}, ${suffix}` : label}>
      <i>{label}</i>
      <input
        className="input"
        inputMode="decimal"
        value={text}
        onFocus={() => (focused.current = true)}
        onBlur={(e) => {
          focused.current = false;
          commit(e.target.value);
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            let v = value + d;
            if (min !== undefined) v = Math.max(min, v);
            if (max !== undefined) v = Math.min(max, v);
            onChange(v);
            setText(fmt(v, precision));
          }
        }}
      />
    </label>
  );
}

function fmt(v: number, p: number) {
  return Number.isFinite(v) ? String(Math.round(v * 10 ** p) / 10 ** p) : '';
}

export const PALETTE = ['#1c1e21', '#ffffff', '#d4552a', '#e9b44c', '#2f4f46', '#6a8d73', '#2e5aac', '#8fb8de', '#7d2e46', '#f0c6c3', '#5b4636', '#c9b79c'];

export function ColorField({ label, value, onChange, allowNone, palette = PALETTE }: { label?: string; value: string | null; onChange: (v: string | null) => void; allowNone?: boolean; palette?: string[] }) {
  return (
    <div className="field">
      {label && <span>{label}</span>}
      <div className="row" style={{ gap: 6 }}>
        <input type="color" value={value ?? '#ffffff'} onChange={(e) => onChange(e.target.value)} aria-label={label ?? 'Цвет'} />
        <input
          className="input mono"
          style={{ width: 84 }}
          value={value ?? ''}
          placeholder="нет"
          onChange={(e) => {
            const v = e.target.value.trim();
            if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v);
          }}
        />
        {allowNone && (
          <button className="btn btn-sm btn-ghost" onClick={() => onChange(null)} aria-pressed={value === null}>
            Нет
          </button>
        )}
      </div>
      <div className="swatches" style={{ marginTop: 4 }}>
        {palette.map((c) => (
          <button key={c} className="swatch" style={{ background: c }} aria-pressed={value?.toLowerCase() === c} aria-label={c} onClick={() => onChange(c)} />
        ))}
      </div>
    </div>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="psec">
      <header>
        <span>{title}</span>
        {right}
      </header>
      <div className="psec-body">{children}</div>
    </section>
  );
}

export function useClickOutside(ref: React.RefObject<HTMLElement | null>, fn: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) fn();
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, fn]);
}
