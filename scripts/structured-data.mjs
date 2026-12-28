// Dados estruturados (schema.org) das páginas públicas, em JSON-LD. Só factos que estão no próprio site.
// Sem SoftwareApplication: o Google exige-lhe avaliações da app, que ainda não existem, e não se inventam.
const SITE = 'https://www.responderja.pt';
const ORG = { '@id': `${SITE}/#organization` };
const abs = (p) => `${SITE}${p === '/' ? '/' : p}`;

const organization = {
  '@type': 'Organization', ...ORG, name: 'Amplia Solutions', url: 'https://www.ampliasolutions.pt/',
  logo: { '@type': 'ImageObject', url: `${SITE}/brand/amplia-symbol.png` },
  description: 'Estúdio português que cria aplicações web e móveis para pequenas empresas, com inteligência artificial integrada.',
  founder: { '@type': 'Person', name: 'Luís Pedrosa' },
  email: 'geral@responderja.pt',
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: 'geral@responderja.pt', availableLanguage: ['pt', 'en', 'es'] },
  sameAs: ['https://www.ampliasolutions.pt/', 'https://www.instagram.com/ampliasolutions/', 'https://www.linkedin.com/company/ampliasolutions'],
  brand: { '@type': 'Brand', name: 'Responder Já', url: `${SITE}/`, logo: `${SITE}/icon-512.png` },
};
const website = { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Responder Já', url: `${SITE}/`, inLanguage: 'pt-PT', publisher: ORG };

/** `plans`: PLANS de shared/plans.ts, para os preços não terem duas cópias. */
const service = (plans, description) => ({
  '@type': 'Service', '@id': `${SITE}/#service`, name: 'Responder Já', url: `${SITE}/`, description, provider: ORG,
  serviceType: 'Gestão de avaliações, reclamações e redes sociais com inteligência artificial',
  areaServed: { '@type': 'Country', name: 'Portugal' }, audience: { '@type': 'BusinessAudience', name: 'Micro, pequenas e médias empresas' },
  offers: Object.values(plans).map((p) => ({
    '@type': 'Offer', name: p.label, price: p.priceEur.toFixed(2), priceCurrency: 'EUR', url: `${SITE}/pricing`,
    priceSpecification: { '@type': 'UnitPriceSpecification', price: p.priceEur.toFixed(2), priceCurrency: 'EUR', billingDuration: 1, unitCode: 'MON', valueAddedTaxIncluded: false },
  })),
});

const crumbs = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })) });

export function structuredData(path, { meta, updated, article, articles, plans }) {
  const url = abs(path);
  const graph = [organization, website];
  if (path === '/') graph.push(service(plans, meta.description));
  else if (article) graph.push(
    { '@type': 'BlogPosting', '@id': `${url}#article`, mainEntityOfPage: url, headline: article.title, description: article.description, image: [article.coverImage],
      datePublished: article.publishedAt, dateModified: article.updatedAt, inLanguage: 'pt-PT', author: { ...ORG, '@type': 'Organization', name: 'Amplia Solutions', url: 'https://www.ampliasolutions.pt/' }, publisher: ORG,
      wordCount: article.content.join(' ').split(/\s+/).length },
    crumbs([['Início', '/'], ['Blog', '/blog'], [article.title, path]]));
  else graph.push(
    { '@type': path === '/blog' ? 'CollectionPage' : path === '/about' ? 'AboutPage' : 'WebPage', '@id': `${url}#page`, url, name: meta.title, description: meta.description,
      dateModified: updated, inLanguage: 'pt-PT', isPartOf: { '@id': website['@id'] },
      ...(path === '/blog' ? { mainEntity: { '@type': 'ItemList', itemListElement: articles.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/blog/${a.slug}`), name: a.title })) } } : {}) },
    crumbs([['Início', '/'], [meta.title.split(' | ')[0], path]]));
  // «<» escapado: um texto com </script> não pode fechar o bloco.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}
