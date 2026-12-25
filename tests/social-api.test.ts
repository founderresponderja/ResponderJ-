// Social: os pedidos de /api/social de ponta a ponta no servidor (rotas, regras e base de dados reais; IA e sessão a fingir).
// Os outros ficheiros social-*.test.ts testam as regras uma a uma; aqui prova-se que a rota as aplica pela ordem certa.
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { BUSY_WAITS_MS } from "../server/services/social-media-logic.ts";
import { readFileSync } from "node:fs";
import { arrancar, ligarArmazenamento, BUCKET } from "./setup/social-api.ts";
import { PNG } from "./setup/fakes/ai.ts";

let s: Awaited<ReturnType<typeof arrancar>>;
const [PRO, ESSENCIAL, GRATUITO, AGENCIA] = [1, 2, 3, 4];
const mudo = { log: console.log, error: console.error };

before(async () => {
  console.log = console.error = () => {}; // as rotas registam cada geração e cada erro: aqui são esperados
  ligarArmazenamento();
  // No primeiro minuto do mês (UTC) as gerações «antigas» dos testes contariam no limite por minuto: espera que passe.
  const doMes = Date.now() - Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1);
  if (doMes < 62_000) await new Promise((r) => setTimeout(r, 62_000 - doMes));
  s = await arrancar();
});
after(async () => { Object.assign(console, mudo); await s.fechar(); });
beforeEach(() => s.limpar());

const geracoes = async (conta: number) => (await s.pedir(conta, "GET", "/usage")).corpo;
/**
 * Gasta `n` gerações do mês, há mais de um minuto para não contarem no limite por minuto (ver `before`).
 */
const jaFez = async (conta: number, n: number) => {
  const inserir = (kind: string, vezes: number) => s.sql(`INSERT INTO social_generations (user_id, kind, result, created_at)
    SELECT $1, $2::text, '{"status":"done"}', greatest(date_trunc('month', now(), 'UTC'), now() - interval '5 minutes') FROM generate_series(1, $3::int)`, [conta, kind, vezes]);
  await inserir("video", Math.floor(n / 5));
  await inserir("drafts", n % 5);
};
const falha = (mensagem: string, status?: number) => () => { throw Object.assign(new Error(mensagem), { status }); };

describe("quem pode pedir", () => {
  test("sem sessão: 401 em todos os pedidos, e a IA não é chamada", async () => {
    for (const [m, c] of [["GET", "/usage"], ["GET", "/history"], ["GET", "/images"], ["GET", "/schedule"], ["GET", "/profile"], ["POST", "/generate"], ["POST", "/image"], ["POST", "/video"], ["POST", "/schedule"]] as const) {
      assert.equal((await s.pedir(null, m, c, m === "POST" ? { idea: "Menu de Natal" } : undefined)).status, 401, `${m} ${c}`);
    }
    assert.equal(s.ai.pedidos.length, 0);
  });

  test("Gratuito: os pedidos que gastam IA respondem 402 ou 403, sem chamar a IA nem gravar", async () => {
    const pedidos: [string, any][] = [["/generate", { idea: "Menu de Natal" }], ["/from-review", { reviewId: 100 }], ["/translate", { text: "Olá", language: "en" }], ["/image", { prompt: "mesa de Natal" }],
      ["/trends", {}], ["/carousel", { idea: "Menu de Natal", slides: 3 }], ["/video", { idea: "Menu de Natal", network: "instagram" }]];
    for (const [c, corpo] of pedidos) {
      const r = await s.pedir(GRATUITO, "POST", c, corpo);
      assert.ok([402, 403].includes(r.status), `${c}: ${r.status}`);
    }
    assert.equal(s.ai.pedidos.length + s.ai.videos.length, 0);
    assert.deepEqual(await s.sql("SELECT id FROM social_generations"), []);
  });

  test("Essencial: textos sim, carrossel e vídeo não", async () => {
    assert.equal((await s.pedir(ESSENCIAL, "POST", "/generate", { idea: "Menu de Natal" })).status, 200);
    assert.equal((await s.pedir(ESSENCIAL, "POST", "/carousel", { idea: "Menu de Natal", slides: 3 })).corpo.code, "social_carousel_plan");
    assert.equal((await s.pedir(ESSENCIAL, "POST", "/video", { idea: "Menu de Natal", network: "instagram" })).corpo.code, "social_video_plan");
  });
});

