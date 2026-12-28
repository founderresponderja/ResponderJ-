// Avisa o Bing e os outros motores do IndexNow das páginas públicas que mudaram, depois de cada publicação em produção
// (.github/workflows/indexnow.yml). A chave não é segredo: o protocolo pede que esteja à vista, em /<chave>.txt.
// Mudou = a data da página (<lastmod>) no public/sitemap.xml não é a do commit anterior.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const KEY = '121bbae79a09e7d7a90086616f5dae9c';
const HOST = 'www.responderja.pt';

const read = (xml) => new Map([...xml.matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)].map((m) => [m[1], m[2] ?? '']));
export function changedUrls(before, after) {
  const old = read(before);
  return [...read(after)].filter(([url, date]) => old.get(url) !== date).map(([url]) => url);
}

async function main() {
  const after = readFileSync('public/sitemap.xml', 'utf8');
  let before = '';
  try { before = execFileSync('git', ['show', 'HEAD^:public/sitemap.xml'], { encoding: 'utf8' }); } catch { /* sem commit anterior: vão todas */ }
  const urlList = changedUrls(before, after);
  if (!urlList.length) return console.log('Nenhuma página pública mudou.');
  const keyLocation = `https://${HOST}/${KEY}.txt`;
  const live = await fetch(keyLocation);
  if (!live.ok || (await live.text()).trim() !== KEY) throw new Error('A chave ainda não está publicada no site.');
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation, urlList }),
  });
  console.log(`IndexNow: ${res.status}, ${urlList.length} página(s)\n${urlList.join('\n')}`);
  if (!res.ok) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
