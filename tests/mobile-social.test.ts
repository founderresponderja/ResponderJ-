// App móvel: Redes sociais (maqueta aprovada a 30/11/2026). As regras têm de bater com o servidor e o site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  foraDoPlano, limiteAtingido, linguaPorOmissao, linguas, MAX_CARACTERES, ordenar, proximoMes, textoUso, tons, urlAbsoluta,
  type Rascunho,
} from "../mobile/src/lib/social.ts";
import { definirLingua } from "../mobile/src/lib/i18n-core.ts";
import { SOCIAL_LANGUAGES, SOCIAL_PLATFORMS, SOCIAL_TONES } from "../server/services/social-logic.ts";

test("tons e línguas da app são os que o servidor aceita", () => {
  // Os mesmos 7 tons do site (o servidor aceita também «witty», que nenhum ecrã mostra).
  for (const x of tons()) assert.ok((SOCIAL_TONES as readonly string[]).includes(x.valor), x.valor);
  assert.equal(tons().length, 7);
  for (const l of linguas()) assert.ok(SOCIAL_LANGUAGES[l.valor], l.valor);
  assert.deepEqual(Object.keys(MAX_CARACTERES).filter((k) => k !== "google_business").sort(), [...SOCIAL_PLATFORMS].sort());
});

test("limites de caracteres iguais aos do site", () => {
  const web = readFileSync(new URL("../components/SocialPage.tsx", import.meta.url), "utf8");
  for (const [rede, max] of Object.entries(MAX_CARACTERES).filter(([k]) => k !== "google_business")) assert.match(web, new RegExp(`${rede}: ${max}\\b`), rede);
});

test("endereço da imagem fica completo (o servidor devolve /api/...)", () => {
  assert.equal(urlAbsoluta("/api/social/images/5?u=1&e=2&s=x", "https://www.responderja.pt/api"), "https://www.responderja.pt/api/social/images/5?u=1&e=2&s=x");
  assert.equal(urlAbsoluta("/api/social/images/5", "http://192.168.1.10:5000/api/"), "http://192.168.1.10:5000/api/social/images/5");
  assert.equal(urlAbsoluta("https://cdn.x/y.png", "https://www.responderja.pt/api"), "https://cdn.x/y.png");
});

test("contador de gerações e limite", () => {
  const u = { used: 14, limit: 20, remaining: 6, periodStart: "2026-11-01T00:00:00.000Z" };
  assert.equal(textoUso(u), "14 de 20 gerações este mês");
  assert.equal(textoUso({ ...u, limit: -1 }), undefined);
  assert.equal(limiteAtingido(u), false);
  assert.equal(limiteAtingido({ ...u, used: 20 }), true);
  assert.equal(limiteAtingido({ ...u, limit: -1, used: 999 }), false);
  assert.match(proximoMes(u.periodStart), /1 de dezembro/);
  try { definirLingua("en"); assert.equal(textoUso(u), "14 of 20 generations this month"); } finally { definirLingua("pt"); }
});

test("plano Gratuito: diz que as redes sociais não estão no plano, em vez de «0 de 0 gerações»", () => {
  const gratuito = { used: 0, limit: 0, remaining: 0, periodStart: "2026-12-01T00:00:00.000Z" };
  assert.equal(foraDoPlano(gratuito), true);
  assert.equal(textoUso(gratuito), undefined);
  assert.equal(foraDoPlano({ ...gratuito, limit: 20 }), false);
  assert.equal(foraDoPlano({ ...gratuito, limit: -1 }), false);
  assert.match(readFileSync(new URL("../components/SocialPage.tsx", import.meta.url), "utf8"), /As redes sociais não estão no plano Gratuito\./);
  assert.match(readFileSync(new URL("../mobile/src/app/(app)/social.tsx", import.meta.url), "utf8"), /Não está no plano Gratuito/);
  // O servidor recusa as tendências no Gratuito: o site não as mostra.
  assert.match(readFileSync(new URL("../components/SocialPage.tsx", import.meta.url), "utf8"), /!notInPlan && \(\s*<SocialTrendsPanel/);
});

test("Instagram primeiro e língua dos textos segue a da app", () => {
  const d = (platform: string) => ({ platform }) as Rascunho;
  assert.deepEqual(ordenar([d("linkedin"), d("tiktok"), d("instagram"), d("twitter"), d("facebook")]).map((x) => x.platform),
    ["instagram", "facebook", "linkedin", "twitter", "tiktok"]);
  assert.equal(linguaPorOmissao("pt"), "pt-PT");
  assert.equal(linguaPorOmissao("en"), "en");
});

test("separador Redes sociais existe e abre o post", () => {
  const tabs = readFileSync(new URL("../mobile/src/app/(app)/_layout.tsx", import.meta.url), "utf8");
  assert.match(tabs, /NativeTabs\.Trigger name="social"/);
  const ecra = readFileSync(new URL("../mobile/src/app/(app)/social.tsx", import.meta.url), "utf8");
  assert.match(ecra, /router\.push\(`\/social\/\$\{g\.id\}`\)/);
});

test("guardar na galeria não pede acesso às fotografias do telemóvel (regra do Google Play)", () => {
  const app = JSON.parse(readFileSync(new URL("../mobile/app.json", import.meta.url), "utf8")).expo;
  for (const p of ["READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "READ_MEDIA_AUDIO", "READ_EXTERNAL_STORAGE"]) {
    assert.ok(app.android.blockedPermissions.includes(`android.permission.${p}`), p);
  }
  const plugin = app.plugins.find((x: unknown) => Array.isArray(x) && x[0] === "expo-media-library");
  assert.equal(plugin[1].photosPermission, false);
  assert.ok(plugin[1].savePhotosPermission);
});
