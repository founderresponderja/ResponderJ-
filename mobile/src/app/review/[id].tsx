import { useAuth } from '@clerk/expo';
import * as Clipboard from 'expo-clipboard';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Botao, Cartao, CartaoAvaliacao, FaixaSemRede, Pilula, Text, useTopo } from '@/components/ui';
import { PARAM_SEM_REDE, eSemRede } from '@/lib/sem-rede';
import { useApi } from '@/lib/api';
import { ApiError, textoDoErro } from '@/lib/errors';
import {
  atualizarItem, dataCurta, estadoDe, estrelas, guardarItens, plataformaParaRetirar, itemEmCache, modoPublicacao, nomePlataforma, rotuloEstado, urlAssistido,
  type InboxItem,
} from '@/lib/inbox';
import { colors, espaco, fonte, raio } from '@/theme';
import { useAparencia } from '@/lib/preferencias';
import { linguaAtual, t } from '@/lib/i18n';
import { canTurnIntoPost, cardLogo, cardSignature, customerDisplayName, REVIEW_POST_DEFAULT_NETWORKS, reviewQuote, type NameMode } from '@/lib/review-post';
import { epocaAtual } from '@/lib/epoca-conta';
import { guardarGeracao, linguaPorOmissao, ordenar, type Geracao } from '@/lib/social';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('review');

type Resposta = { id: number; responseText?: string; generatedResponse?: string; approvalStatus?: string; attemptsCount?: number };

/** Sem nada por baixo (ecrã aberto no lugar dos separadores), volta à Caixa de entrada. */
const voltar = () => (router.canGoBack() ? router.back() : router.replace('/'));

