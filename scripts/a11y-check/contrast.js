// Resolve os casos de contraste que o axe deixa como «incompletos» (RJ-A11Y.1).
// Sem isto, texto com pouco contraste sobre um gradiente, ou com algo por baixo que o axe não sabe medir,
// passava sem aviso. Corre na página depois de axe.run(); devolve só o que falha.
//   1. Ignora ícones e símbolos («nonBmp»), uma letra solta escondida do leitor de ecrã (letra de um
//      logótipo, como o «f» do Facebook) e o que está por trás de uma janela modal aberta (não se vê).
//   2. Volta a verificar o elemento com ele a meio do ecrã (resolve o que estava tapado por barras fixas).
//   3. Mede ele próprio em três pontos de cada linha do texto: nada que não seja do texto pode estar por cima; o fundo
//      são todas as camadas por baixo nesse ponto (document.elementsFromPoint), com transparências,
//      opacidade e cada cor de cada gradiente (conta a pior combinação).
//      Limite conhecido: a opacidade de um pai é aplicada camada a camada e não ao grupo; só muda o
//      resultado perto do mínimo.
//   4. O que não der para medir (imagem de fundo, cor que o navegador não reconhece) conta como problema.
window.__rjContrasteIncompleto = async (incomplete) => {
  const IGNORAR = ['nonBmp'];
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  // Converte uma cor CSS em [r, g, b, a] sRGB pintando um píxel (null se o navegador não a reconhece).
  const rgba = (cor) => {
    if (!CSS.supports('color', cor)) return null;
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = cor; cx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255];
  };
  // «c» por cima de «f» (cores com alfa, não pré-multiplicadas).
  const sobre = (c, f) => {
    const a = c[3] + f[3] * (1 - c[3]);
    if (a === 0) return [0, 0, 0, 0];
    return [0, 1, 2].map(i => (c[i] * c[3] + f[i] * f[3] * (1 - c[3])) / a).concat(a);
  };
  const BRANCO = [255, 255, 255, 1]; // o que fica por baixo de tudo (fundo do navegador)
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const razao = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const minimo = (el, dados) => {
    const esperado = parseFloat((dados && dados.expectedContrastRatio) || '');
    if (esperado) return esperado;
    const cs = getComputedStyle(el), px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
    return px >= 24 || (bold && px >= 18.66) ? 3 : 4.5;
  };
  // Opacidade efetiva: produto da do elemento e de todos os que o contêm.
  const opacidade = (e) => { let o = 1; for (; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
  // Camadas de fundo de um elemento, de cima para baixo; cada camada é uma lista de cores possíveis
  // (uma para a cor de fundo; uma por cor do gradiente). null se não der para medir.
  const camadas = (e) => {
    const cs = getComputedStyle(e), o = opacidade(e), out = [];
    const img = cs.backgroundImage;
    if (img && img !== 'none') {
      if (/url\(/i.test(img) || !img.includes('gradient')) return null;
      // Funções mais interiores (rgb, oklch, lab, lch, hwb, color…) e cores em hexadecimal.
      const cores = (img.match(/[a-z-]+\([^()]*\)|#[0-9a-f]{3,8}\b/gi) || []).filter(c => !/gradient\(/i.test(c));
      const lidas = cores.map(rgba);
      if (!lidas.length || lidas.some(c => !c)) return null;
      out.push(lidas.map(c => [c[0], c[1], c[2], c[3] * o]));
    }
    const bg = rgba(cs.backgroundColor);
    if (!bg) return null;
    if (bg[3] > 0) out.push([[bg[0], bg[1], bg[2], bg[3] * o]]);
    return out;
  };
  // Pior contraste do texto num ponto; null se algo de fora o tapa ou se o fundo não dá para medir.
  const noPonto = (el, x, y) => {
    const pilha = document.elementsFromPoint(x, y);
    const i = pilha.findIndex(e => el === e || el.contains(e));
    if (i < 0 || pilha.slice(0, i).some(e => !el.contains(e))) return null;
    let fundos = [[0, 0, 0, 0]];
    for (const e of pilha.slice(i).filter(e => e === el || !el.contains(e))) {
      const cs = camadas(e);
      if (!cs) return null;
      // Cada camada nova fica por baixo do que já se juntou.
      for (const opcoes of cs) fundos = fundos.flatMap(f => opcoes.map(c => sobre(f, c)));
      if (fundos.length > 64) return null;
    }
    const cor = rgba(getComputedStyle(el).color);
    if (!cor) return null;
    const fg = [cor[0], cor[1], cor[2], cor[3] * opacidade(el)];
    const bgs = fundos.map(f => sobre(f, BRANCO));
    // Num gradiente, as cores do meio ficam entre as das pontas: se a luminância do texto está entre
    // a do fundo mais escuro e a do mais claro, algures o fundo tem a mesma luminância (≈1:1).
    if (bgs.length > 1) {
      const ls = bgs.map(lum), lt = lum(sobre(fg, bgs[0]));
      if (lt > Math.min(...ls) && lt < Math.max(...ls)) return 1;
    }
    return Math.min(...bgs.map(bg => razao(sobre(fg, bg), bg)));
  };
  // Mede nos retângulos do próprio texto (linhas), não na caixa do elemento: a caixa pode ir até à
  // margem e apanhar, por exemplo, o botão flutuante da Ajuda IA onde não há texto.
  const medir = (el) => {
    const rg = document.createRange(); rg.selectNodeContents(el);
    const linhas = [...rg.getClientRects()].filter(r => r.width >= 1 && r.height >= 1);
    if (!linhas.length) return null;
    let pior = Infinity;
    for (const r of linhas) {
      const x0 = Math.max(r.left, 0), x1 = Math.min(r.right, innerWidth), y0 = Math.max(r.top, 0), y1 = Math.min(r.bottom, innerHeight);
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      for (const [a, b] of [[0.1, 0.5], [0.5, 0.5], [0.9, 0.5]]) {
        const v = noPonto(el, x0 + (x1 - x0) * a, y0 + (y1 - y0) * b);
        if (v == null) return null;
        pior = Math.min(pior, v);
      }
    }
    return pior === Infinity ? null : pior;
  };
  const atrasDeModal = (el) => [...document.querySelectorAll('[aria-modal="true"]')].some(d => d.getClientRects().length && !d.contains(el));
  const problemas = [];
  const falha = (n, motivo) => problemas.push({ motivo, html: n.html.slice(0, 160) });
  for (const regra of incomplete.filter(v => v.id === 'color-contrast')) {
    for (const n of regra.nodes) {
      const chave = (n.any[0] && n.any[0].data && n.any[0].data.messageKey) || '?';
      if (IGNORAR.includes(chave)) continue;
      const el = document.querySelector(n.target[0]);
      if (!el) { falha(n, `${chave}: elemento não encontrado`); continue; }
      if (chave === 'shortTextContent' && el.closest('[aria-hidden="true"]')) continue;
      if (atrasDeModal(el)) continue;
      el.scrollIntoView({ block: 'center' });
      const r = await axe.run(el, { runOnly: ['color-contrast'], elementRef: true });
      const meu = (lista) => lista.flatMap(v => v.nodes).find(x => x.element === el);
      const v = meu(r.violations);
      if (v) { falha(n, `contraste ${(v.any[0] && v.any[0].data && v.any[0].data.contrastRatio) || '?'}:1`); continue; }
      if (meu(r.passes)) continue;
      const inc = meu(r.incomplete);
      const dados = inc && inc.any[0] && inc.any[0].data;
      const chave2 = (dados && dados.messageKey) || chave;
      if (IGNORAR.includes(chave2)) continue;
      // elementsFromPoint não vê elementos com pointer-events: none (ex.: um esbatido decorativo por cima):
      // liga-os todos enquanto mede.
      const pe = document.createElement('style'); pe.textContent = '*{pointer-events:auto!important}';
      document.head.appendChild(pe);
      let valor; try { valor = medir(el); } finally { pe.remove(); }
      const min = minimo(el, dados);
      if (valor == null) falha(n, `${chave2}: não dá para medir o contraste`);
      else if (valor + 1e-6 < min) falha(n, `contraste ${valor.toFixed(2)}:1 (mínimo ${min}:1, ${chave2})`);
    }
  }
  window.scrollTo(0, 0);
  return problemas;
};