describe("gerar textos", () => {
  test("ideia → textos só das redes pedidas, guardados no histórico, e conta 1 geração", async () => {
    const r = await s.pedir(PRO, "POST", "/generate", { idea: "Menu de Natal", tone: "warm", platforms: ["instagram", "facebook"] });
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo.drafts.map((d: any) => d.platform), ["instagram", "facebook"]);
    assert.match(r.corpo.drafts[0].content, /Texto para instagram/);
    assert.equal(s.ai.pedidos.length, 1);
    const h = (await s.pedir(PRO, "GET", "/history")).corpo;
    assert.deepEqual([h.length, h[0].id, h[0].idea, h[0].drafts.length], [1, r.corpo.id, "Menu de Natal", 2]);
    assert.equal(h[0].result, undefined, "o modelo e os tokens não vão para o browser");
    const u = await geracoes(PRO);
    assert.deepEqual([u.used, u.limit, u.remaining], [1, 60, 59]);
    assert.deepEqual((await s.pedir(ESSENCIAL, "GET", "/history")).corpo, [], "outra conta não vê");
  });

  test("pedido inválido: 400 antes de chamar a IA", async () => {
    for (const corpo of [{}, { idea: "ab" }, { idea: "x".repeat(1001) }, { idea: "Menu", tone: "outro" }, { idea: "Menu", language: "xx" }, { idea: "Menu", platforms: ["myspace"] }, { idea: "Menu", platforms: [] }]) {
      const r = await s.pedir(PRO, "POST", "/generate", corpo);
      assert.equal(r.status, 400, JSON.stringify(corpo));
      assert.ok(r.corpo.message);
    }
    assert.equal(s.ai.pedidos.length, 0);
  });

  test("negócio de outra conta: 404, sem chamar a IA", async () => {
    for (const c of ["/generate", "/trends"]) assert.equal((await s.pedir(PRO, "POST", c, { idea: "Menu de Natal", establishmentId: 20 })).status, 404, c);
    assert.equal(s.ai.pedidos.length, 0);
  });

  test("a IA falha, demora ou responde mal: erro claro e nenhuma geração gasta", async () => {
    const casos: [() => any, number, string][] = [
      [falha("quebrou"), 502, "ai_error"], [falha("timeout"), 504, "ai_timeout"],
      [() => ({ text: "desculpe, não consigo" }), 502, "ai_bad_output"], [() => ({ text: '{"instagram":{"content":""}}' }), 502, "ai_bad_output"],
    ];
    for (const [responder, status, code] of casos) {
      s.ai.responder = responder;
      const r = await s.pedir(PRO, "POST", "/generate", { idea: "Menu de Natal" });
      assert.deepEqual([r.status, r.corpo.code], [status, code]);
      assert.doesNotMatch(r.corpo.message, /quebrou|timeout/, "o erro técnico não chega ao cliente");
    }
    for (const [c, corpo] of [["/from-review", { reviewId: 100 }], ["/carousel", { idea: "Menu de Natal", slides: 3 }]] as const) {
      for (const responder of [falha("quebrou"), () => ({ text: "não consigo" })]) {
        s.ai.responder = responder;
        assert.equal((await s.pedir(PRO, "POST", c, corpo)).status, 502, c);
      }
    }
    assert.equal((await geracoes(PRO)).used, 0);
  });

  test("erro passageiro da Google (503): tenta mais uma vez e entrega", async () => {
    const bem = s.ai.responder;
    let n = 0;
    s.ai.responder = (p) => { if (++n === 1) throw Object.assign(new Error("overloaded"), { status: 503 }); return bem(p); };
    assert.equal((await s.pedir(PRO, "POST", "/generate", { idea: "Menu de Natal" })).status, 200);
    assert.equal(n, 2);
    assert.equal((await geracoes(PRO)).used, 1, "duas tentativas, uma geração");
  });

  test("limite do mês e pedidos seguidos: 429 com o motivo, sem chamar a IA", async () => {
    await jaFez(ESSENCIAL, 20);
    const mes = await s.pedir(ESSENCIAL, "POST", "/generate", { idea: "Menu de Natal" });
    assert.deepEqual([mes.status, mes.corpo.code, mes.corpo.limit], [429, "social_monthly_limit", 20]);
    assert.equal((await s.pedir(ESSENCIAL, "POST", "/image", { prompt: "mesa de Natal" })).corpo.code, "social_monthly_limit");
    assert.equal((await s.pedir(ESSENCIAL, "POST", "/from-review", { reviewId: 200 })).corpo.code, "social_monthly_limit");
    await s.sql("INSERT INTO social_generations (user_id, kind, result) SELECT 1, 'drafts', '{}' FROM generate_series(1, 5)");
    for (const [c, corpo] of [["/generate", { idea: "Menu de Natal" }], ["/from-review", { reviewId: 100 }], ["/carousel", { idea: "Menu de Natal", slides: 3 }], ["/image", { prompt: "mesa de Natal" }]] as const) {
      assert.equal((await s.pedir(PRO, "POST", c, corpo)).corpo.code, "social_burst", c);
    }
    assert.equal(s.ai.pedidos.length, 0);
  });

  test("pedidos ao mesmo tempo com uma só vaga: um passa, os outros 429, e a IA só é chamada uma vez", async () => {
    for (const [c, corpo] of [["/generate", { idea: "Menu de Natal" }], ["/image", { prompt: "mesa de Natal" }], ["/from-review", { reviewId: 200 }]] as const) {
      await s.limpar();
      s.ai.demora = 100;
      await jaFez(ESSENCIAL, 19);
      const r = await Promise.all([1, 2, 3, 4].map(() => s.pedir(ESSENCIAL, "POST", c, corpo)));
      assert.deepEqual(r.map((x) => x.status).sort(), [200, 429, 429, 429], c);
      assert.equal(s.ai.pedidos.length, 1, c);
      assert.equal((await geracoes(ESSENCIAL)).used, 20, c);
    }
  });

  test("a contagem e a reserva correm com bloqueio por conta", () => {
    // O PostgreSQL em memória só tem uma ligação e não prova o bloqueio; provado à mão com PostgreSQL 16 (#200).
    const src = readFileSync(new URL("../server/routes/social.ts", import.meta.url), "utf8");
    const reserva = src.slice(src.indexOf("async function reserve"), src.indexOf("const release ="));
    assert.ok(reserva.indexOf("pg_advisory_xact_lock") > 0 && reserva.indexOf("pg_advisory_xact_lock") < reserva.indexOf("await counts("));
  });

  test("uma reserva esquecida (servidor parado a meio) deixa de contar e nunca aparece no histórico", async () => {
    await s.sql("INSERT INTO social_generations (user_id, kind, created_at) VALUES (1, 'reserved', now()), (1, 'reserved', now() - interval '11 minutes')");
    const [{ n }] = await s.sql("SELECT count(*)::int AS n FROM social_generations WHERE created_at >= date_trunc('month', now(), 'UTC')");
    assert.ok(n >= 1);
    assert.equal((await geracoes(PRO)).used, 1);
    assert.deepEqual((await s.pedir(PRO, "GET", "/history")).corpo, []);
  });

  test("com fotos: confirma no Google que são da conta, que o envio acabou e o tamanho; a IA recebe o endereço", async () => {
    const foto = (conta: number) => ({ objectName: `social/${conta}/6f1c2f3a-1b2c-4d5e-8f90-123456789abc.jpg`, type: "image/jpeg", name: "mesa.jpg" });
    const real = globalThis.fetch;
    let objeto: any = null;
    globalThis.fetch = (async (url: any, init: any) => {
      const u = String(url);
      if (u.includes("oauth2.googleapis.com")) return Response.json({ access_token: "t", expires_in: 3600 });
      if (u.includes("storage.googleapis.com")) return objeto ? Response.json(objeto) : new Response("{}", { status: 404 });
      return real(url, init);
    }) as any;
    try {
      assert.match((await s.pedir(PRO, "POST", "/generate", { media: [foto(ESSENCIAL)] })).corpo.message, /não encontrado/i);
      assert.match((await s.pedir(PRO, "POST", "/generate", { media: [foto(PRO)] })).corpo.message, /ainda não acabou/);
      objeto = { size: String(10 ** 10), contentType: "image/jpeg" };
      assert.match((await s.pedir(PRO, "POST", "/generate", { media: [foto(PRO)] })).corpo.message, /tamanho/);
      assert.equal(s.ai.pedidos.length, 0);
      objeto = { size: "2000", contentType: "image/jpeg" };
      const r = await s.pedir(PRO, "POST", "/generate", { media: [foto(PRO)] });
      assert.equal(r.status, 200, "com foto a ideia é opcional");
      assert.equal(s.ai.pedidos[0].contents[0].parts[1].fileData.fileUri, `gs://${BUCKET}/${foto(PRO).objectName}`);
    } finally { globalThis.fetch = real; }
  });
});

