// Responder Já — janela da extensão (RJ-13.3).
// Gera 3 respostas para a avaliação selecionada e insere a escolhida no campo de resposta da página.
// O pedido é feito no background.js, e a última geração fica guardada até haver outra ou até fechar o Chrome.

const $ = (id) => document.getElementById(id);
const TIPOS = { concise: "curta", balanced: "equilibrada", detailed: "detalhada" };
const JOB_TIMEOUT_MS = 120000; // o servidor desiste aos 120 s (vercel.json)
const GENERATE_LABEL = "Gerar 3 respostas (1 crédito)";
let accountLoaded = false;
let shownJob = null;
// Separador e avaliação desta janela: só mostra as respostas que são dela.
const here = { tabId: null, text: "", picked: "" };
const sameText = (a, b) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();
const isHere = (job) => job.tabId === here.tabId && (!here.text || sameText(here.text, job.input.reviewText) || sameText(here.text, job.picked || ""));
const OTHER_READY = "As respostas da outra avaliação estão prontas. Para as ver, abra a extensão na página dela, sem texto selecionado.";

/** Limpa e volta a escrever: o mesmo aviso duas vezes seguidas também é lido pelo leitor de ecrã. */
function say(id, message) {
  const el = $(id);
  clearTimeout(el.timer);
  el.textContent = "";
  if (message) el.timer = setTimeout(() => { el.textContent = message; }, 60);
}

const showCredits = (n) => { $("credits").textContent = n === 1 ? "1 crédito" : `${n} créditos`; };

function platformFromUrl(url) {
  const u = String(url || "");
  if (/booking\.com/.test(u)) return "booking";
  if (/tripadvisor\./.test(u)) return "tripadvisor";
  if (/facebook\.com/.test(u)) return "facebook";
  return "google_maps";
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

/** Texto selecionado na página, também dentro de molduras (precisa da permissão activeTab, dada ao abrir a extensão). */
async function selectedText(tabId) {
  try {
    const frames = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => String(window.getSelection() || "").trim() });
    return frames.map((f) => f?.result || "").find(Boolean) || "";
  } catch {
    return ""; // páginas do Chrome e da loja não deixam ler
  }
}

/**
 * Corre dentro da página (tem de ser autónoma). Sem texto: diz que campo há nesta moldura (2 = o cursor está num
 * campo de resposta; 1 = há um vazio à vista; 0 = nenhum). Com texto: escreve-o nesse campo.
 * Só conta textarea e campos editáveis, e nunca uma caixa de pesquisa.
 */
function replyField(text) {
  const visible = (el) => !!el.getClientRects().length;
  // A pesquisa do Google é uma textarea: reconhece-se pelo papel (combobox, searchbox) ou por estar num formulário de pesquisa.
  const isSearch = (el) => !!el.closest("[role='search'], [role='combobox'], [role='searchbox']") || el.getAttribute("name") === "q";
  const isEditable = (el) => !!el && !isSearch(el) && ((el.tagName === "TEXTAREA" && !el.disabled && !el.readOnly) || el.isContentEditable);
  let el = document.activeElement;
  const focused = isEditable(el);
  if (!focused) {
    el = [...document.querySelectorAll("textarea, [contenteditable]")]
      .find((x) => isEditable(x) && visible(x) && !String(x.value ?? x.textContent ?? "").trim()) || null;
  }
  if (typeof text !== "string") return focused ? 2 : el ? 1 : 0;
  if (!el) return 0;
  el.focus();
  if (el.isContentEditable) {
    document.execCommand("selectAll", false);
    document.execCommand("insertText", false, text);
  } else {
    // Atribuição pelo "setter" nativo, para os sites feitos com React reconhecerem a alteração.
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  return 1;
}

async function insertIntoPage(tabId, text) {
  const frames = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: replyField });
  const best = frames.filter((f) => f.result > 0).sort((a, b) => b.result - a.result)[0];
  if (!best) return false;
  const [r] = await chrome.scripting.executeScript({ target: { tabId, frameIds: [best.frameId] }, func: replyField, args: [text] });
  return !!r?.result;
}

function showSetup(message = "") {
  $("main").hidden = true;
  $("setup").hidden = false;
  say("setup-error", message);
  $("key").focus(); // RJ-A11Y.2: o foco vai para onde há que agir
}

