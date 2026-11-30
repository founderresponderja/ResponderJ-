import { useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { AppState, RefreshControl, ScrollView, View } from 'react-native';

import { Botao, Cabecalho, Cartao, Text } from '@/components/ui';
import { useApi } from '@/lib/api';
import { dataCurta } from '@/lib/inbox';
import { colors, espaco } from '@/theme';

type Ligacao = { connected: boolean; status: string; lastSyncAt?: string | null; pageName?: string | null; available?: boolean };
type Estado = { google: Ligacao; facebook: Ligacao; tripadvisor: Ligacao; booking: Ligacao };

// Maqueta 4 + decisão de 26/11 (nível 1): ligar o Google e o Facebook dentro da app, numa janela
// do navegador do sistema (regra do Google e da Meta); TripAdvisor e Booking em modo assistido.
export default function Plataformas() {
  const api = useApi();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [aLigar, setALigar] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setAAtualizar(true); setErro(null);
    try { setEstado(await api<Estado>('/platforms/status')); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Sem ligação ao servidor.'); }
    finally { setAAtualizar(false); }
  }, [api]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));
  // Ao voltar da janela de autorização (o Android não avisa quando fecha), atualiza o estado.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') carregar(); });
    return () => sub.remove();
  }, [carregar]);

  const ligar = async (plataforma: 'google' | 'facebook') => {
    setALigar(plataforma); setErro(null);
    try {
      const { oauthUrl } = await api<{ oauthUrl: string }>(`/platforms/connect/${plataforma}`, { method: 'POST', body: '{}' });
      await WebBrowser.openBrowserAsync(oauthUrl);
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível abrir a ligação.');
    } finally { setALigar(null); }
  };

  return (
    <>
      <Cabecalho titulo="Plataformas" />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.fundo }}
        contentContainerStyle={{ padding: espaco.lg, gap: espaco.md }}
        refreshControl={<RefreshControl refreshing={aAtualizar} onRefresh={carregar} tintColor={colors.marca} />}>
        {erro ? <Text style={{ color: colors.perigo }} accessibilityRole="alert">{erro}</Text> : null}
        <Plataforma
          nome="Google"
          ligacao={estado?.google}
          detalhe="As avaliações sincronizam sozinhas e as respostas publicam-se pela app."
          acao={estado && !estado.google.connected ? <Botao titulo="Ligar o Google" onPress={() => ligar('google')} aCarregar={aLigar === 'google'} /> : null}
        />
        {estado?.facebook.available ? (
          <Plataforma
            nome="Facebook"
            ligacao={estado.facebook}
            detalhe={estado.facebook.pageName ? `Página: ${estado.facebook.pageName}` : 'Recomendações da sua página.'}
            acao={!estado.facebook.connected ? <Botao titulo="Ligar o Facebook" variante="contorno" onPress={() => ligar('facebook')} aCarregar={aLigar === 'facebook'} /> : null}
          />
        ) : null}
        <Plataforma nome="TripAdvisor" assistido detalhe="Modo assistido: a app copia a resposta e abre a plataforma para a colar." />
        <Plataforma nome="Booking" assistido detalhe="Modo assistido: a app copia a resposta e abre a plataforma para a colar." />
        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>
          Para desligar uma plataforma ou escolher outra página do Facebook, use o site responderja.pt no computador.
        </Text>
      </ScrollView>
    </>
  );
}

function Plataforma({ nome, ligacao, detalhe, acao, assistido }: { nome: string; ligacao?: Ligacao; detalhe: string; acao?: React.ReactNode; assistido?: boolean }) {
  const ligada = !!ligacao?.connected;
  const estado = assistido ? 'Modo assistido' : ligada ? 'Ligada' : ligacao?.status === 'expired' ? 'Ligação expirada' : ligacao ? 'Não ligada' : 'A verificar…';
  const cor = assistido ? colors.marca : ligada ? colors.sucesso : ligacao?.status === 'expired' ? colors.perigo : colors.textoSecundario;
  return (
    <Cartao style={{ gap: espaco.sm }}>
      <View accessible accessibilityLabel={`${nome}: ${estado}. ${detalhe}`} style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 17 }}>{nome}</Text>
          <Text style={{ fontSize: 13, color: cor }}>{estado}</Text>
        </View>
        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{detalhe}</Text>
        {ligada && ligacao?.lastSyncAt ? <Text style={{ fontSize: 12, color: colors.textoSecundario }}>Última sincronização: {dataCurta(ligacao.lastSyncAt)}</Text> : null}
      </View>
      {acao}
    </Cartao>
  );
}