// Maqueta 3 (aprovada a 25/11/2026): gerar a resposta com IA, editar, aprovar e publicar;
// TripAdvisor, Booking e avaliações manuais em modo assistido (copiar, abrir a plataforma, «Já publiquei»).
export default function Avaliacao() {
  useAparencia();
  const { isLoaded, isSignedIn } = useAuth();
  const { id, [PARAM_SEM_REDE]: abertaSemRede } = useLocalSearchParams<{ id: string; semRede?: string }>();
  const api = useApi();
  const topo = useTopo();
  const [item, setItem] = useState<InboxItem | undefined>(() => itemEmCache(Number(id)));
  const [texto, setTexto] = useState(item?.response_text || '');
  // Aberta por uma notificação com a app fechada: a avaliação ainda não está na memória e vem do
  // servidor (GET /api/inbox?reviewId=, que só devolve avaliações da própria conta).
  const [aProcurar, setAProcurar] = useState(() => !itemEmCache(Number(id)));
  const [ocupado, setOcupado] = useState<null | 'gerar' | 'refazer' | 'aprovar' | 'publicar' | 'retirar'>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Aberta a partir da lista guardada sem rede (ou um pedido falhou por falta de rede): faixa e
  // botões que precisam do servidor indisponíveis (maqueta aprovada a 21/12/2026).
  const [semRede, setSemRede] = useState(abertaSemRede === '1');
  const [aTentar, setATentar] = useState(false);
  const textoRef = useRef('');
  // Texto atual, mesmo se mudar enquanto «Tentar de novo» espera.
  textoRef.current = texto;
  const [post, setPost] = useState(false);
  const [modoNome, setModoNome] = useState<NameMode>('initial');
  const [aCriarPost, setACriarPost] = useState(false);
  const [logo, setLogo] = useState<string | null>(null);
  // Pedido do logótipo em curso: «Criar o post» espera por ele, para o cartão não sair sem logótipo
  // quando a pessoa carrega no botão antes de o perfil chegar.
  const pedidoLogo = useRef<Promise<string | null> | null>(null);
  const carregarLogo = () => {
    if (!item) return Promise.resolve(null);
    if (!pedidoLogo.current) {
      const q = item.establishment_id ? `?establishmentId=${item.establishment_id}` : '';
      pedidoLogo.current = api<{ effective?: { avatar?: unknown } }>(`/social/profile${q}`)
        .then((p) => { const l = cardLogo(p?.effective?.avatar); setLogo(l); return l; })
        .catch(() => null);
    }
    return pedidoLogo.current;
  };

  // Logótipo do cartão: imagem de perfil do módulo Social deste negócio (carregada ao abrir «Transformar em post»).
  useEffect(() => {
    pedidoLogo.current = null;
    if (post && item) void carregarLogo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post, item?.establishment_id]);

  useEffect(() => {
    if (item || !isSignedIn) return;
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) { setAProcurar(false); return; }
    let ativo = true;
    const desde = epocaAtual();
    setAProcurar(true);
    api<{ items: InboxItem[] }>(`/inbox?reviewId=${n}`)
      .then((d) => {
        if (!ativo) return;
        if (!guardarItens(d.items || [], desde)) return;
        const achado = (d.items || []).find((i) => i.id === n);
        if (achado) { setItem(achado); setTexto(achado.response_text || ''); }
      })
      .catch(() => undefined)
      .finally(() => { if (ativo) setAProcurar(false); });
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isSignedIn]);

  if (isLoaded && !isSignedIn) return <Redirect href="/sign-in" />;

  const mudar = (patch: Partial<InboxItem>) => {
    if (!item) return;
    atualizarItem(item.id, patch);
    setItem({ ...item, ...patch });
  };
  const anunciar = (msg: string) => { setAviso(msg); AccessibilityInfo.announceForAccessibility(msg); };
  const falhou = (e: unknown, msg: string) => {
    if (eSemRede(e)) { setSemRede(true); return; }
    anunciar(textoDoErro(e, msg));
    if (e instanceof ApiError && e.status === 409) void tentarDeNovo(); // mudou na plataforma: mostra o que lá está
  };
  const tentarDeNovo = async () => {
    if (!item) return;
    setATentar(true);
    const desde = epocaAtual();
    try {
      const d = await api<{ items: InboxItem[] }>(`/inbox?reviewId=${item.id}`);
      if (!guardarItens(d.items || [], desde)) return;
      const achado = (d.items || []).find((i) => i.id === item.id);
      // Mantém o texto que a pessoa editou sem rede; só o troca se não foi mexido (revisão do #190).
      if (achado) { setItem(achado); if (textoRef.current === (item.response_text || '')) setTexto(achado.response_text || ''); }
      setSemRede(false);
    } catch (e) {
      if (!eSemRede(e)) setSemRede(false);
    } finally { setATentar(false); }
  };

  if (!item) {
    return (
      <Ecra topo={topo} titulo={t('Avaliação', 'Review', 'Reseña')}>
        <Text accessibilityLiveRegion="polite">
          {aProcurar
            ? t('A abrir a avaliação…', 'Opening the review…', 'Abriendo la reseña…')
            : t('Não foi possível abrir esta avaliação. Abra-a a partir da Caixa de entrada.', "This review couldn't be opened. Open it from the Inbox.", 'No se pudo abrir esta reseña. Ábrala desde la Bandeja de entrada.')}
        </Text>
        <Botao titulo={t('Voltar', 'Back', 'Volver')} variante="contorno" onPress={voltar} />
      </Ecra>
    );
  }

  const estado = estadoDe(item);
  const modo = modoPublicacao(item.platform, item.external_id);
  const e = estrelas(item.rating);
  const editavel = estado === 'rascunho';

  const gerar = async () => {
    setOcupado('gerar'); setAviso(null);
    try {
      const r = await api<Resposta>('/generate-response', {
        method: 'POST',
        body: JSON.stringify({
          platform: item.platform, originalMessage: item.review_text || '', tone: 'Profissional', language: null,
          customerName: item.author_name || 'Cliente', reviewId: item.id,
        }),
      });
      const gerado = r.responseText || r.generatedResponse || '';
      setTexto(gerado);
      mudar({ response_id: r.id, response_text: gerado, approval_status: r.approvalStatus || 'pending', attempts_count: r.attemptsCount ?? 1 });
      anunciar(t('Resposta gerada. Reveja o texto antes de aprovar.', 'Reply generated. Review the text before approving.', 'Respuesta generada. Revise el texto antes de aprobar.'));
    } catch (err) { falhou(err, t('Não foi possível gerar a resposta.', 'Could not generate the reply.', 'No se pudo generar la respuesta.')); } finally { setOcupado(null); }
  };

  const refazer = async () => {
    if (!item.response_id) return;
    setOcupado('refazer'); setAviso(null);
    try {
      const r = await api<Resposta>(`/responses/${item.response_id}/regenerate`, { method: 'POST' });
      const novo = r.responseText || '';
      setTexto(novo);
      mudar({ response_text: novo, attempts_count: r.attemptsCount ?? item.attempts_count });
      anunciar(t('Nova versão da resposta.', 'New version of the reply.', 'Nueva versión de la respuesta.'));
    } catch (err) { falhou(err, t('Não foi possível refazer a resposta.', 'Could not redo the reply.', 'No se pudo rehacer la respuesta.')); } finally { setOcupado(null); }
  };

  const aprovar = () => {
    if (!item.response_id || !texto.trim()) return;
    Alert.alert(t('Aprovar a resposta?', 'Approve the reply?', '¿Aprobar la respuesta?'), t('Gasta 1 resposta do seu plano.', 'Uses 1 reply from your plan.', 'Gasta 1 respuesta de su plan.'), [
      { text: t('Cancelar', 'Cancel', 'Cancelar'), style: 'cancel' },
      {
        text: t('Aprovar', 'Approve', 'Aprobar'),
        onPress: async () => {
          setOcupado('aprovar'); setAviso(null);
          try {
            const r = await api<Resposta>(`/responses/${item.response_id}/accept`, { method: 'POST', body: JSON.stringify({ responseText: texto.trim() }) });
            mudar({ approval_status: r.approvalStatus || 'approved', response_text: texto.trim() });
            anunciar(modo === 'assisted' ? t('Aprovada. Copie a resposta e publique-a na plataforma.', 'Approved. Copy the reply and post it on the platform.', 'Aprobada. Copie la respuesta y publíquela en la plataforma.') : t('Aprovada. Pode publicar.', 'Approved. You can post it.', 'Aprobada. Puede publicarla.'));
          } catch (err) { falhou(err, t('Não foi possível aprovar.', 'Could not approve.', 'No se pudo aprobar.')); } finally { setOcupado(null); }
        },
      },
    ]);
  };

  const publicar = async (manual: boolean) => {
    if (!item.response_id) return;
    setOcupado('publicar'); setAviso(null);
    try {
      await api(`/inbox/${item.id}/publish`, { method: 'POST', body: JSON.stringify({ responseId: item.response_id, ...(manual ? { manual: true } : {}) }) });
      mudar({ is_published: true });
      anunciar(manual ? t('Marcada como publicada.', 'Marked as posted.', 'Marcada como publicada.') : t(`Publicada no ${nomePlataforma(item.platform)}.`, `Posted on ${nomePlataforma(item.platform)}.`, `Publicada en ${nomePlataforma(item.platform)}.`));
    } catch (err) { falhou(err, t('Não foi possível publicar.', 'Could not post.', 'No se pudo publicar.')); } finally { setOcupado(null); }
  };

  // Retirar a resposta do Google/Facebook (maqueta aprovada a 15/12/2026). Volta a «Aprovada».
  const retirar = () => {
    const plat = plataformaParaRetirar(item);
    if (!plat || !item.response_id) return;
    const nome = nomePlataforma(plat);
    Alert.alert(
      t(`Retirar a resposta do ${nome}?`, `Remove the reply from ${nome}?`, `¿Retirar la respuesta de ${nome}?`),
      t(`A resposta deixa de aparecer no ${nome}. Fica aqui como aprovada e pode publicá-la outra vez.`, `The reply will no longer appear on ${nome}. It stays here as approved and you can post it again.`, `La respuesta deja de aparecer en ${nome}. Queda aquí como aprobada y puede publicarla otra vez.`),
      [
        { text: t('Cancelar', 'Cancel', 'Cancelar'), style: 'cancel' },
        {
          text: t('Retirar', 'Remove', 'Retirar'), style: 'destructive',
          onPress: async () => {
            setOcupado('retirar');
            try {
              await api(`/inbox/${item.id}/unpublish`, { method: 'POST', body: JSON.stringify({ responseId: item.response_id }) });
              mudar({ is_published: false });
              anunciar(t(`Resposta retirada do ${nome}.`, `Reply removed from ${nome}.`, `Respuesta retirada de ${nome}.`));
            } catch (err) { falhou(err, t('Não foi possível retirar a resposta.', 'Could not remove the reply.', 'No se pudo retirar la respuesta.')); } finally { setOcupado(null); }
          },
        },
      ],
    );
  };

  const criarPost = async () => {
    setACriarPost(true); setAviso(null);
    const desde = epocaAtual();
    try {
      const r = await api<Geracao>('/social/from-review', {
        method: 'POST',
        body: JSON.stringify({ reviewId: item.id, nameMode: modoNome, networks: REVIEW_POST_DEFAULT_NETWORKS, language: linguaPorOmissao(linguaAtual()) }),
      });
      const nome = customerDisplayName(item.author_name, modoNome);
      const logoDoCartao = await carregarLogo();
      const guardada = guardarGeracao({
        ...r, drafts: ordenar(r.drafts),
        cartao: { rating: Number(item.rating) || 5, quote: reviewQuote(item.review_text), signature: cardSignature({ name: nome, platform: item.platform, business: item.establishment_name, lang: linguaAtual() }), logo: logoDoCartao },
      }, desde);
      if (!guardada) return; // a conta mudou durante o pedido
      setPost(false);
      router.push(`/social/${r.id}`);
    } catch (err) { falhou(err, t('Não foi possível criar o post.', 'Could not create the post.', 'No se pudo crear el post.')); } finally { setACriarPost(false); }
  };

  const copiarEAbrir = async () => {
    await Clipboard.setStringAsync(item.response_text || texto);
    anunciar(t('Resposta copiada. Cole-a na plataforma e volte para marcar como publicada.', 'Reply copied. Paste it on the platform and come back to mark it as posted.', 'Respuesta copiada. Péguela en la plataforma y vuelva para marcarla como publicada.'));
    await WebBrowser.openBrowserAsync(urlAssistido(item.platform));
  };

  return (
    <Ecra topo={topo} titulo={item.author_name || t('Cliente', 'Customer', 'Cliente')} subtitulo={`${nomePlataforma(item.platform)}${item.review_date ? ` · ${dataCurta(item.review_date)}` : ''}`}>
      <Cartao style={{ gap: 6 }}>
        {item.kind === 'comentario' ? (
          <>
            {/* RJ-16.2: comentário numa publicação — sem estrelas, com a publicação. */}
            <Text style={{ fontSize: 12, color: colors.textoSecundario }}>{t(`Comentário · ${nomePlataforma(item.platform)}`, `Comment · ${nomePlataforma(item.platform)}`, `Comentario · ${nomePlataforma(item.platform)}`)}</Text>
            {item.post_context?.text ? <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Na publicação', 'On the post', 'En la publicación')} «{item.post_context.text}»</Text> : null}
            {item.post_context?.permalink ? (
              <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(item.post_context!.permalink!)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: colors.marca, textDecorationLine: 'underline' }}>{t(`Ver no ${nomePlataforma(item.platform)}`, `View on ${nomePlataforma(item.platform)}`, `Ver en ${nomePlataforma(item.platform)}`)}</Text>
              </Pressable>
            ) : null}
          </>
        ) : <Text style={{ color: colors.destaque, fontSize: 18 }} accessibilityLabel={e.falado}>{e.visivel}</Text>}
        <Text>{item.review_text || t('Avaliação sem texto.', 'Review with no text.', 'Reseña sin texto.')}</Text>
        {item.establishment_name ? <Text style={{ fontSize: 12, color: colors.textoSecundario }}>{item.establishment_name}</Text> : null}
      </Cartao>

      {/* RJ-16.1 (maqueta C, aprovada a 30/11/2026): avaliação de 4 ou 5 estrelas -> post. */}
      {canTurnIntoPost(item.rating, item.review_text) ? (
        !post ? (
          <Botao titulo={`✦ ${t('Transformar em post', 'Turn into a post', 'Convertir en post')}`} variante="destaque" onPress={() => setPost(true)} desativado={semRede} />
        ) : (
          <View style={{ gap: espaco.md }}>
            <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Nome do cliente no post', 'Customer name in the post', 'Nombre del cliente en el post')}</Text>
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
              {(['initial', 'none', 'full'] as const).map((m) => (
                <Pilula key={m} ativa={modoNome === m} onPress={() => setModoNome(m)}
                  rotulo={m === 'initial' ? (customerDisplayName(item.author_name, 'initial') || t('Nome e inicial', 'Name and initial', 'Nombre e inicial')) : m === 'none' ? t('Sem nome', 'No name', 'Sin nombre') : t('Nome completo', 'Full name', 'Nombre completo')} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: espaco.md }}>
              <CartaoAvaliacao largura={160} logo={logo} rating={Number(item.rating) || 5} quote={reviewQuote(item.review_text)}
                signature={cardSignature({ name: customerDisplayName(item.author_name, modoNome), platform: item.platform, business: item.establishment_name, lang: linguaAtual() })} />
              <Text style={{ flex: 1, fontSize: 12, color: colors.textoSecundario }}>
                {t('Imagem com as estrelas e a frase, sem gastar gerações. O texto do post é escrito no tom do perfil (1 geração).', 'Image with the stars and the quote, at no generation cost. The post text uses the profile tone (1 generation).', 'Imagen con las estrellas y la frase, sin gastar generaciones. El texto del post usa el tono del perfil (1 generación).')}
              </Text>
            </View>
            <Text style={{ fontSize: 12, color: colors.perigo }}>
              {t('Use só o primeiro nome e a inicial, a não ser que o cliente concorde. Confirme que a avaliação é pública.', 'Use only the first name and initial unless the customer agrees. Make sure the review is public.', 'Use solo el nombre y la inicial salvo que el cliente esté de acuerdo. Confirme que la reseña es pública.')}
            </Text>
            <Botao titulo={t('Criar o post · 1 geração', 'Create the post · 1 generation', 'Crear el post · 1 generación')} onPress={criarPost} aCarregar={aCriarPost} desativado={semRede} />
          </View>
        )
      ) : null}

      {semRede ? (
        <View style={{ gap: espaco.sm }}>
          <FaixaSemRede>{t('Sem rede. Pode ler a avaliação; para gerar ou publicar a resposta precisa de rede.', 'No connection. You can read the review; to generate or post the reply you need a connection.', 'Sin conexión. Puede leer la reseña; para generar o publicar la respuesta necesita conexión.')}</FaixaSemRede>
          <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={tentarDeNovo} aCarregar={aTentar} />
        </View>
      ) : null}

      <Text style={{ fontSize: 13, color: colors.textoSecundario }} accessibilityRole="header">{t('Resposta', 'Reply', 'Respuesta')} · {rotuloEstado(estado)}</Text>

      {item.external_response_text && !item.is_published ? (
        <Cartao><Text>{item.external_response_text}</Text></Cartao>
      ) : estado === 'por-responder' ? (
        <Botao titulo={t('Gerar resposta com IA', 'Generate AI reply', 'Generar respuesta con IA')} onPress={gerar} aCarregar={ocupado === 'gerar'} desativado={semRede} />
      ) : (
        <>
          <TextInput
            accessibilityLabel={t('Texto da resposta', 'Reply text', 'Texto de la respuesta')}
            editable={editavel && !ocupado && !aTentar}
            multiline
            value={texto}
            onChangeText={setTexto}
            style={{ minHeight: 160, textAlignVertical: 'top', backgroundColor: colors.cartao, borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }}
          />
          {estado === 'rascunho' ? (
            <View style={{ gap: espaco.sm }}>
              <Botao titulo={t('Aprovar resposta', 'Approve reply', 'Aprobar respuesta')} onPress={aprovar} aCarregar={ocupado === 'aprovar'} desativado={semRede} />
              <Botao titulo={t('Refazer', 'Redo', 'Rehacer')} variante="contorno" onPress={refazer} aCarregar={ocupado === 'refazer'} desativado={semRede} />
            </View>
          ) : null}
          {plataformaParaRetirar(item) ? (
            <Botao
              titulo={t(`Retirar do ${nomePlataforma(item.platform)}`, `Remove from ${nomePlataforma(item.platform)}`, `Retirar de ${nomePlataforma(item.platform)}`)}
              variante="contorno" perigo onPress={retirar} aCarregar={ocupado === 'retirar'} desativado={semRede} />
          ) : null}
          {estado === 'aprovada' && modo !== 'assisted' ? (
            <Botao titulo={t(`Publicar no ${nomePlataforma(item.platform)}`, `Post on ${nomePlataforma(item.platform)}`, `Publicar en ${nomePlataforma(item.platform)}`)} onPress={() => publicar(false)} aCarregar={ocupado === 'publicar'} desativado={semRede} />
          ) : null}
          {estado === 'aprovada' && modo === 'assisted' ? (
            <View style={{ gap: espaco.sm }}>
              <Text style={{ fontSize: 13, color: colors.textoSecundario }}>
                {t(`${nomePlataforma(item.platform)} não deixa publicar pela app: copie a resposta, cole-a na plataforma e depois marque como publicada.`, `${nomePlataforma(item.platform)} does not allow posting from the app: copy the reply, paste it on the platform, then mark it as posted.`, `${nomePlataforma(item.platform)} no permite publicar desde la app: copie la respuesta, péguela en la plataforma y luego márquela como publicada.`)}
              </Text>
              <Botao titulo={t(`Copiar resposta e abrir ${nomePlataforma(item.platform)}`, `Copy reply and open ${nomePlataforma(item.platform)}`, `Copiar respuesta y abrir ${nomePlataforma(item.platform)}`)} onPress={copiarEAbrir} />
              <Botao titulo={t('Já publiquei', 'I have posted it', 'Ya la publiqué')} variante="contorno" onPress={() => publicar(true)} aCarregar={ocupado === 'publicar'} desativado={semRede} />
            </View>
          ) : null}
        </>
      )}

      {aviso ? <Text accessibilityLiveRegion="polite" style={{ color: colors.marca }}>{aviso}</Text> : null}
    </Ecra>
  );
}

function Ecra({ topo, titulo, subtitulo, children }: { topo: number; titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ backgroundColor: colors.cabecalho, paddingTop: topo + espaco.sm, paddingBottom: 14, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Voltar', 'Back', 'Volver')} onPress={voltar} hitSlop={12} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 24 }}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 20 }} accessibilityRole="header" numberOfLines={1}>{titulo}</Text>
          {subtitulo ? <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginTop: 2 }}>{subtitulo}</Text> : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: espaco.lg, gap: espaco.md }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