function fillAccount(me, saved) {
  accountLoaded = true;
  showCredits(me.credits);
  const select = $("business");
  select.innerHTML = "";
  for (const e of me.establishments) select.add(new Option(e.name, e.id));
  if (!me.establishments.length) select.add(new Option("(sem negócio)", ""));
  if (saved && me.establishments.some((e) => String(e.id) === String(saved))) select.value = String(saved);
}

async function loadAccount() {
  const { establishmentId } = await chrome.storage.local.get("establishmentId");
  fillAccount(await api("/me"), establishmentId);
}

async function showMain() {
  $("setup").hidden = true;
  $("main").hidden = false;
  const tab = await activeTab();
  const { pendingReview: pending, job, seenJob } = await chrome.storage.session.get(["pendingReview", "job", "seenJob"]);
  await chrome.storage.session.remove("pendingReview");
  await chrome.action.setBadgeText({ text: "" });
  const text = pending?.text || (tab?.id ? await selectedText(tab.id) : "");
  // A última geração volta a aparecer no mesmo separador, a não ser que haja outra avaliação selecionada.
  here.tabId = tab?.id ?? null;
  here.text = here.picked = text; // o texto tal como veio da página, mesmo que a pessoa o edite antes de gerar
  const reuse = !!job && isHere(job);
  $("platform").value = reuse ? job.input.platform : platformFromUrl(pending?.url || tab?.url);
  $("review").value = reuse ? job.input.reviewText : text;
  if (reuse) showJob(job);
  else if (job?.state === "done" && job.id !== seenJob) say("error", OTHER_READY); // pagas e ainda por ver
}

function setBusy(busy) {
  // aria-disabled em vez de disabled: um botão desativado perde o foco do teclado.
  const btn = $("generate");
  btn.textContent = busy ? "A gerar…" : GENERATE_LABEL;
  for (const attr of ["aria-disabled", "aria-busy"]) {
    if (busy) btn.setAttribute(attr, "true"); else btn.removeAttribute(attr);
  }
}

/** Outra chave (talvez de outra conta) ou chave desligada: nada da anterior pode ficar à vista nem guardado. */
async function forgetReview() {
  await chrome.storage.session.remove("job");
  clearTimeout(showJob.timer);
  shownJob = null;
  accountLoaded = false;
  setBusy(false);
  for (const id of ["results", "credits", "error", "status"]) say(id, "");
  $("review").value = "";
}

/** Mostra o estado de uma geração; é chamada ao abrir a janela e cada vez que o background.js o muda. */
function showJob(job) {
  clearTimeout(showJob.timer);
  shownJob = job;
  const waited = Date.now() - job.startedAt;
  if (job.state === "running" && waited < JOB_TIMEOUT_MS) {
    setBusy(true);
    say("status", "A gerar respostas…");
    showJob.timer = setTimeout(() => showJob(job), JOB_TIMEOUT_MS - waited);
    return;
  }
  setBusy(false);
  say("status", "");
  if (job.state === "done") {
    chrome.storage.session.set({ seenJob: job.id });
    return renderResults(job.data, job.tabId);
  }
  if (job.status === 401) return showSetup(job.message);
  say("error", job.message || "A geração não terminou. Tente outra vez.");
}

function renderResults(data, tabId) {
  const box = $("results");
  box.innerHTML = "";
  data.variations.forEach((v, i) => {
    const card = document.createElement("div");
    card.className = "result";
    card.tabIndex = -1;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", `Resposta ${i + 1} de ${data.variations.length}${TIPOS[v.type] ? `, ${TIPOS[v.type]}` : ""}`);
    const tipo = document.createElement("div");
    tipo.className = "tipo";
    tipo.textContent = TIPOS[v.type] || v.type || "";
    const p = document.createElement("p");
    p.id = `resposta-${i + 1}`;
    p.textContent = v.text; // texto simples: nunca interpretado como HTML
    // A resposta sai na língua do cliente: o leitor de ecrã tem de a ler com a voz dessa língua.
    if (/^[a-z]{2}(-[A-Za-z]{2})?$/.test(data.language || "")) p.lang = data.language;
    card.setAttribute("aria-describedby", p.id);
    const acoes = document.createElement("div");
    acoes.className = "acoes";
    // O nome lido começa pelo texto que se vê no botão (comando de voz, WCAG 2.5.3).
    const inserir = document.createElement("button");
    inserir.className = "inserir";
    inserir.textContent = "Inserir na página";
    inserir.setAttribute("aria-label", `Inserir na página: resposta ${i + 1}`);
    inserir.onclick = async () => {
      try {
        if (await insertIntoPage(tabId, v.text)) window.close();
        else say("error", "Não encontrei o campo de resposta. Clique no campo da página e volte a abrir a extensão (as respostas ficam guardadas), ou use Copiar.");
      } catch {
        say("error", "Esta página não deixa inserir texto. Use Copiar.");
      }
    };
    const copiar = document.createElement("button");
    copiar.textContent = "Copiar";
    copiar.setAttribute("aria-label", `Copiar: resposta ${i + 1}`);
    copiar.onclick = async () => {
      try {
        await navigator.clipboard.writeText(v.text);
      } catch {
        return say("error", "Não foi possível copiar. Selecione o texto e copie à mão.");
      }
      copiar.textContent = "Copiado";
      copiar.setAttribute("aria-label", `Copiado: resposta ${i + 1}`);
      say("status", `Resposta ${i + 1} copiada.`);
    };
    acoes.append(inserir, copiar);
    card.append(tipo, p, acoes);
    box.append(card);
  });
  showCredits(data.creditsRemaining);
  // RJ-A11Y.2: anunciar o resultado e pôr o foco na primeira resposta (lê-se a resposta antes dos botões).
  say("status", `${data.variations.length} respostas prontas.`);
  box.querySelector(".result")?.focus();
}

