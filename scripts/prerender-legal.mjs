/**
 * After `vite build`: writes dist/privacy.html and dist/terms.html, the app's index.html
 * with the page's text already in the markup, so crawlers (Google's OAuth consent-screen
 * review among them) and readers without JavaScript see the real policy. The assets
 * server serves /privacy and /terms from these files; in a browser the app then takes over
 * and draws the same page. The text comes from views/LegalPage.tsx, so there's one copy.
 */
import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const origin = 'https://camp.themichaelwarren.com';

const PAGES = {
  privacy: { title: 'Privacy · Camp', description: "What Camp collects when you visit or sign in with Google, and what it does with it." },
  terms: { title: 'Terms of use · Camp', description: "The terms for using Camp, an invite-only songwriting camp." },
};

// Bundle LegalPage (React stays external, resolved from node_modules) into a throwaway file
const tmpDir = path.join(root, 'node_modules', '.cache', 'prerender');
await mkdir(tmpDir, { recursive: true });
const out = path.join(tmpDir, 'legal.mjs');
await build({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import LegalPage from './views/LegalPage';
      export const render = page => renderToStaticMarkup(React.createElement(LegalPage, { page, onBack() {} }));
    `,
    resolveDir: root,
    loader: 'tsx',
  },
  outfile: out,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'warning',
});
const { render } = await import(pathToFileURL(out).href);

const shell = await readFile(path.join(dist, 'index.html'), 'utf8');
const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function swap(html, pattern, replacement, what) {
  if (!pattern.test(html)) throw new Error(`prerender-legal: ${what} not found in dist/index.html`);
  return html.replace(pattern, () => replacement);
}

for (const [page, meta] of Object.entries(PAGES)) {
  let html = shell;
  html = swap(html, /<div id="root"><\/div>/, `<div id="root">${render(page)}</div>`, 'root element');
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${meta.title}</title>`, 'title');
  html = swap(html, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(meta.description)}">`, 'description');
  html = swap(html, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${attr(meta.title)}">`, 'og:title');
  html = swap(html, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${attr(meta.description)}">`, 'og:description');
  html = swap(html, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${origin}/${page}">`, 'og:url');
  await writeFile(path.join(dist, `${page}.html`), html);
  console.log(`prerendered dist/${page}.html (${html.length} bytes)`);
}

await rm(tmpDir, { recursive: true, force: true });