describe("avaliação → post e tradução", () => {
  test("só avaliações da própria conta, com 4 ou 5 estrelas", async () => {
    assert.equal((await s.pedir(PRO, "POST", "/from-review", { reviewId: 200 })).status, 404, "avaliação de outra conta");
    assert.equal((await s.pedir(PRO, "POST", "/from-review", { reviewId: 101 })).corpo.code, "review_not_eligible");
    assert.equal(s.ai.pedidos.length, 0);
    const r = await s.pedir(PRO, "POST", "/from-review", { reviewId: 100, networks: ["instagram"], nameMode: "initial" });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.drafts.length, 1);
    assert.doesNotMatch(r.corpo.idea + JSON.stringify(s.ai.pedidos[0].contents), /Lopes/, "só a inicial do apelido");
    assert.equal((await geracoes(PRO)).used, 1);
  });

  test("traduzir não gasta gerações; tradução vazia dá erro", async () => {
    const r = await s.pedir(PRO, "POST", "/translate", { text: "Menu de Natal", language: "en" });
    assert.equal(r.status, 200);
    assert.ok(r.corpo.text);
    const pedido = JSON.stringify(s.ai.pedidos[0]);
    assert.match(pedido, /Menu de Natal/);
    assert.match(pedido, /English/, "pede a língua escolhida");
    s.ai.responder = () => ({ text: "```\n```" });
    assert.equal((await s.pedir(PRO, "POST", "/translate", { text: "Menu", language: "en" })).status, 502);
    assert.equal((await geracoes(PRO)).used, 0);
  });
});

