/**
 * "Point at something": pick a part of the page for a feedback report.
 *
 * Reports are filed on a PUBLIC GitHub repo, so only structure is recorded: the kind of element, its
 * aria-label / title / placeholder (interface wording written in code), and where it sits in the page.
 * The text actually shown on it is never read, because it can be a song title or a person's name.
 */

/** Parts of the feedback UI itself, and the highlight box, are never pickable. */
/** The header Feedback button is skipped too, so it can still close the panel (and with it, picking). */
export const POINTER_SKIP = '[aria-label="Feedback"], [data-camp-pointer]';

const PICKABLE = 'button, a, input, select, textarea, img, h1, h2, h3, h4, label, [role="button"], [role="tab"], [role="slider"]';

export function pickable(target: EventTarget | null): Element | null {
  const el = target instanceof Element ? target : null;
  if (!el || el === document.body || el === document.documentElement || el.closest(POINTER_SKIP)) return null;
  return el.closest(PICKABLE) || el;
}

/** A selector for the element that matches it and nothing else, kept short. */
export function cssPath(el: Element): string {
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur !== document.body && parts.length < 9) {
    if (cur.id) { parts.unshift(`#${CSS.escape(cur.id)}`); break; }
    let seg = cur.tagName.toLowerCase();
    const parent: Element | null = cur.parentElement;
    if (parent) {
      const same = Array.from(parent.children).filter(c => c.tagName === cur!.tagName);
      if (same.length > 1) seg += `:nth-of-type(${same.indexOf(cur) + 1})`;
    }
    parts.unshift(seg);
    const path = parts.join(' > ');
    try { if (document.querySelectorAll(path).length === 1 && document.querySelector(path) === el) return path; } catch { /* keep climbing */ }
    cur = parent;
  }
  return parts.join(' > ');
}

function kindOf(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role');
  if (role === 'tab') return 'tab';
  if (tag === 'button' || role === 'button') return 'button';
  if (tag === 'a') return 'link';
  if (tag === 'input' || tag === 'textarea') return 'field';
  if (tag === 'select') return 'dropdown';
  if (tag === 'img') return 'image';
  if (/^h[1-4]$/.test(tag)) return 'heading';
  if (tag === 'label') return 'label';
  return 'part of the page';
}

export interface PickedElement { label: string; path: string; line: string }

export function describeElement(el: Element): PickedElement {
  const raw = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || '';
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, 60);
  const label = name ? `${kindOf(el)} “${name}”` : kindOf(el);
  const path = cssPath(el);
  return { label, path, line: `Element: ${label} — ${path}` };
}

const ELEMENT_LINE = /^Element: (.+?) — (.+?)[ \t]*$/m;
export const parseElement = (body: string): { label: string; path: string } | null => {
  const m = body.match(ELEMENT_LINE);
  return m ? { label: m[1], path: m[2] } : null;
};
export const ELEMENT_LINE_RE = ELEMENT_LINE;

/** Briefly outline an element on the page. Returns false when it can't be found. */
export function flashElement(path: string, ms = 2200): boolean {
  let el: Element | null = null;
  try { el = document.querySelector(path); } catch { el = null; }
  if (!el) return false;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const box = document.createElement('div');
  box.setAttribute('data-camp-pointer', '');
  Object.assign(box.style, { position: 'fixed', zIndex: '50000', pointerEvents: 'none', border: '2px solid var(--accent)', borderRadius: '8px', boxShadow: '0 0 0 6px color-mix(in srgb, var(--accent) 22%, transparent)', transition: 'opacity .4s' });
  document.body.appendChild(box);
  const place = () => { const r = el!.getBoundingClientRect(); Object.assign(box.style, { left: r.left - 3 + 'px', top: r.top - 3 + 'px', width: r.width + 6 + 'px', height: r.height + 6 + 'px' }); };
  place();
  const t = window.setInterval(place, 50);
  window.setTimeout(() => { box.style.opacity = '0'; }, ms);
  window.setTimeout(() => { window.clearInterval(t); box.remove(); }, ms + 450);
  return true;
}
