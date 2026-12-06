import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Tip { text: string; x: number; top: number; bottom: number }

/**
 * Shows any element's `title` as a styled tooltip straight away, instead of the
 * browser's own after a second's delay. Mounted once; works for every `title` in
 * the app. The title moves to `data-tip` on first hover so the native one stays
 * hidden, and icon-only buttons keep it as their aria-label.
 */
const TooltipLayer: React.FC = () => {
  const [tip, setTip] = useState<Tip | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: HTMLElement | null = null;

    const show = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = (e.target as Element | null)?.closest?.('[title],[data-tip]') as HTMLElement | null;
      if (!el || el === current) return;
      const title = el.getAttribute('title');
      if (title) {
        el.setAttribute('data-tip', title);
        el.removeAttribute('title');
        if (!el.hasAttribute('aria-label') && !el.textContent?.trim()) el.setAttribute('aria-label', title);
      }
      const text = el.getAttribute('data-tip');
      if (!text) return;
      current = el;
      const r = el.getBoundingClientRect();
      setTip({ text, x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
    };
    const out = (e: PointerEvent) => {
      if (!current) return;
      const to = e.relatedTarget as Node | null;
      if (to && current.contains(to)) return;
      current = null;
      setTip(null);
    };
    const reset = () => { current = null; setTip(null); };

    document.addEventListener('pointerover', show);
    document.addEventListener('pointerout', out);
    document.addEventListener('pointerdown', reset, true);
    window.addEventListener('scroll', reset, true);
    window.addEventListener('blur', reset);
    return () => {
      document.removeEventListener('pointerover', show);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('pointerdown', reset, true);
      window.removeEventListener('scroll', reset, true);
      window.removeEventListener('blur', reset);
    };
  }, []);

  // Place above the element (below if there's no room), kept inside the window
  useLayoutEffect(() => {
    if (!tip || !ref.current) { setPos(null); return; }
    const { width, height } = ref.current.getBoundingClientRect();
    const gap = 6;
    const left = Math.min(Math.max(8, tip.x - width / 2), window.innerWidth - width - 8);
    const top = tip.top - height - gap >= 4 ? tip.top - height - gap : tip.bottom + gap;
    setPos({ left, top });
  }, [tip]);

  if (!tip) return null;
  return (
    <div
      ref={ref}
      role="tooltip"
      className="camp-tooltip"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      {tip.text}
    </div>
  );
};

export default TooltipLayer;
