// Resolve os casos de contraste que o axe deixa como «incompletos» (RJ-A11Y.1).
// Sem isto, texto com pouco contraste sobre um gradiente, ou tapado por uma barra fixa no momento
// da verificação, passava sem aviso. Corre na página depois de axe.run(); devolve só o que falha.
//   1. Volta a verificar o elemento com ele a meio do ecrã (resolve os «tapado» por barras fixas).
//   2. Texto por trás de uma janela modal aberta não se vê: não conta.
//   3. Se o fundo é um gradiente, mede o contraste do texto contra cada cor do gradiente (a pior conta).
//   4. Se o axe acha que algo o tapa mas o texto está à frente em todos os pontos (ex.: menu lateral fixo),
//      mede o contraste contra as cores de fundo dos elementos que o contêm.
//   5. O que continuar por resolver conta como problema, com o motivo do axe.
// Ignora «nonBmp» (ícones e símbolos, não texto) e uma letra solta escondida do leitor de ecrã
// («shortTextContent» com aria-hidden: letra de um logótipo, como o «f» do Facebook).
window.__rjContrasteIncompleto = async (incomplete) => {
  const IGNORAR = ['nonBmp'];
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  // Converte qualquer cor CSS em [r, g, b, a] sRGB pintando um píxel.
  const rgba = (cor) => {
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = cor; cx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255];
  };
  const sobre = (c, f) => [0, 1, 2].map(i => c[i] * c[3] + f[i] * (1 - c[3])).concat(1);
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const razao = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const minimo = (el, dados) => {
    const esperado = parseFloat((dados && dados.expectedContrastRatio) || '');
    if (esperado) return esperado;
    const cs = getComputedStyle(el), px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
    return px >= 24 || (bold && px >= 18.66) ? 3 : 4.5;
  };
  // Cor sólida de fundo por baixo de um elemento (para cores com transparência no gradiente).
  const fundoSolido = (el) => {
    for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) return c[3] < 1 ? sobre(c, [255, 255, 255, 1]) : c; }
    return [255, 255, 255, 1];
  };
  const gradiente = (el, dados) => {
    for (let e = el; e; e = e.parentElement) {
      const img = getComputedStyle(e).backgroundImage;
      if (!img.includes('gradient')) continue;
      const cores = img.match(/(rgba?|oklch|oklab|hsla?|color)\([^()]*\)|#[0-9a-f]{3,8}\b/gi) || [];
      if (!cores.length) return null;
      const base = fundoSolido(e.parentElement);
      const fg = rgba(getComputedStyle(el).color);
      const pior = Math.min(...cores.map(c => { const bg = sobre(rgba(c), base); return razao(sobre(fg, bg), bg); }));
      return { pior, minimo: minimo(el, dados) };
    }
    return null;
  };
  // Fundo pelas camadas dos elementos que o contêm (null se houver um gradiente pelo caminho).
  const fundoPilha = (el) => {
    const camadas = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage.includes('gradient')) return null;
      const c = rgba(cs.backgroundColor);
      if (c[3] > 0) { camadas.push(c); if (c[3] >= 1) break; }
    }
    return camadas.reverse().reduce((bg, c) => sobre(c, bg), [255, 255, 255, 1]);
  };
  // O texto está à frente de tudo em cinco pontos da sua área?
  const aFrente = (el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    return [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9], [0.5, 0.5]].every(([a, b]) => {
      const e = document.elementFromPoint(r.left + r.width * a, r.top + r.height * b);
      return e && (e === el || el.contains(e));
    });
  };
  const atrasDeModal = (el) => [...document.querySelectorAll('[aria-modal="true"]')].some(d => d.getClientRects().length && !d.contains(el));
  const TAPADO = ['elmPartiallyObscured', 'elmPartiallyObscuring', 'bgOverlap'];
  const problemas = [];
  const falha = (n, motivo) => problemas.push({ motivo, html: n.html.slice(0, 160) });
  for (const regra of incomplete.filter(v => v.id === 'color-contrast')) {
    for (const n of regra.nodes) {
      const chave = (n.any[0] && n.any[0].data && n.any[0].data.messageKey) || '?';
      if (IGNORAR.includes(chave)) continue;
      const el = document.querySelector(n.target[0]);
      if (!el) { falha(n, `${chave}: elemento não encontrado`); continue; }
      if (atrasDeModal(el)) continue;
      el.scrollIntoView({ block: 'center' });
      const r = await axe.run(el, { runOnly: ['color-contrast'], elementRef: true });
      const meu = (lista) => lista.flatMap(v => v.nodes).find(x => x.element === el);
      const v = meu(r.violations);
      if (v) { falha(n, `contraste ${(v.any[0] && v.any[0].data && v.any[0].data.contrastRatio) || '?'}:1`); continue; }
      if (meu(r.passes)) continue;
      const inc = meu(r.incomplete);
      const chave2 = inc ? ((inc.any[0] && inc.any[0].data && inc.any[0].data.messageKey) || '?') : chave;
      if (IGNORAR.includes(chave2)) continue;
      if (chave2 === 'shortTextContent' && el.closest('[aria-hidden="true"]')) continue;
      const g = chave2 === 'bgGradient' ? gradiente(el, inc && inc.any[0] && inc.any[0].data) : null;
      if (g) { if (g.pior + 1e-6 < g.minimo) falha(n, `contraste ${g.pior.toFixed(2)}:1 sobre gradiente (mínimo ${g.minimo}:1)`); continue; }
      if (TAPADO.includes(chave2) && aFrente(el)) {
        const dados = inc && inc.any[0] && inc.any[0].data;
        const bg = fundoPilha(el);
        const gg = bg ? null : gradiente(el, dados);
        const valor = bg ? razao(sobre(rgba(getComputedStyle(el).color), bg), bg) : gg && gg.pior;
        const min = minimo(el, dados);
        if (valor == null) falha(n, `${chave2}: o axe não consegue medir o contraste`);
        else if (valor + 1e-6 < min) falha(n, `contraste ${valor.toFixed(2)}:1 (mínimo ${min}:1)`);
        continue;
      }
      falha(n, `${chave2}: o axe não consegue medir o contraste`);
    }
  }
  window.scrollTo(0, 0);
  return problemas;
};
