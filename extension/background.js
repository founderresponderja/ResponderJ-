// Responder Já — extensão de Chrome (RJ-13.3).
// Menu do botão direito: selecionar o texto de uma avaliação → "Gerar resposta com Responder Já".
// O texto fica guardado para a janela da extensão o usar.
// As respostas também são pedidas aqui e não na janela: o Chrome fecha a janela quando se clica na página,
// e a geração (1 crédito) perdia-se.
importScripts("api.js");

const MENU_ID = "rj-generate";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Gerar resposta com Responder Já",
    contexts: ["selection"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  await chrome.storage.session.set({
    pendingReview: { text: String(info.selectionText || "").slice(0, 5000), tabId: tab?.id ?? null, url: tab?.url ?? "" },
  });
  try {
    await chrome.action.openPopup();
  } catch {
    // Versões do Chrome sem openPopup a partir do menu: avisar no ícone.
    await chrome.action.setBadgeText({ text: "1" });
    await chrome.action.setBadgeBackgroundColor({ color: "#E39A1F" });
  }
});

/**
 * Uma geração de cada vez, guardada em chrome.storage.session (só na memória; apaga-se ao fechar o Chrome):
 * { id, state: "running" | "done" | "error", startedAt, tabId, picked (texto da página, antes de editado), input, data | message, status }.
 */
async function generate(job) {
  // O Chrome para este ficheiro ao fim de 30 s sem atividade: um pedido à API do Chrome mantém-no vivo.
  const alive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  let end;
  try {
    end = { state: "done", data: await api("/generate", { method: "POST", body: JSON.stringify(job.input) }) };
  } catch (e) {
    end = { state: "error", message: e.message, status: e.status ?? null };
  } finally {
    clearInterval(alive);
  }
  // Se entretanto a chave foi desligada ou começou outra geração, este resultado já não interessa.
  const { job: current } = await chrome.storage.session.get("job");
  if (current?.id === job.id) await chrome.storage.session.set({ job: { ...job, ...end } });
}

/**
 * O Chrome pode parar este ficheiro a meio (falha, atualização). Ao arrancar outra vez não há nada a correr: uma
 * geração «running» ficou perdida, e a pessoa tem de saber que o crédito pode já ter sido gasto.
 */
const ready = (async () => {
  const { job } = await chrome.storage.session.get("job");
  if (job?.state !== "running") return;
  await chrome.storage.session.set({ job: { ...job, state: "error", message: "A geração foi interrompida e pode ter gasto 1 crédito. Veja os créditos antes de repetir." } });
})();

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // As outras mensagens ("ping") só servem para acordar este ficheiro.
  if (msg?.type !== "generate" || sender.id !== chrome.runtime.id) return;
  (async () => {
    await ready;
    // Uma geração de cada vez: outra por cima fazia perder a primeira, já paga (120 s: tempo máximo do servidor).
    const { job: other } = await chrome.storage.session.get("job");
    if (other?.state === "running" && Date.now() - other.startedAt < 120000) return reply({ busy: true });
    const job = { id: crypto.randomUUID(), state: "running", startedAt: Date.now(), tabId: msg.tabId ?? null, picked: msg.picked || "", input: msg.input };
    await chrome.storage.session.set({ job });
    reply({ id: job.id });
    await generate(job);
  })();
  return true; // a resposta chega depois
});
