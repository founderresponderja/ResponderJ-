import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, RefreshControl, ScrollView, View } from 'react-native';

import { BotaoSofia } from '@/components/sofia';
import { Botao, Cabecalho, Cartao, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { dataCurta } from '@/lib/inbox';
import { colors, espaco } from '@/theme';
import { useAparencia } from '@/lib/preferencias';
import { t } from '@/lib/i18n';
import { useErro } from '@/lib/use-erro';

type Ligacao = { connected: boolean; status: string; lastSyncAt?: string | null; pageName?: string | null; available?: boolean };
type Estado = { google: Ligacao; facebook: Ligacao; tripadvisor: Ligacao; booking: Ligacao };

// Maqueta 4 + decisão de 26/11 (nível 1): ligar o Google e o Facebook dentro da app, numa janela
// do navegador do sistema (regra do Google e da Meta); TripAdvisor e Booking em modo assistido.
export default function Plataformas() {
  useAparencia();
  const api = useApi();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [aLigar, setALigar] = useState<string | null>(null);
  const [erro, setErro, vezErro] = useErro();
  // À parte do erro de carregar: ao voltar à app o ecrã recarrega, e apagava esta mensagem antes de se ler.
  const [erroLigar, setErroLigar, vezErroLigar] = useErro();
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setAAtualizar(true); setErro(null);
    try { setEstado(await api<Estado>('/platforms/status')); }
    catch (e) { setErro(textoDoErro(e, t('Sem ligação ao servidor.', 'No connection to the server.', 'Sin conexión con el servidor.'))); }
    finally { setAAtualizar(false); }
  }, [api]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));
  // Ao voltar da janela de autorização (o Android não avisa quando fecha), atualiza o estado.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') carregar(); });
    return () => sub.remove();
  }, [carregar]);

  // A autorização volta à app com um bilhete; a ligação só fica feita com a sessão da conta que a começou.
  // No Android o endereço chega de duas maneiras (pela janela e pela navegação): cada bilhete usa-se uma vez.
  const usados = useRef(new Set<string>());
  /** Google acabado de ligar: importa logo as avaliações, como no site. Sem isto, a Caixa de entrada ficava vazia até à passagem seguinte. */
  const importar = useCallback(async (negocio: number) => {
    setAviso(t('Google ligado. A importar as avaliações…', 'Google connected. Importing the reviews…', 'Google conectado. Importando las reseñas…'));
    try {
      const { imported } = await api<{ imported: number }>(`/platforms/sync/google?establishmentId=${negocio}`);
      setAviso(imported === 1 ? t('1 avaliação nova na Caixa de entrada.', '1 new review in the Inbox.', '1 reseña nueva en la Bandeja.')
        : t(`${imported} avaliações novas na Caixa de entrada.`, `${imported} new reviews in the Inbox.`, `${imported} reseñas nuevas en la Bandeja.`));
    } catch (e) {
      setAviso(null);
      setErroLigar(textoDoErro(e, t('O Google ficou ligado, mas as avaliações ainda não chegaram. Chegam sozinhas, de hora a hora, das 8h às 22h.', 'Google is connected, but the reviews have not arrived yet. They arrive on their own, every hour, from 8 am to 10 pm.', 'Google quedó conectado, pero las reseñas aún no han llegado. Llegan solas, cada hora, de 8 a 22 h.')));
    }
  }, [api]);
  const naoLigou = () => t('Não foi possível ligar esta plataforma.', 'Could not connect this platform.', 'No se pudo conectar esta plataforma.');
  const concluir = useCallback(async (bilhete: string) => {
    if (usados.current.has(bilhete)) return;
    usados.current.add(bilhete);
    try {
      const { platform, status, establishmentId } = await api<{ platform: string; status: string; establishmentId: number }>('/platforms/finish', { method: 'POST', body: JSON.stringify({ ticket: bilhete }) });
      if (status === 'no_pages') setErroLigar(t('Esta conta do Facebook não gere nenhuma página.', 'This Facebook account does not manage any page.', 'Esta cuenta de Facebook no gestiona ninguna página.'));
      else if (status === 'choose_location') setErroLigar(t('Esta conta do Google tem vários locais. Escolha o deste negócio em responderja.pt, em Plataformas.', 'This Google account has several locations. Choose the one for this business at responderja.pt, in Platforms.', 'Esta cuenta de Google tiene varias ubicaciones. Elija la de este negocio en responderja.pt, en Plataformas.'));
      else if (status === 'no_locations') setErroLigar(t('Esta conta do Google não gere nenhum Perfil da Empresa.', 'This Google account does not manage any Business Profile.', 'Esta cuenta de Google no gestiona ningún Perfil de Empresa.'));
      else if (status === 'location_in_use') setErroLigar(t('Os locais desta conta do Google já estão ligados a outros negócios seus.', 'The locations in this Google account are already connected to other businesses of yours.', 'Las ubicaciones de esta cuenta de Google ya están conectadas a otros negocios suyos.'));
      else setErroLigar(status === 'connected' || status === 'choose_page' ? null : naoLigou());
      if (platform === 'google' && status === 'connected') { await carregar(); await importar(establishmentId); }
    } catch (e) { setErroLigar(textoDoErro(e, naoLigou())); }
    await carregar();
  }, [api, carregar, importar]);
  const { ticket, status } = useLocalSearchParams<{ ticket?: string; status?: string }>();
  useEffect(() => {
    if (ticket) concluir(ticket);
    else if (status) setErroLigar(naoLigou()); // recusou a autorização, ou passou o prazo
  }, [ticket, status, concluir]);

  const ligar = async (plataforma: 'google' | 'facebook') => {
    setALigar(plataforma); setErroLigar(null); setAviso(null);
    try {
      const { oauthUrl } = await api<{ oauthUrl: string }>(`/platforms/connect/${plataforma}`, { method: 'POST', body: JSON.stringify({ client: 'app' }) });
      const volta = await WebBrowser.openAuthSessionAsync(oauthUrl, 'responderja://platforms');
      const bilhete = volta.type === 'success' ? /[?&]ticket=([0-9a-f]+)/.exec(volta.url)?.[1] : undefined;
      if (bilhete) await concluir(bilhete);
      else {
        if (volta.type === 'success') setErroLigar(naoLigou());
        await carregar();
      }
    } catch (e) {
      setErroLigar(textoDoErro(e, t('Não foi possível abrir a ligação.', 'Could not open the connection.', 'No se pudo abrir la conexión.')));
    } finally { setALigar(null); }
  };

  return (
    <>
      <Cabecalho titulo={t('Plataformas', 'Platforms', 'Plataformas')} acao={<BotaoSofia />} />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.fundo }}
        contentContainerStyle={{ padding: espaco.lg, gap: espaco.md }}
        refreshControl={<RefreshControl refreshing={aAtualizar} onRefresh={carregar} tintColor={colors.marca} />}>
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        {erroLigar ? <TextoErro vez={vezErroLigar}>{erroLigar}</TextoErro> : null}
        {aviso ? <Text accessibilityLiveRegion="polite" style={{ color: colors.marca }}>{aviso}</Text> : null}
        <Plataforma
          nome="Google"
          ligacao={estado?.google}
          detalhe={estado?.google.connected && estado.google.pageName ? `${t('Local', 'Location', 'Ubicación')}: ${estado.google.pageName}` : t('As avaliações sincronizam sozinhas e as respostas publicam-se pela app.', 'Reviews sync on their own and replies are posted from the app.', 'Las reseñas se sincronizan solas y las respuestas se publican desde la app.')}
          acao={estado && !estado.google.connected ? <Botao titulo={t('Ligar o Google', 'Connect Google', 'Conectar Google')} onPress={() => ligar('google')} aCarregar={aLigar === 'google'} /> : null}
        />
        {estado?.facebook.available ? (
          <Plataforma
            nome="Facebook"
            ligacao={estado.facebook}
            detalhe={estado.facebook.pageName ? `${t('Página', 'Page', 'Página')}: ${estado.facebook.pageName}` : t('Recomendações da sua página.', 'Recommendations for your page.', 'Recomendaciones de su página.')}
            acao={!estado.facebook.connected ? <Botao titulo={t('Ligar o Facebook', 'Connect Facebook', 'Conectar Facebook')} variante="contorno" onPress={() => ligar('facebook')} aCarregar={aLigar === 'facebook'} /> : null}
          />
        ) : null}
        <Plataforma nome="TripAdvisor" assistido detalhe={assistidoTexto()} />
        <Plataforma nome="Booking" assistido detalhe={assistidoTexto()} />
        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>
          {t('Para desligar uma plataforma, ou escolher o local do Google ou a página do Facebook, use o site responderja.pt no computador.', 'To disconnect a platform, or choose the Google location or the Facebook page, use responderja.pt on a computer.', 'Para desconectar una plataforma, o elegir la ubicación de Google o la página de Facebook, use responderja.pt en el ordenador.')}
        </Text>
      </ScrollView>
    </>
  );
}

