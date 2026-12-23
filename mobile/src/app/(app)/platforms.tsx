import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, AppState, Platform, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { Linha, Seccao } from '@/components/lista';
import { EscolherNegocio, NegociosFalharam, useNegocios } from '@/components/negocios';
import { BotaoSofia } from '@/components/sofia';
import { Botao, Cabecalho, Cartao, Icone, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { epocaAtual } from '@/lib/epoca-conta';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { nomePlataforma } from '@/lib/inbox';
import { SEM_LIGACAO } from '@/lib/passos';
import { avaliacoesNovas, diaEHora, doNegocio, erroAoLigar, estadoDaLigacao, porEscolher, pedir, redes, tirarPedido, type ComLigacao, type Estado, type Ligacao } from '@/lib/plataformas';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, raio } from '@/theme';

type Vista = 'avaliacoes' | 'redes';

// Maqueta 4 (aprovada a 23/12/2026): ligar, sincronizar e desligar na app. A autorização abre numa janela do navegador
// do sistema (regra do Google e da Meta).
export default function Plataformas() {
  useAparencia();
  const api = useApi();
  const { negocios, pronto, falhou, vez: vezNegocios, tentar } = useNegocios();
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const agencia = negocios.length > 0;
  const negocio = escolhido ?? negocios[0]?.id ?? null;
  const [vista, setVista] = useState<Vista>('avaliacoes');

  const abrirEscolha = useCallback((plataforma: ComLigacao, qual: number | null) => {
    router.push(`/escolher-local?plataforma=${plataforma}${qual ? `&negocio=${qual}` : ''}`);
  }, []);

  // A autorização volta à app com um bilhete; a ligação só fica feita com a sessão da conta que a começou.
  // No Android o endereço chega de duas maneiras (pela janela e pela navegação): cada bilhete usa-se uma vez.
  const usados = useRef(new Set<string>());
  const concluir = useCallback(async (bilhete: string, qual: number | null) => {
    if (usados.current.has(bilhete)) return;
    usados.current.add(bilhete);
    const desde = epocaAtual();
    try {
      const { platform, status, establishmentId } = await api<{ platform: string; status: string; establishmentId: number }>('/platforms/finish', { method: 'POST', body: JSON.stringify({ ticket: bilhete }) });
      if (desde !== epocaAtual()) return;
      const dono = agencia ? establishmentId : null; // o negócio que a começou, que pode não ser o que está à vista
      if (dono) setEscolhido(dono);
      const erro = erroAoLigar(status);
      if (erro) pedir({ acao: 'erro', negocio: dono, texto: erro });
      else pedir({ acao: platform === 'google' && status === 'connected' ? 'importar' : 'atualizar', negocio: dono });
      if (status === 'choose_location' || status === 'choose_page') abrirEscolha(platform === 'facebook' ? 'facebook' : 'google', dono);
    } catch (e) {
      if (desde === epocaAtual()) pedir({ acao: 'erro', negocio: qual, texto: textoDoErro(e, erroAoLigar('erro')!) });
    }
  }, [api, abrirEscolha, agencia]);
  const { ticket, status } = useLocalSearchParams<{ ticket?: string; status?: string }>();
  const tratado = useRef<string | null>(null);
  useEffect(() => {
    if (!pronto || (!ticket && !status) || tratado.current === (ticket ?? status)) return;
    tratado.current = (ticket ?? status)!;
    if (ticket) concluir(ticket, negocio);
    else pedir({ acao: 'erro', negocio, texto: erroAoLigar('erro')! }); // recusou a autorização, ou passou o prazo
  }, [ticket, status, concluir, pronto, negocio]);

  const [puxar, setPuxar] = useState<{ aAtualizar: boolean; carregar: () => void }>({ aAtualizar: false, carregar: () => {} });

  return (
    <>
      <Cabecalho titulo={t('Plataformas', 'Platforms', 'Plataformas')} acao={<BotaoSofia />} />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.fundo }}
        contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }}
        refreshControl={<RefreshControl refreshing={puxar.aAtualizar} onRefresh={puxar.carregar} tintColor={colors.marca} />}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.linha, borderRadius: raio.controlo, padding: 3 }}>
          {([['avaliacoes', t('Avaliações', 'Reviews', 'Reseñas')], ['redes', t('Redes sociais', 'Social media', 'Redes sociales')]] as const).map(([v, nome]) => (
            <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: vista === v }} onPress={() => setVista(v)}
              style={{ minHeight: 44, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: vista === v ? colors.cartao : 'transparent' }}>
              <Text style={{ fontSize: 15, color: vista === v ? colors.marca : colors.texto }}>{nome}</Text>
            </Pressable>
          ))}
        </View>

        {vista === 'redes' ? (<>
          <View style={{ flexDirection: 'row', gap: espaco.md, backgroundColor: colors.cartao, borderWidth: 1, borderColor: colors.bordaMarca, borderRadius: raio.cartao, padding: 14 }}>
            <Icone nome={{ ios: 'square.and.arrow.up', android: 'share' }} cor={colors.marca} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: colors.marca }}>{t('Como se publica hoje', 'How to post today', 'Cómo se publica hoy')}</Text>
              <Text style={{ fontSize: 14, lineHeight: 20 }}>{t('Em «Partilhar…» a app entrega a imagem à rede e deixa o texto copiado para colar. Não precisa de ligar nenhuma conta.', 'With «Share…» the app hands the image to the network and leaves the text copied, ready to paste. You do not need to connect any account.', 'En «Compartir…» la app entrega la imagen a la red y deja el texto copiado para pegar. No necesita conectar ninguna cuenta.')}</Text>
            </View>
          </View>
          <Seccao titulo={t('Publicar direto, sem sair da app', 'Post directly, without leaving the app', 'Publicar directo, sin salir de la app')} />
          {redes().map((r) => <Plataforma key={r.nome} nome={r.nome} estado={aindaNao()} detalhe={r.detalhe} />)}
          <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{t('Cada rede tem de aprovar o Responder Já antes de deixar publicar em nome dos clientes. Avisamos aqui quando abrir.', 'Each network has to approve Responder Já before it allows posting on behalf of customers. We will let you know here when it opens.', 'Cada red tiene que aprobar Responder Já antes de dejar publicar en nombre de los clientes. Avisaremos aquí cuando se abra.')}</Text>
        </>) : null}
        {/* Escondido, e não desmontado: uma sincronização a meio continua e mostra o resultado ao voltar. */}
        <View style={{ gap: espaco.md, display: vista === 'redes' ? 'none' : 'flex' }}>
        {falhou ? <NegociosFalharam tentar={tentar} vez={vezNegocios} /> : !pronto ? <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar', 'Loading', 'Cargando')} /> : (<>
          <EscolherNegocio negocios={negocios} escolhido={negocio} onEscolher={setEscolhido} />
          {/* Um bloco por negócio: mensagens, botões ocupados e respostas atrasadas de um nunca aparecem noutro. */}
          <Ligacoes key={`${epocaAtual()}:${negocio}`} negocio={negocio} onBilhete={concluir} onEscolher={abrirEscolha} onPuxar={setPuxar} />
          <Seccao titulo={t('Sem ligação direta: escreve-se a avaliação, a app copia a resposta e abre a plataforma', 'No direct connection: you type in the review, the app copies the reply and opens the platform', 'Sin conexión directa: se escribe la reseña, la app copia la respuesta y abre la plataforma')} />
          <Cartao style={{ paddingVertical: 2 }}>
            {SEM_LIGACAO.map((p, i) => (
              <Linha key={p} titulo={nomePlataforma(p)} valor={t('Escrever', 'Add', 'Escribir')} ultima={i === SEM_LIGACAO.length - 1}
                onPress={() => router.push(`/escrever?plataforma=${p}${negocios.length > 1 && negocio ? `&negocio=${negocio}` : ''}`)} />
            ))}
          </Cartao>
        </>)}
        </View>
      </ScrollView>
    </>
  );
}

