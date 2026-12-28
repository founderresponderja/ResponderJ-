// Depois do «vite build»: um HTML próprio para cada página pública, com o texto todo, as ligações, o título, a descrição e os
// dados estruturados, para os motores de busca e as IA lerem o site sem JavaScript. O texto sai dos componentes verdadeiros
// (scripts/prerender-entry.tsx): até 28/12/2026 as páginas legais tinham aqui só o título, e nenhuma tinha ligações.
// A Vercel serve estes ficheiros antes da regra que manda tudo para /index.html; o React substitui o conteúdo ao arrancar.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { createServer } from 'vite';
import { structuredData } from './structured-data.mjs';

const site = 'https://www.responderja.pt';
const pages = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'shared/public-pages.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Troca que tem de acontecer: se o index.html mudar de forma, a compilação pára em vez de publicar páginas trocadas. */
function swap(html, pattern, value, what) {
  if (!pattern.test(html)) throw new Error(`Pré-render: não encontrei ${what} no index.html.`);
  return html.replace(pattern, () => value);
}

/** O HTML de cada página pública, a partir do index.html dado. */
export async function renderPages(base) {
  const out = new Map();
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  try {
    const { render, PATHS, BLOG_ARTICLES, PLANS, pageMeta } = await vite.ssrLoadModule('/scripts/prerender-entry.tsx');
    for (const p of ['/', ...PATHS]) {
      const url = `${site}${p}`;
      const meta = pageMeta(p, BLOG_ARTICLES);
      const article = BLOG_ARTICLES.find((a) => p === `/blog/${a.slug}`);
      const [title, description] = [esc(meta.title), esc(meta.description)];
      let html = swap(base, /<title>[^<]*<\/title>/, `<title>${title}</title>`, 'o título');
      const tag = (attr, key, value) => { html = swap(html, new RegExp(`<meta ${attr}="${key}" content="[^"]*"\\s*/?>`), `<meta ${attr}="${key}" content="${value}">`, key); };
      tag('name', 'title', title); tag('name', 'description', description);
      tag('property', 'og:title', title); tag('property', 'og:description', description); tag('property', 'og:url', url);
      tag('name', 'twitter:title', title); tag('name', 'twitter:description', description);
      if (article) tag('property', 'og:type', 'article');
      html = swap(html, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}">`, 'o canonical');
      const data = structuredData(p, { meta, updated: pages[p]?.updated, article, articles: BLOG_ARTICLES, plans: PLANS });
      html = swap(html, /<\/head>/, `  <script type="application/ld+json">${data}</script>\n</head>`, 'o fim do <head>');
      // A página inicial fica com o texto escrito no index.html.
      if (p !== '/') html = swap(html, /<div id="root">[\s\S]*<\/div>(?=\s*(?:<script[\s\S]*?<\/script>\s*)*<\/body>)/, `<div id="root">${render(p)}</div>`, 'o #root');
      out.set(p, html);
    }
  } finally {
    await vite.close();
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dist = path.join(process.cwd(), 'dist');
  const pagesHtml = await renderPages(fs.readFileSync(path.join(dist, 'index.html'), 'utf8'));
  for (const [p, html] of pagesHtml) {
    const file = path.join(dist, p, 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html, 'utf8');
  }
  console.log(`Páginas pré-geradas: ${pagesHtml.size}`);
}
