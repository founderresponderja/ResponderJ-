// Depois do «vite build»: cria um HTML próprio para cada página pública (título, descrição,
// canonical e texto), para o Google e as IA lerem cada página sem JavaScript.
// A Vercel serve estes ficheiros antes da regra que manda tudo para /index.html; o React
// substitui o conteúdo de #root ao arrancar, como na página inicial.
import fs from 'fs';
import path from 'path';

const site = 'https://www.responderja.pt';
const dist = path.join(process.cwd(), 'dist');
const base = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Artigos do blog: lidos de components/BlogPage.tsx para não haver duas cópias do texto.
const blogSrc = fs.readFileSync(path.join(process.cwd(), 'components/BlogPage.tsx'), 'utf8');
const arr = blogSrc.slice(blogSrc.indexOf('BLOG_ARTICLES: BlogArticle[] = [') + 'BLOG_ARTICLES: BlogArticle[] = '.length);
const articles = new Function(`return ${arr.slice(0, arr.indexOf('\n];') + 3)}`)();

const pages = [
  { path: '/blog', title: 'Blog | Responder Já', description: 'Artigos sobre avaliações online, Livro de Reclamações e reputação para micro, pequenas e médias empresas.',
    body: `<h1>Blog do Responder Já</h1><ul>${articles.map((a) => `<li><a href="/blog/${a.slug}">${esc(a.title)}</a>: ${esc(a.description)}</li>`).join('')}</ul>` },
  ...articles.map((a) => ({ path: `/blog/${a.slug}`, title: `${a.title} | Responder Já`, description: a.description,
    body: `<article><h1>${esc(a.title)}</h1>${a.content.map((p) => (p.startsWith('## ') ? `<h2>${esc(p.slice(3))}</h2>` : `<p>${esc(p)}</p>`)).join('')}</article>` })),
  { path: '/about', title: 'Sobre o Responder Já | Amplia Solutions', description: 'O Responder Já é um produto da Amplia Solutions para responder a avaliações, reclamações e manter as redes sociais com a ajuda da IA.',
    body: '<h1>Sobre o Responder Já</h1><p>O Responder Já é um produto da Amplia Solutions.</p>' },
  { path: '/privacy', title: 'Política de Privacidade | Responder Já', description: 'Como o Responder Já trata os dados pessoais, de acordo com o RGPD.', body: '<h1>Política de Privacidade</h1>' },
  { path: '/terms', title: 'Termos e Condições | Responder Já', description: 'Termos e condições de utilização do Responder Já.', body: '<h1>Termos e Condições</h1>' },
  { path: '/cookies', title: 'Política de Cookies | Responder Já', description: 'Cookies usados no site do Responder Já.', body: '<h1>Política de Cookies</h1>' },
  { path: '/acessibilidade', title: 'Declaração de Acessibilidade | Responder Já', description: 'Declaração de acessibilidade do Responder Já.', body: '<h1>Declaração de Acessibilidade</h1>' },
  { path: '/apagar-conta', title: 'Apagar a conta | Responder Já', description: 'Como apagar a conta do Responder Já e os dados associados, na app, no site ou por email.', body: '<h1>Apagar a conta</h1>' },
];

for (const p of pages) {
  const url = `${site}${p.path}`;
  const html = base
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(p.description)}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(p.title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(p.description)}$2`)
    .replace(/<div id="root">(?:\s*<!--[\s\S]*?-->\s*<main[\s\S]*?<\/main>\s*)?<\/div>/, `<div id="root"><main class="max-w-4xl mx-auto px-4 pt-32 pb-16 text-slate-900 dark:text-white">${p.body}</main></div>`);
  const out = path.join(dist, p.path, 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html, 'utf8');
}
console.log(`Páginas pré-geradas: ${pages.length}`);
