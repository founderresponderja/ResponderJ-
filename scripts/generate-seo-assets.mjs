import fs from 'fs';
import path from 'path';

// Domínio principal: responderja.pt redireciona para www (ver domínios do projeto na Vercel).
const siteUrl = 'https://www.responderja.pt';
const publicDir = path.join(process.cwd(), 'public');
const pages = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'shared/public-pages.json'), 'utf8'));
const blog = fs.readFileSync(path.join(process.cwd(), 'components/BlogPage.tsx'), 'utf8');
const articles = [...blog.matchAll(/^ {4}slug: "([^"]+)",\n {4}publishedAt: "[^"]+",\n {4}updatedAt: "([^"]+)"/gm)].map(([, slug, updated]) => [`/blog/${slug}`, updated]);
if (!articles.length) throw new Error('Sitemap: não encontrei os artigos em components/BlogPage.tsx.');
const urls = [...Object.entries(pages).map(([url, page]) => [url, page.updated]), ...articles];

function ensurePublicDir() {
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }
}

function generateSitemap() {
  const urlEntries = urls
    // lastmod: a data em que o texto da página mudou, escrita à mão, nunca a da compilação (o Google deixa de confiar nela).
    // É também por ela que scripts/indexnow.mjs sabe o que mudou.
    .map(([url, updated]) => `
  <url><loc>${siteUrl}${url}</loc><lastmod>${updated}</lastmod></url>`)
    .join('');

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urlEntries}
</urlset>
`;
  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemap, 'utf8');
}

function generateRobots() {
  const robots = `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /app/
Disallow: /invite/
Disallow: /convite/

Sitemap: ${siteUrl}/sitemap.xml
`;
  fs.writeFileSync(path.join(publicDir, 'robots.txt'), robots, 'utf8');
}

ensurePublicDir();
generateSitemap();
generateRobots();
console.log('SEO assets generated: public/sitemap.xml and public/robots.txt');
