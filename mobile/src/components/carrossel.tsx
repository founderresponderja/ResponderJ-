import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AccessibilityInfo, Pressable, View } from 'react-native';

import { Folhas } from '@/components/pecas';
import { Botao, Campo, Nota, Text, TextoErro } from '@/components/ui';
import { API_URL, useApi } from '@/lib/api';
import { iaOcupada, textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { SEM_PECAS, insistWhileBusy, urlAbsoluta, type Geracao, type ImagemGerada, type Pecas, type Uso } from '@/lib/social';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, raio } from '@/theme';

type Imagem = { descricao: string; imagem: ImagemGerada | null; estado: 'pronta' | 'a-fazer' | 'erro'; restam: number };
type DoServidor = { id: number; attemptsPerSlide?: number; callsLeft?: number; slides: { description: string; image?: ImagemGerada | null; attempts?: number }[] };
const MIN = 2, MAX = 10;

// Maqueta 3B (aprovada a 23/12/2026): os pedidos e as regras são os do site (components/SocialCarouselPanel.tsx).
export function Carrossel({ geracao, legenda, uso, visivel, onCriado, onGastou, onPecas }: {
  geracao: Geracao; legenda: string; uso: Uso; visivel: boolean; onCriado: (id: number) => void; onGastou: () => void; onPecas: (p: Pecas) => void;
}) {
  const api = useApi();
  const [id, setId] = useState<number | null>(geracao.carouselId ?? null);
  const [imagens, setImagens] = useState<Imagem[] | null>(null);
  const [ordem, setOrdem] = useState<number[]>([]);
  const [atual, setAtual] = useState(0);
  const [quantas, setQuantas] = useState(5);
  const [pista, setPista] = useState('');
  const [aCriar, setACriar] = useState(false);
  const [tetoRestante, setTeto] = useState<number | null>(null);
  const [erro, setErro, vez] = useErro();
  const aberto = useRef(true);
  useEffect(() => { aberto.current = true; return () => { aberto.current = false; }; }, []);

  const ler = useCallback(async (qual: number) => {
    setErro(null);
    try {
      const c = await api<DoServidor>(`/social/carousel/${qual}`);
      if (!aberto.current) return;
      setImagens(c.slides.map((s) => ({ descricao: s.description, imagem: s.image ?? null, estado: s.image ? 'pronta' : 'erro', restam: Math.max(0, (c.attemptsPerSlide ?? 3) - (s.attempts ?? 0)) })));
      setOrdem(c.slides.map((_, i) => i));
      setTeto(c.callsLeft ?? null);
    } catch (e) { if (aberto.current) setErro(textoDoErro(e, t('Não foi possível abrir o carrossel.', 'Could not open the carousel.', 'No se pudo abrir el carrusel.'))); }
  }, [api, setErro]);
  // Só o que já existia ao abrir: o que se cria aqui está à vista, e lê-lo a meio parava as imagens.
  const jaExistia = useRef(geracao.carouselId ?? null);
  useEffect(() => { if (jaExistia.current) ler(jaExistia.current); }, [ler]);

  const mudar = (i: number, m: Partial<Imagem>) => setImagens((l) => l?.map((x, k) => (k === i ? { ...x, ...m } : x)) ?? l);
  /** Falso: não vale a pena pedir as seguintes. */
  const fazer = async (carrossel: number, i: number): Promise<boolean> => {
    mudar(i, { estado: 'a-fazer' });
    try {
      const r = await insistWhileBusy(() => api<ImagemGerada & { attemptsLeft: number; callsLeft?: number }>(`/social/carousel/${carrossel}/slides/${i}/image`, { method: 'POST', body: '{}' }), iaOcupada, () => aberto.current);
      if (!aberto.current) return false;
      mudar(i, { estado: 'pronta', imagem: { id: r.id, imageUrl: r.imageUrl, altText: r.altText }, restam: r.attemptsLeft });
      if (typeof r.callsLeft === 'number') setTeto(r.callsLeft);
      return true;
    } catch (e) {
      if (!aberto.current) return false;
      // Ao refazer, a imagem que já existia continua lá.
      // Com a IA sobrecarregada não se pedem as seguintes: ficam todas com «Tentar outra vez».
      const parar = iaOcupada(e);
      setImagens((l) => l?.map((x, k) => (k === i || (parar && x.estado === 'a-fazer') ? { ...x, estado: x.imagem ? 'pronta' : 'erro' } : x)) ?? l);
      setErro(textoDoErro(e, t('Uma imagem não foi feita. Tente outra vez.', 'One image was not made. Try again.', 'Una imagen no se ha hecho. Inténtelo de nuevo.')));
      return !parar;
    }
  };

  const criar = async () => {
    setACriar(true); setErro(null);
    try {
      const c = await api<DoServidor>('/social/carousel', { method: 'POST', body: JSON.stringify({ draftsId: geracao.id, idea: geracao.idea, caption: legenda, hint: pista.trim(), slides: quantas, language: geracao.language }) });
      onGastou(); onCriado(c.id);
      if (!aberto.current) return;
      setId(c.id);
      setImagens(c.slides.map((s) => ({ descricao: s.description, imagem: null, estado: 'a-fazer', restam: c.attemptsPerSlide ?? 3 })));
      setOrdem(c.slides.map((_, i) => i)); setAtual(0); setTeto(c.callsLeft ?? null);
      // Uma de cada vez: cada pedido cabe no tempo do servidor e as imagens aparecem à medida que ficam prontas.
      for (let i = 0; i < c.slides.length; i++) if (!(await fazer(c.id, i))) return;
      AccessibilityInfo.announceForAccessibility(t('Carrossel pronto.', 'Carousel ready.', 'Carrusel listo.'));
    } catch (e) { if (aberto.current) setErro(textoDoErro(e, t('Não foi possível criar o carrossel.', 'Could not create the carousel.', 'No se pudo crear el carrusel.'))); }
    finally { if (aberto.current) setACriar(false); }
  };

  const vista = ordem.map((i) => imagens![i]);
  const prontas = vista.filter((x) => x.imagem);
  const aVista = vista[atual];
  const chaves = prontas.map((x) => x.imagem!.id).join();
  const indice = aVista?.imagem ? prontas.indexOf(aVista) : -1;
  useEffect(() => {
    if (!visivel) return;
    onPecas(prontas.length ? { lista: prontas.map((x) => ({ chave: `imagem-${x.imagem!.id}`, url: urlAbsoluta(x.imagem!.imageUrl, API_URL) })), atual: indice } : SEM_PECAS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visivel, chaves, indice, onPecas]);

  if (!uso.carousel) return <Text style={{ color: colors.textoSecundario }}>{t('O carrossel está nos planos Profissional e Agência.', 'The carousel is in the Profissional and Agência plans.', 'El carrusel está en los planes Profissional y Agência.')}</Text>;

  if (!imagens) {
    if (id) return (<>
      {erro ? <><TextoErro vez={vez}>{erro}</TextoErro><Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={() => ler(id)} /></> : <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar', 'Loading', 'Cargando')} />}
    </>);
    const esgotado = uso.remaining === 0;
    return (
      <View style={{ gap: espaco.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm }}>
          <Text style={{ flex: 1 }}>{t('Quantas imagens?', 'How many images?', '¿Cuántas imágenes?')}</Text>
          <Passo sinal="−" rotulo={t('Menos uma imagem', 'One image fewer', 'Una imagen menos')} onPress={() => setQuantas((n) => Math.max(MIN, n - 1))} desativado={quantas <= MIN} />
          <Text accessibilityLiveRegion="polite" style={{ width: 32, textAlign: 'center', fontSize: 19 }}>{quantas}</Text>
          <Passo sinal="+" rotulo={t('Mais uma imagem', 'One more image', 'Una imagen más')} onPress={() => setQuantas((n) => Math.min(MAX, n + 1))} desativado={quantas >= MAX} />
        </View>
        <Campo rotulo={t('O que deve mostrar? (opcional)', 'What should it show? (optional)', '¿Qué debe mostrar? (opcional)')} value={pista} onChangeText={setPista} maxLength={300} />
        <Botao titulo={t('Criar carrossel · 1 geração', 'Create carousel · 1 generation', 'Crear carrusel · 1 generación')} onPress={criar} aCarregar={aCriar} desativado={esgotado} />
        {esgotado ? <Text style={{ color: colors.aviso }}>{t('Já usou todas as gerações deste mês.', 'You have used all of this month\'s generations.', 'Ya ha usado todas las generaciones de este mes.')}</Text> : null}
        <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{t('O carrossel inteiro gasta 1 geração. As imagens aparecem uma a uma: deixe este ecrã aberto até ao fim.', 'The whole carousel uses 1 generation. Images appear one by one: keep this screen open until the end.', 'El carrusel entero gasta 1 generación. Las imágenes aparecen una a una: deje esta pantalla abierta hasta el final.')}</Text>
        {erro ? <TextoErro vez={vez}>{erro}</TextoErro> : null}
      </View>
    );
  }

  const restam = aVista ? Math.min(aVista.restam, tetoRestante ?? aVista.restam) : 0;
  const ocupada = imagens.some((x) => x.estado === 'a-fazer');
  const retirar = () => { setOrdem((o) => o.filter((_, k) => k !== atual)); setAtual((a) => Math.max(0, Math.min(a, ordem.length - 2))); };
  return (
    <View style={{ gap: espaco.md }}>
      <Folhas proporcao={4 / 5} atual={atual} onMudar={setAtual} folhas={vista.map((x) => ({ url: x.imagem ? urlAbsoluta(x.imagem.imageUrl, API_URL) : null, alt: x.imagem?.altText || x.descricao, estado: x.estado }))} />
      <View style={{ flexDirection: 'row', gap: espaco.sm }}>
        <Botao titulo={`${aVista?.imagem ? t('Refazer', 'Redo', 'Rehacer') : t('Tentar outra vez', 'Try again', 'Intentar de nuevo')} (${restam})`} variante="contorno" style={{ flex: 1 }} onPress={() => { setErro(null); fazer(id!, ordem[atual]); }} aCarregar={aVista?.estado === 'a-fazer'} desativado={!restam || (ocupada && aVista?.estado !== 'a-fazer')} />
        <Botao titulo={t('Retirar', 'Remove', 'Quitar')} variante="contorno" style={{ flex: 1 }} onPress={retirar} desativado={ordem.length < 2 || ocupada} />
      </View>
      {erro ? <TextoErro vez={vez}>{erro}</TextoErro> : null}
      <Nota>{t('A IA pode errar letras nas imagens. Confira cada uma antes de publicar.', 'AI can get letters wrong in images. Check each one before posting.', 'La IA puede equivocar letras en las imágenes. Revise cada una antes de publicar.')}</Nota>
    </View>
  );
}

function Passo({ sinal, rotulo, onPress, desativado }: { sinal: string; rotulo: string; onPress: () => void; desativado: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ disabled: desativado }} onPress={desativado ? undefined : onPress}
      style={{ minHeight: 44, width: 44, borderRadius: raio.controlo, borderWidth: 1, borderColor: desativado ? colors.linha : colors.bordaMarca, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 22, color: desativado ? colors.textoSecundario : colors.marca }}>{sinal}</Text>
    </Pressable>
  );
}
