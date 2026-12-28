// Auditoria Ahrefs de 28/12/2026: o HTML que os motores de busca recebem, sem JavaScript, de cada página pública.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-ignore: script sem tipos
import { renderPages } from "../scripts/prerender-static.mjs";
// @ts-ignore: script sem tipos
import { changedUrls, KEY } from "../scripts/indexnow.mjs";
import { LEGAL_VERSIONS } from "../shared/legal-versions";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const pages: Map<string, string> = await renderPages(read("index.html"));
const pick = (html: string, re: RegExp) => (html.match(re)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
const body = (html: string) => html.slice(html.indexOf("<body")).replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "");
const links = (html: string) => new Set([...body(html).matchAll(/<a [^>]*href="(\/[^"#]*)/g)].map((m) => m[1]));
const graph = (html: string) => {
  const all = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(all.length, 1);
  return JSON.parse(all[0][1])["@graph"] as any[];
};

test("as páginas pré-geradas são exatamente as do sitemap", () => {
  const sitemap = [...read("public/sitemap.xml").matchAll(/<loc>https:\/\/www\.responderja\.pt([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual([...pages.keys()].sort(), sitemap.sort());
});

test("o sitemap gravado no repositório tem as datas em vigor (é por elas que o IndexNow sabe o que mudou)", () => {
  const dates = new Map([...read("public/sitemap.xml").matchAll(/<loc>https:\/\/www\.responderja\.pt([^<]*)<\/loc><lastmod>([^<]*)</g)].map((m) => [m[1], m[2]]));
  for (const [p, page] of Object.entries<any>(JSON.parse(read("shared/public-pages.json")))) assert.equal(dates.get(p), page.updated, `${p}: correr «node scripts/generate-seo-assets.mjs»`);
  for (const [p, html] of pages) {
    const post = graph(html).find((n) => n["@type"] === "BlogPosting");
    if (post) assert.equal(dates.get(p), post.dateModified, `${p}: correr «node scripts/generate-seo-assets.mjs»`);
  }
});

test("a página inicial em HTML aponta para o artigo mais recente, como a verdadeira", () => {
  const posts = [...pages].flatMap(([p, h]) => graph(h).filter((n) => n["@type"] === "BlogPosting").map((n) => ({ p, title: n.headline, date: n.datePublished })));
  const newest = posts.map((a) => a.date).sort().at(-1);
  const shown = posts.find((a) => body(pages.get("/")!).includes(`<a href="${a.p}">${a.title}</a>`));
  assert.equal(shown?.date, newest);
});

test("cada página: título até 60, descrição de 110 a 160, únicos, canonical e um só h1", () => {
  const [titles, descriptions] = [new Set<string>(), new Set<string>()];
  for (const [p, html] of pages) {
    const title = pick(html, /<title>([^<]*)/);
    const description = pick(html, /<meta name="description" content="([^"]*)/);
    assert.ok(title.length > 10 && title.length <= 60, `${p}: título com ${title.length}`);
    assert.ok(description.length >= 110 && description.length <= 160, `${p}: descrição com ${description.length}`);
    titles.add(title); descriptions.add(description);
    assert.equal(pick(html, /<link rel="canonical" href="([^"]*)/), `https://www.responderja.pt${p}`);
    assert.equal((body(html).match(/<h1\b/g) || []).length, 1, p);
  }
  assert.equal(titles.size, pages.size);
  assert.equal(descriptions.size, pages.size);
});

test("cada página tem texto a sério, sai para outras e recebe ligações de pelo menos duas", () => {
  for (const [p, html] of pages) {
    const words = body(html).replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
    assert.ok(words >= 150, `${p}: ${words} palavras`);
    assert.ok([...links(html)].filter((l) => l !== p).length >= 5, `${p}: poucas ligações de saída`);
    const incoming = [...pages].filter(([q, h]) => q !== p && links(h).has(p)).length;
    assert.ok(incoming >= 2, `${p}: recebe ${incoming}`);
  }
  assert.ok(body(pages.get("/privacy")!).includes("Prazos de conservação"));
});

test("dados estruturados: Organization em todas, Service na inicial, BlogPosting com datas nos artigos", () => {
  for (const [p, html] of pages) {
    const g = graph(html);
    const org = g.find((n) => n["@type"] === "Organization");
    assert.ok(org.sameAs.length >= 2 && org.logo.url && org.url, p);
    assert.doesNotMatch(html, /SoftwareApplication|aggregateRating/, p);
    const post = g.find((n) => n["@type"] === "BlogPosting");
    assert.equal(!!post, p.startsWith("/blog/"), p);
    if (post) for (const k of ["headline", "image", "datePublished", "dateModified", "author", "publisher"]) assert.ok(post[k], `${p}: ${k}`);
  }
  const service = graph(pages.get("/")!).find((n) => n["@type"] === "Service");
  assert.deepEqual(service.offers.map((o: any) => o.price), ["0.00", "19.99", "49.99", "149.99"]);
});

test("datas das páginas legais iguais às versões em vigor", () => {
  const meta = JSON.parse(read("shared/public-pages.json"));
  assert.equal(meta["/terms"].updated, LEGAL_VERSIONS.terms);
  assert.equal(meta["/privacy"].updated, LEGAL_VERSIONS.privacy);
  assert.equal(meta["/cookies"].updated, LEGAL_VERSIONS.cookies);
});

test("IndexNow: só as páginas com data nova, com a chave publicada", () => {
  const xml = (d: string) => `<url><loc>https://x/a</loc><lastmod>${d}</lastmod></url><url><loc>https://x/b</loc><lastmod>2026-01-01</lastmod></url>`;
  assert.deepEqual(changedUrls(xml("2026-01-01"), xml("2026-01-02")), ["https://x/a"]);
  assert.deepEqual(changedUrls(xml("2026-01-02"), xml("2026-01-02")), []);
  assert.deepEqual(changedUrls("", xml("2026-01-02")), ["https://x/a", "https://x/b"]);
  assert.equal(read(`public/${KEY}.txt`), KEY);
});

test("rodapé com ligações verdadeiras, e a Lia fora dos produtos da Amplia", () => {
  for (const f of ["components/PublicChrome.tsx", "components/LandingPage.tsx"])
    for (const p of ["about", "privacy", "terms", "cookies"]) assert.match(read(f), new RegExp(`<a href="/${p}"`), `${f}: ${p}`);
  assert.doesNotMatch(read("components/AboutPage.tsx"), /'Lia'/);
});