describe("imagens", () => {
  test("imagem feita, guardada e lida só com o endereço assinado", async () => {
    const r = await s.pedir(PRO, "POST", "/image", { prompt: "mesa de Natal", aspectRatio: "1:1", network: "Instagram" });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.altText, "Uma mesa posta para o Natal.");
    const img = await s.pedir(null, "GET", r.corpo.imageUrl);
    assert.deepEqual([img.status, img.tipo.split(";")[0]], [200, "image/png"]);
    assert.ok(img.bytes.equals(PNG));
    assert.equal((await s.pedir(PRO, "GET", `/images/${r.corpo.id}`)).status, 404, "sem assinatura");
    assert.equal((await s.pedir(null, "GET", r.corpo.imageUrl.replace("u=1", "u=2"))).status, 404, "assinatura de outra conta");
    assert.equal((await s.pedir(PRO, "GET", "/images")).corpo.images.length, 1);
    assert.equal((await s.pedir(ESSENCIAL, "GET", "/images")).corpo.images.length, 0);
    assert.equal((await geracoes(PRO)).used, 1);
  });

  test("a IA não devolve imagem: erro e nenhuma geração gasta", async () => {
    s.ai.responder = () => ({ candidates: [{ content: { parts: [{ text: "não posso" }] } }] });
    assert.equal((await s.pedir(PRO, "POST", "/image", { prompt: "mesa de Natal" })).corpo.code, "ai_no_image");
    assert.equal(s.ai.pedidos.length, 2, "pediu duas vezes antes de desistir");
    assert.equal((await geracoes(PRO)).used, 0);
  });

  test("a IA responde sem imagem à primeira: repete sozinha e gasta uma só geração; se recusou por segurança, não repete", async () => {
    const bem = s.ai.responder;
    let n = 0;
    s.ai.responder = (p) => (++n === 1 ? { candidates: [{ content: { parts: [{ text: "hum" }] } }] } : bem(p));
    assert.equal((await s.pedir(PRO, "POST", "/image", { prompt: "mesa de Natal" })).status, 200);
    assert.deepEqual([n, (await geracoes(PRO)).used], [2, 1]);
    n = 0;
    s.ai.responder = () => { n++; return { candidates: [{ finishReason: "IMAGE_SAFETY", content: { parts: [] } }] }; };
    assert.equal((await s.pedir(PRO, "POST", "/image", { prompt: "mesa de Natal" })).corpo.code, "ai_no_image");
    assert.equal(n, 1);
  });

  test("a imagem não fica guardada: erro e nenhuma geração gasta", async () => {
    await s.sql("ALTER TABLE social_images RENAME TO social_images_fora");
    try {
      assert.equal((await s.pedir(PRO, "POST", "/image", { prompt: "mesa de Natal" })).status, 502);
    } finally { await s.sql("ALTER TABLE social_images_fora RENAME TO social_images"); }
    assert.equal((await geracoes(PRO)).used, 0);
  });
});

