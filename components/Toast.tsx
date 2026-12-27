import React, { useEffect, useState } from 'react';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem { id: number; message: string; kind: ToastKind }

const EVENT = 'camp:toast';
let nextId = 1;

/** Show a short message at the bottom of the screen. Safe to call from anywhere. */
export const toast = (message: string, kind: ToastKind = 'success') => {
  window.dispatchEvent(new CustomEvent<ToastItem>(EVENT, { detail: { id: nextId++, message, kind } }));
};

const ICONS: Record<ToastKind, string> = {
  success: 'fa-circle-check text-emerald-500',
  error: 'fa-circle-exclamation text-red-500',
  info: 'fa-circle-info text-indigo-500',
};

export const ToastHost: React.FC = () => {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const item = (e as CustomEvent<ToastItem>).detail;
      setItems(prev => [...prev.slice(-2), item]);
      window.setTimeout(() => setItems(prev => prev.filter(t => t.id !== item.id)), item.kind === 'error' ? 6000 : 3500);
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  if (!items.length) return null;
  return (
    <div className="fixed inset-x-0 bottom-24 lg:bottom-6 z-[70] flex flex-col items-center gap-2 px-4 pointer-events-none" role="status" aria-live="polite">
      {items.map(t => (
        <div key={t.id} className="pointer-events-auto flex items-center gap-2.5 max-w-sm rounded-2xl bg-white border border-slate-200 shadow-xl px-4 py-2.5 text-sm font-medium text-slate-700 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <i className={`fa-solid ${ICONS[t.kind]}`}></i>
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
};