const aindaNao = () => t('Ainda não', 'Not yet', 'Aún no');

/** As plataformas com ligação direta, de um negócio. */
function Ligacoes({ negocio, onBilhete, onEscolher, onPuxar }: {
  negocio: number | null; onBilhete: (bilhete: string, negocio: number | null) => Promise<void>; onEscolher: (p: ComLigacao, negocio: number | null) => void;
  onPuxar: (p: { aAtualizar: boolean; carregar: () => void }) => void;
}) {
  const api = useApi();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro, vezErro] = useErro();
  // À parte do erro de carregar: ao voltar à app o ecrã recarrega, e apagava esta mensagem antes de se ler.
  const [erroLigar, setErroLigar, vezErroLigar] = useErro();
  const [aviso, setAviso] = useState<string | null>(null);
  // No iPhone, a liveRegion do texto não é lida (components/ui.tsx).
  useEffect(() => { if (aviso && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(aviso); }, [aviso]);
  const ultimo = useRef(0);

  const carregar = useCallback(async () => {
    const meu = ++ultimo.current;
    setAAtualizar(true); setErro(null);
    try {
      const novo = await api<Estado>(`/platforms/status${doNegocio(negocio)}`);
      if (meu === ultimo.current) setEstado(novo);
    } catch (e) { if (meu === ultimo.current) setErro(textoDoErro(e, t('Sem ligação ao servidor.', 'No connection to the server.', 'Sin conexión con el servidor.'))); }
    finally { if (meu === ultimo.current) setAAtualizar(false); }
  }, [api, negocio, setErro]);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));
  // Ao voltar da janela de autorização (o Android não avisa quando fecha), atualiza o estado.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') carregar(); });
    return () => sub.remove();
  }, [carregar]);
  useEffect(() => { onPuxar({ aAtualizar, carregar }); }, [aAtualizar, carregar, onPuxar]);
  useEffect(() => () => onPuxar({ aAtualizar: false, carregar: () => {} }), [onPuxar]); // mudou de negócio ou de vista a meio

  /** Lê as avaliações do Google. Logo a seguir a ligar, sem isto, a Caixa de entrada ficava vazia até à passagem seguinte. */
  const importar = async (acabouDeLigar: boolean) => {
    setOcupado('sincronizar'); setErroLigar(null);
    setAviso(acabouDeLigar ? t('Google ligado. A importar as avaliações…', 'Google connected. Importing the reviews…', 'Google conectado. Importando las reseñas…') : t('A procurar avaliações novas…', 'Looking for new reviews…', 'Buscando reseñas nuevas…'));
    if (acabouDeLigar) carregar(); // o cartão passa já a «Ligada»
    try {
      const { imported } = await api<{ imported: number }>(`/platforms/sync/google${doNegocio(negocio)}`);
      setAviso(avaliacoesNovas(imported));
    } catch (e) {
      setAviso(null);
      setErroLigar(textoDoErro(e, acabouDeLigar
        ? t('O Google ficou ligado, mas as avaliações ainda não chegaram. Chegam sozinhas, de hora a hora, das 8h às 22h.', 'Google is connected, but the reviews have not arrived yet. They arrive on their own, every hour, from 8 am to 10 pm.', 'Google quedó conectado, pero las reseñas aún no han llegado. Llegan solas, cada hora, de 8 a 22 h.')
        : t('Não foi possível sincronizar. Tente outra vez.', 'Could not sync. Try again.', 'No se pudo sincronizar. Inténtelo de nuevo.')));
    } finally { setOcupado(null); }
    await carregar();
  };

  const ligar = async (plataforma: ComLigacao) => {
    setOcupado(`ligar-${plataforma}`); setErroLigar(null); setAviso(null);
    let bilhete: string | undefined;
    try {
      const { oauthUrl } = await api<{ oauthUrl: string }>(`/platforms/connect/${plataforma}`, { method: 'POST', body: JSON.stringify({ client: 'app', establishmentId: negocio ?? undefined }) });
      const volta = await WebBrowser.openAuthSessionAsync(oauthUrl, 'responderja://platforms');
      bilhete = volta.type === 'success' ? /[?&]ticket=([0-9a-f]+)/.exec(volta.url)?.[1] : undefined;
      if (volta.type === 'success' && !bilhete) setErroLigar(erroAoLigar('erro'));
      if (bilhete) await onBilhete(bilhete, negocio);
    } catch (e) {
      setErroLigar(textoDoErro(e, t('Não foi possível abrir a ligação.', 'Could not open the connection.', 'No se pudo abrir la conexión.')));
    } finally { setOcupado(null); }
    if (!bilhete) await carregar();
  };

  const desligar = async (plataforma: ComLigacao) => {
    const nome = nomePlataforma(plataforma);
    setOcupado(`desligar-${plataforma}`); setErroLigar(null); setAviso(null);
    try {
      await api(`/platforms/disconnect/${plataforma}`, { method: 'POST', body: JSON.stringify({ establishmentId: negocio ?? undefined }) });
      setAviso(t(`${nome} desligado.`, `${nome} disconnected.`, `${nome} desconectado.`));
    } catch (e) { setErroLigar(textoDoErro(e, t('Não foi possível desligar. Tente outra vez.', 'Could not disconnect. Try again.', 'No se pudo desconectar. Inténtelo de nuevo.'))); }
    finally { setOcupado(null); }
    await carregar();
  };
  const confirmarDesligar = (plataforma: ComLigacao) => {
    const nome = nomePlataforma(plataforma);
    Alert.alert(
      t(`Desligar o ${nome}?`, `Disconnect ${nome}?`, `¿Desconectar ${nome}?`),
      t('Deixam de chegar avaliações novas e de se publicar respostas pela app. As que já tem ficam na Caixa de entrada.', 'New reviews stop arriving and replies can no longer be posted from the app. The ones you have stay in the Inbox.', 'Dejan de llegar reseñas nuevas y de publicarse respuestas desde la app. Las que ya tiene quedan en la Bandeja de entrada.'),
      [
        { text: t('Cancelar', 'Cancel', 'Cancelar'), style: 'cancel' },
        { text: t('Desligar', 'Disconnect', 'Desconectar'), style: 'destructive', onPress: () => desligar(plataforma) },
      ],
    );
  };

  // Sem lista de dependências: um recado novo redesenha o ecrã (lib/plataformas.ts).
  useEffect(() => {
    if (ocupado) return; // fica para quando a ação em curso acabar
    const p = tirarPedido(negocio);
    if (p?.acao === 'importar') importar(true);
    else if (p?.acao === 'ligar') ligar('google');
    else if (p?.acao === 'atualizar') carregar();
    else if (p?.acao === 'erro') { setAviso(null); setErroLigar(p.texto); carregar(); }
  });

  const botoes = (p: ComLigacao, l?: Ligacao) => {
    if (!l) return null;
    const outro = !!ocupado;
    const botaoDesligar = <Botao titulo={t('Desligar', 'Disconnect', 'Desconectar')} variante="contorno" perigo style={{ flex: 1 }} onPress={() => confirmarDesligar(p)} aCarregar={ocupado === `desligar-${p}`} desativado={outro && ocupado !== `desligar-${p}`} />;
    const par = (primeiro: ReactNode) => <View style={{ flexDirection: 'row', gap: espaco.sm }}>{primeiro}{botaoDesligar}</View>;
    const botaoLigar = (titulo: string) => <Botao titulo={titulo} style={{ flex: 1 }} onPress={() => ligar(p)} aCarregar={ocupado === `ligar-${p}`} desativado={outro && ocupado !== `ligar-${p}`} />;
    if (l.connected) return par(p === 'google' ? <Botao titulo={t('Sincronizar', 'Sync', 'Sincronizar')} variante="contorno" style={{ flex: 1 }} onPress={() => importar(false)} aCarregar={ocupado === 'sincronizar'} desativado={outro && ocupado !== 'sincronizar'} /> : null);
    if (porEscolher(l)) return par(<Botao titulo={t('Escolher', 'Choose', 'Elegir')} style={{ flex: 1 }} onPress={() => onEscolher(p, negocio)} desativado={outro} />);
    if (l.status === 'expired') return par(botaoLigar(t('Voltar a ligar', 'Reconnect', 'Reconectar')));
    return <View style={{ flexDirection: 'row' }}>{botaoLigar(t(`Ligar o ${nomePlataforma(p)}`, `Connect ${nomePlataforma(p)}`, `Conectar ${nomePlataforma(p)}`))}</View>;
  };
  const google = estado?.google, facebook = estado?.facebook;

  return (
    <>
          {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
          {erroLigar ? <TextoErro vez={vezErroLigar}>{erroLigar}</TextoErro> : null}
          {aviso ? <Text accessibilityLiveRegion="polite" style={{ color: colors.marca }}>{aviso}</Text> : null}
          <Seccao titulo={t('Ligação direta', 'Direct connection', 'Conexión directa')} />
          <Plataforma nome="Google" estado={estadoDaLigacao(google).texto} cor={colors[estadoDaLigacao(google).cor]}
            detalhe={google?.connected && google.pageName ? `${t('Local', 'Location', 'Ubicación')}: ${google.pageName}` : t('As avaliações sincronizam sozinhas e as respostas publicam-se pela app.', 'Reviews sync on their own and replies are posted from the app.', 'Las reseñas se sincronizan solas y las respuestas se publican desde la app.')}
            sincronizada={google?.connected ? google.lastSyncAt : null}>
            {botoes('google', google)}
          </Plataforma>
          {!facebook || facebook.available || facebook.connected ? (
            <Plataforma nome="Facebook" estado={estadoDaLigacao(facebook).texto} cor={colors[estadoDaLigacao(facebook).cor]}
              detalhe={facebook?.pageName ? `${t('Página', 'Page', 'Página')}: ${facebook.pageName}` : t('Recomendações da sua página.', 'Recommendations for your page.', 'Recomendaciones de su página.')}
              sincronizada={facebook?.connected ? facebook.lastSyncAt : null}>
              {botoes('facebook', facebook)}
            </Plataforma>
          ) : (
            <Plataforma nome="Facebook" estado={aindaNao()} detalhe={t('Abre a todos quando a Meta aprovar a app. Até lá, escreva as recomendações à mão.', 'Opens to everyone once Meta approves the app. Until then, type in the recommendations yourself.', 'Se abre a todos cuando Meta apruebe la app. Hasta entonces, escriba las recomendaciones a mano.')} />
          )}
    </>
  );
}

function Plataforma({ nome, estado, cor = colors.textoSecundario, detalhe, sincronizada, children }: { nome: string; estado: string; cor?: string; detalhe?: string; sincronizada?: string | null; children?: ReactNode }) {
  const ultima = sincronizada ? `${t('Última sincronização', 'Last sync', 'Última sincronización')}: ${diaEHora(sincronizada)}` : '';
  return (
    <Cartao style={{ gap: espaco.md }}>
      <View accessible accessibilityLabel={[`${nome}: ${estado}`, detalhe?.replace(/\.$/, ''), ultima].filter(Boolean).join('. ')} style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaco.sm }}>
          <Text style={{ fontSize: 17 }}>{nome}</Text>
          <View style={{ flexShrink: 1, borderWidth: 1, borderColor: cor === colors.textoSecundario ? colors.linha : cor, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 3 }}>
            <Text style={{ fontSize: 13, color: cor }}>{estado}</Text>
          </View>
        </View>
        {detalhe ? <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{detalhe}</Text> : null}
        {ultima ? <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{ultima}</Text> : null}
      </View>
      {children}
    </Cartao>
  );
}