describe("carrossel", () => {
  test("plano = 1 geração; as imagens não gastam; 3 vezes cada; outra conta não chega lá", async () => {
    const c = await s.pedir(PRO, "POST", "/carousel", { idea: "Menu de Natal", slides: 3 });
    assert.equal(c.status, 200, JSON.stringify(c.corpo));
    assert.equal(c.corpo.slides.length, 3);
    const imagem = (conta: number, i: number | string) => s.pedir(conta, "POST", `/carousel/${c.corpo.id}/slides/${i}/image`);
    assert.equal((await imagem(AGENCIA, 0)).status, 404);
    assert.equal((await imagem(PRO, 9)).status, 400);
    for (let i = 0; i < 3; i++) assert.equal((await imagem(PRO, 0)).status, 200, `tentativa ${i + 1}`);
    assert.equal((await imagem(PRO, 0)).corpo.code, "social_carousel_attempts");
    const lido = (await s.pedir(PRO, "GET", `/carousel/${c.corpo.id}`)).corpo;
    assert.deepEqual(lido.slides.map((x: any) => [!!x.image, x.attempts]), [[true, 3], [false, 0], [false, 0]]);
    assert.equal((await s.pedir(AGENCIA, "GET", `/carousel/${c.corpo.id}`)).status, 404);
    assert.equal((await geracoes(PRO)).used, 1);
  });

  test("Google sem capacidade: insiste sozinho; se não passar, 503 e nada fica gasto (24/12/2026)", async () => {
    const esperas = BUSY_WAITS_MS.splice(0, 3, 1, 1, 1);
    try {
      const cheia = () => { throw Object.assign(new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}'), { status: 429 }); };
      const c = await s.pedir(PRO, "POST", "/carousel", { idea: "Menu de Natal", slides: 2 });
      const imagem = (i: number) => s.pedir(PRO, "POST", `/carousel/${c.corpo.id}/slides/${i}/image`);
      const bem = s.ai.responder;
      let recusas = 2;
      s.ai.responder = (p) => (recusas-- > 0 ? cheia() : bem(p));
      assert.equal((await imagem(0)).status, 200, "passa à terceira");
      s.ai.responder = cheia;
      for (let k = 0; k < 8; k++) {
        const r = await imagem(1);
        assert.deepEqual([r.status, r.corpo.code, r.corpo.callsLeft], [503, "ai_busy", 5], `recusa ${k + 1}`);
      }
      // Uma resposta sem imagem antes da recusa foi feita: conta no teto, senão «Tentar outra vez» não tinha fim.
      let primeira = true;
      s.ai.responder = () => { if (primeira) { primeira = false; return { candidates: [{ content: { parts: [{ text: "só texto" }] } }] }; } return cheia(); };
      const mista = await imagem(1);
      assert.deepEqual([mista.status, mista.corpo.callsLeft], [503, 4]);
      s.ai.responder = cheia;
      const solta = await s.pedir(PRO, "POST", "/image", { prompt: "Uma mesa de Natal", aspectRatio: "1:1" });
      assert.deepEqual([solta.status, solta.corpo.code], [503, "ai_busy"]);
      s.ai.responder = bem;
      const ultima = await imagem(1);
      assert.deepEqual([ultima.status, ultima.corpo.attemptsLeft, ultima.corpo.callsLeft], [200, 2, 3]);
    } finally { BUSY_WAITS_MS.splice(0, 3, ...esperas); }
  });

  test("rascunho de outra conta: 404, sem chamar a IA", async () => {
    const d = await s.pedir(PRO, "POST", "/generate", { idea: "Menu de Natal" });
    const antes = s.ai.pedidos.length;
    assert.equal((await s.pedir(AGENCIA, "POST", "/carousel", { idea: "Menu", slides: 3, draftsId: d.corpo.id })).status, 404);
    assert.equal((await s.pedir(AGENCIA, "POST", "/video", { idea: "Menu", network: "instagram", draftsId: d.corpo.id })).status, 404);
    assert.equal(s.ai.pedidos.length + s.ai.videos.length, antes);
  });
});

describe("tendências", () => {
  test("não gastam gerações; 3 seguidas e a 4.ª espera; a recusada não fica registada", async () => {
    s.ai.responder = () => ({ text: JSON.stringify({ trends: [{ kind: "week", title: "Natal", why: "procura", postIdea: "Mostre a mesa" }] }) });
    for (let i = 0; i < 3; i++) assert.equal((await s.pedir(PRO, "POST", "/trends", { sector: "restaurante" })).status, 200);
    assert.equal((await s.pedir(PRO, "POST", "/trends", { sector: "restaurante" })).corpo.code, "trends_burst");
    assert.equal((await s.sql("SELECT count(*)::int AS n FROM social_generations WHERE kind = 'trends'"))[0].n, 3);
    assert.equal((await geracoes(PRO)).used, 0);
  });

  test("falhadas contam nos travões; dois pedidos com uma só vaga: um passa, o outro 429", async () => {
    s.ai.responder = falha("quebrou");
    for (let i = 0; i < 2; i++) assert.equal((await s.pedir(PRO, "POST", "/trends", {})).status, 502);
    s.ai.responder = () => ({ text: JSON.stringify({ trends: [{ kind: "week", title: "Natal", why: "procura", postIdea: "Mostre a mesa" }] }) });
    s.ai.demora = 100;
    const r = await Promise.all([1, 2].map(() => s.pedir(PRO, "POST", "/trends", {})));
    assert.deepEqual(r.map((x) => x.status).sort(), [200, 429]);
    assert.equal(s.ai.pedidos.length, 3, "a recusada não chama a IA");
  });
});

describe("vídeo com IA", () => {
  const pasta = async (id: number) => (await s.sql("SELECT result->>'folder' AS f FROM social_generations WHERE id = $1", [id]))[0].f as string;
  const pronto = (uri: string) => ({ done: true, response: { generatedVideos: [{ video: { uri } }] } });

  test("clipe → extensão → pronto: 5 gerações, um só pedido de extensão mesmo com dois ecrãs a perguntar", async () => {
    const v = await s.pedir(PRO, "POST", "/video", { idea: "Menu de Natal", network: "instagram" });
    assert.deepEqual([v.status, v.corpo.status], [200, "part1"], JSON.stringify(v.corpo));
    assert.equal((await geracoes(PRO)).used, 5);
    const f = await pasta(v.corpo.id);
    s.ai.operacoes["operacao-1"] = pronto(`gs://${BUCKET}/${f}part1/a.mp4`);
    s.ai.demora = 50;
    await Promise.all([s.pedir(PRO, "GET", `/video/${v.corpo.id}`), s.pedir(PRO, "GET", `/video/${v.corpo.id}`)]);
    assert.equal(s.ai.videos.length, 2, "um clipe e uma extensão");
    s.ai.operacoes["operacao-2"] = pronto(`gs://${BUCKET}/${f}part2/b.mp4`);
    const fim = (await s.pedir(PRO, "GET", `/video/${v.corpo.id}`)).corpo;
    assert.equal(fim.status, "done");
    assert.ok(fim.url.startsWith(`https://storage.googleapis.com/${BUCKET}/${f}part2/b.mp4?`));
    assert.equal((await s.pedir(AGENCIA, "GET", `/video/${v.corpo.id}`)).status, 404);
    assert.equal((await s.pedir(PRO, "GET", "/videos")).corpo.videos.length, 1);
  });

  test("a Google recusa, ou devolve um ficheiro de outra pasta: falhado, sem endereço e sem gastar gerações", async () => {
    for (const op of [{ done: true, response: { raiMediaFilteredCount: 1 } }, pronto(`gs://${BUCKET}/social/2/video-6f1c2f3a-1b2c-4d5e-8f90-123456789abc/x.mp4`)]) {
      const v = await s.pedir(PRO, "POST", "/video", { idea: "Menu de Natal", network: "tiktok" });
      s.ai.operacoes[`operacao-${s.ai.videos.length}`] = op;
      const r = (await s.pedir(PRO, "GET", `/video/${v.corpo.id}`)).corpo;
      assert.deepEqual([r.status, r.url], ["failed", null]);
      assert.match(r.message, /Não gastou gerações/);
    }
    assert.equal((await geracoes(PRO)).used, 0);
  });

  test("a resposta perdeu-se e a pessoa voltou a pedir: recebe o mesmo vídeo e não gasta outras 5 gerações", async () => {
    const { id: draftsId } = (await s.pedir(PRO, "POST", "/generate", { idea: "Menu de Natal" })).corpo;
    const pedir = (network: string) => s.pedir(PRO, "POST", "/video", { idea: "Menu de Natal", network, draftsId });
    const dois = await Promise.all([pedir("instagram"), pedir("instagram")]);
    const outra = await pedir("instagram");
    assert.deepEqual([...dois, outra].map((r) => [r.status, r.corpo.id]), Array(3).fill([200, dois[0].corpo.id]));
    assert.equal(s.ai.videos.length, 1);
    assert.equal((await geracoes(PRO)).used, 6, "os textos (1) e um só vídeo (5)");
    assert.notEqual((await pedir("tiktok")).corpo.id, outra.corpo.id, "outra rede é outro vídeo");
    await s.sql("UPDATE social_generations SET result = result || '{\"status\":\"done\"}' WHERE id = $1", [outra.corpo.id]);
    assert.notEqual((await pedir("instagram")).corpo.id, outra.corpo.id, "refazer um que já acabou é um vídeo novo");
  });

  test("4 vídeos por mês no Profissional: o 4.º passa, o 5.º não; ao mesmo tempo, só um fica com a última vaga", async () => {
    const jaTem = (n: number) => s.sql("INSERT INTO social_generations (user_id, kind, result) SELECT 1, 'video', '{\"status\":\"done\"}' FROM generate_series(1, $1::int)", [n]);
    const video = () => s.pedir(PRO, "POST", "/video", { idea: "Menu de Natal", network: "instagram" });
    await jaTem(3);
    assert.equal((await video()).status, 200);
    assert.equal((await video()).corpo.code, "social_video_limit");
    await s.limpar();
    await jaTem(3);
    const r = await Promise.all([video(), video(), video()]);
    assert.deepEqual(r.map((x) => x.status).sort(), [200, 429, 429]);
    assert.equal(s.ai.videos.length, 1);
  });
});

describe("perfil", () => {
  test("Agência: o perfil base vale para todos, o do negócio só para ele; outra conta não chega lá", async () => {
    assert.equal((await s.pedir(AGENCIA, "PUT", "/profile", { fields: { tone: "humorous", hashtags: "#base" } })).status, 200);
    await s.pedir(AGENCIA, "PUT", "/profile", { establishmentId: 40, fields: { tone: "warm" } });
    const [a, b] = await Promise.all([40, 41].map(async (e) => (await s.pedir(AGENCIA, "GET", `/profile?establishmentId=${e}`)).corpo.effective));
    assert.deepEqual([a.tone, a.hashtags, b.tone], ["warm", "#base", "humorous"]);
    await s.pedir(AGENCIA, "PUT", "/profile", { establishmentId: 40, fields: { tone: null } });
    assert.equal((await s.pedir(AGENCIA, "GET", "/profile?establishmentId=40")).corpo.effective.tone, "humorous", "apagar volta ao base");
    assert.equal((await s.pedir(PRO, "GET", "/profile?establishmentId=40")).status, 404);
    assert.equal((await s.pedir(PRO, "PUT", "/profile", { establishmentId: 40, fields: { tone: "warm" } })).status, 404);
  });

  test("a IA recebe o perfil do negócio pedido, e só o dele", async () => {
    await s.sql("INSERT INTO reviews (id, establishment_id, platform, author_name, rating, review_text) VALUES (400, 40, 'google', 'Ivo Reis', 5, 'Muito bom.') ");
    await s.pedir(AGENCIA, "PUT", "/profile", { establishmentId: 40, fields: { contact: "Reservas: 200 000 040" } });
    await s.pedir(AGENCIA, "PUT", "/profile", { establishmentId: 41, fields: { contact: "Reservas: 200 000 041" } });
    for (const [c, corpo] of [["/generate", { idea: "Menu de Natal", establishmentId: 40 }], ["/from-review", { reviewId: 400 }]] as const) {
      s.ai.pedidos = [];
      assert.equal((await s.pedir(AGENCIA, "POST", c, corpo)).status, 200, c);
      const pedido = JSON.stringify(s.ai.pedidos[0]);
      assert.match(pedido, /200 000 040/, c);
      assert.doesNotMatch(pedido, /200 000 041/, c);
    }
  });
});

describe("calendário", () => {
  const amanha = () => new Date(Date.now() + 86_400_000);
  const janela = () => `from=${new Date(Date.now() - 86_400_000).toISOString()}&to=${new Date(Date.now() + 30 * 86_400_000).toISOString()}`;
  const post = (extra: any = {}) => ({ platform: "instagram", text: "Menu de Natal", scheduledFor: amanha().toISOString(), ...extra });

  test("agendar, ver, marcar como publicada; não volta a mudar", async () => {
    const r = await s.pedir(PRO, "POST", "/schedule", post());
    assert.equal(r.status, 201, JSON.stringify(r.corpo));
    assert.equal((await s.pedir(PRO, "GET", `/schedule?${janela()}`)).corpo.items.length, 1);
    assert.equal((await s.pedir(PRO, "PATCH", `/schedule/${r.corpo.id}`, { action: "publicado" })).corpo.status, "publicado");
    assert.equal((await s.pedir(PRO, "PATCH", `/schedule/${r.corpo.id}`, { action: "cancelado" })).status, 404);
  });

  test("outra conta não vê nem muda; negócio e imagem de outra conta não entram", async () => {
    const r = await s.pedir(PRO, "POST", "/schedule", post());
    assert.equal((await s.pedir(ESSENCIAL, "PATCH", `/schedule/${r.corpo.id}`, { action: "cancelado" })).status, 404);
    assert.equal((await s.pedir(ESSENCIAL, "GET", `/schedule?${janela()}`)).corpo.items.length, 0);
    assert.equal((await s.pedir(PRO, "POST", "/schedule", post({ establishmentId: 20 }))).status, 404);
    const img = await s.pedir(ESSENCIAL, "POST", "/image", { prompt: "mesa de Natal" });
    const semImagem = await s.pedir(PRO, "POST", "/schedule", post({ imageId: img.corpo.id }));
    assert.deepEqual([semImagem.status, semImagem.corpo.imageUrl], [201, null]);
    const minha = await s.pedir(ESSENCIAL, "POST", "/schedule", post({ imageId: img.corpo.id }));
    assert.match(minha.corpo.imageUrl, new RegExp(`^/api/social/images/${img.corpo.id}\\?`));
  });

  test("Agência: cada negócio tem o seu calendário; pedidos inválidos dão 400", async () => {
    await s.pedir(AGENCIA, "POST", "/schedule", post({ establishmentId: 40 }));
    const de = async (q: string) => (await s.pedir(AGENCIA, "GET", `/schedule?${janela()}${q}`)).corpo.items.length;
    assert.deepEqual([await de("&establishmentId=40"), await de("&establishmentId=41"), await de("")], [1, 0, 0]);
    for (const corpo of [post({ platform: "myspace" }), post({ text: "" }), post({ scheduledFor: "ontem" }), post({ scheduledFor: "2020-01-01T10:00:00Z" })]) {
      assert.equal((await s.pedir(AGENCIA, "POST", "/schedule", corpo)).status, 400, JSON.stringify(corpo));
    }
    assert.equal((await s.pedir(AGENCIA, "GET", "/schedule?from=x&to=y")).status, 400);
  });
});