const assistidoTexto = () => t('Modo assistido: a app copia a resposta e abre a plataforma para a colar.', 'Assisted mode: the app copies the reply and opens the platform so you can paste it.', 'Modo asistido: la app copia la respuesta y abre la plataforma para pegarla.');

function Plataforma({ nome, ligacao, detalhe, acao, assistido }: { nome: string; ligacao?: Ligacao; detalhe: string; acao?: React.ReactNode; assistido?: boolean }) {
  const ligada = !!ligacao?.connected;
  const estado = assistido ? t('Modo assistido', 'Assisted mode', 'Modo asistido') : ligada ? t('Ligada', 'Connected', 'Conectada') : ligacao?.status === 'expired' ? t('Ligação expirada', 'Connection expired', 'Conexión caducada') : ligacao?.status === 'pending_location' ? t('Falta escolher o local', 'Location not chosen', 'Falta elegir la ubicación') : ligacao ? t('Não ligada', 'Not connected', 'No conectada') : t('A verificar…', 'Checking…', 'Comprobando…');
  const cor = assistido ? colors.marca : ligada ? colors.sucesso : ligacao?.status === 'expired' ? colors.perigo : colors.textoSecundario;
  return (
    <Cartao style={{ gap: espaco.sm }}>
      <View accessible accessibilityLabel={`${nome}: ${estado}. ${detalhe}`} style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 17 }}>{nome}</Text>
          <Text style={{ fontSize: 13, color: cor }}>{estado}</Text>
        </View>
        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{detalhe}</Text>
        {ligada && ligacao?.lastSyncAt ? <Text style={{ fontSize: 12, color: colors.textoSecundario }}>{t('Última sincronização', 'Last sync', 'Última sincronización')}: {dataCurta(ligacao.lastSyncAt)}</Text> : null}
      </View>
      {acao}
    </Cartao>
  );
}