$("key-form").onsubmit = async (event) => {
  event.preventDefault();
  const input = $("key");
  const key = input.value.trim();
  const refuse = (message) => { input.setAttribute("aria-invalid", "true"); showSetup(message); };
  if (!/^rjx_[A-Za-z0-9]{32}$/.test(key)) return refuse("A chave não tem o formato certo. Copie-a outra vez da app.");
  let me;
  try {
    me = await api("/me", { key });
  } catch (e) {
    return e.status === 401 ? refuse(e.message) : showSetup(e.message);
  }
  await forgetReview();
  await chrome.storage.local.set({ extensionKey: key });
  input.value = "";
  input.removeAttribute("aria-invalid");
  fillAccount(me);
  await showMain();
  if (!shownJob) $("review").focus();
};

$("generate").onclick = async () => {
  if ($("generate").getAttribute("aria-disabled") === "true") return;
  say("error", "");
  const reviewText = $("review").value.trim();
  if (reviewText.length < 3) {
    say("error", "Selecione o texto da avaliação na página ou cole-o aqui.");
    $("review").setAttribute("aria-invalid", "true");
    $("review").focus();
    return;
  }
  $("review").removeAttribute("aria-invalid");
  setBusy(true);
  try {
    // Sem rede ao abrir, os negócios não carregaram: tenta agora, para não gerar com o negócio errado.
    if (!accountLoaded) await loadAccount();
    const establishmentId = $("business").value || null;
    await chrome.storage.local.set({ establishmentId });
    const tab = await activeTab();
    here.tabId = tab?.id ?? null;
    here.text = reviewText;
    $("results").innerHTML = "";
    const sent = await chrome.runtime.sendMessage({ type: "generate", tabId: tab?.id ?? null, picked: here.picked, input: { reviewText, establishmentId, platform: $("platform").value } });
    if (sent?.busy) throw new Error("Já há uma geração a decorrer para outra avaliação. Espere que termine.");
  } catch (e) {
    setBusy(false);
    if (e.status === 401) return showSetup(e.message);
    say("error", e.message);
  }
};

chrome.storage.session.onChanged.addListener(({ job }) => {
  if (!job?.newValue || $("main").hidden) return;
  if (isHere(job.newValue)) return showJob(job.newValue);
  if (job.newValue.state === "done") say("error", OTHER_READY);
});

$("disconnect").onclick = async () => {
  await chrome.storage.local.remove(["extensionKey", "establishmentId"]);
  await forgetReview();
  showSetup("Chave desligada neste navegador. Para a apagar de vez, use a app.");
};

(async () => {
  if (!(await getKey())) return showSetup();
  await showMain();
  // Enquanto se gera, acorda o background.js se o Chrome o tiver parado: ele avisa logo que a geração se perdeu.
  setInterval(() => { if (shownJob?.state === "running") chrome.runtime.sendMessage({ type: "ping" }).catch(() => {}); }, 5000);
  try {
    const job = shownJob;
    await loadAccount();
    if (job?.input.establishmentId) $("business").value = String(job.input.establishmentId);
  } catch (e) {
    // Só uma chave recusada volta ao ecrã da chave; sem internet, a chave continua boa.
    if (e.status === 401) return showSetup(e.message);
    say("error", e.message);
  }
})();
