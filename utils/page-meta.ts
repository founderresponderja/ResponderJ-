// Título e descrição de cada página pública. Os mesmos no HTML que os motores de busca recebem (scripts/prerender-static.mjs)
// e no que o site mostra depois de arrancar (App.tsx): antes, Termos, Privacidade e Sobre ficavam com o título da página inicial.
import pages from '../shared/public-pages.json';

type Article = { slug: string; title: string; description: string; seoTitle: string; seoDescription: string };

export function pageMeta(path: string, articles: Article[]): { title: string; description: string } {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  const article = clean.startsWith('/blog/') ? articles.find((a) => a.slug === clean.slice('/blog/'.length)) : undefined;
  if (article) return { title: article.seoTitle, description: article.seoDescription };
  const page = (pages as Record<string, { title: string; description: string }>)[clean] ?? pages['/'];
  return { title: page.title, description: page.description };
}
