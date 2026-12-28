import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { Botao, CabecalhoVoltar, Cartao, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { epocaAtual } from '@/lib/epoca-conta';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { doNegocio, pedir, type Estado, type Opcao } from '@/lib/plataformas';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('escolher-local');

// Maqueta 4C (aprovada a 23/12/2026): a conta Google tem vários locais e cada negócio fica com um. Serve também para a página do Facebook.
export default function EscolherLocal() {
  useAparencia();
  const api = useApi();
  const params = useLocalSearchParams<{ plataforma?: string; negocio?: string }>();
  const google = params.plataforma !== 'facebook';
  const negocio = Number(params.negocio) || null;
  const [opcoes, setOpcoes] = useState<Opcao[] | null>(null);
  const [escolha, setEscolha] = useState<string | null>(null);
  const [aLigar, setALigar] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  const aberto = useRef(true);
  useEffect(() => { aberto.current = true; return () => { aberto.current = false; }; }, []);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const estado = await api<Estado>(`/platforms/status${doNegocio(negocio)}`);
      const lista = estado[google ? 'google' : 'facebook']?.pages ?? [];
      setOpcoes(lista);
      setEscolha((e) => (lista.some((o) => o.id === e && !o.usedBy) ? e : null));
    } catch (e) { setErro(textoDoErro(e, t('Sem ligação ao servidor.', 'No connection to the server.', 'Sin conexión con el servidor.'))); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, google, negocio]);
  useEffect(() => { carregar(); }, [carregar]);

  const ligar = async () => {
    if (!escolha) return setErro(google ? t('Escolha o local deste negócio.', 'Choose the location of this business.', 'Elija la ubicación de este negocio.') : t('Escolha a página deste negócio.', 'Choose the page of this business.', 'Elija la página de este negocio.'));
    const desde = epocaAtual();
    setALigar(true); setErro(null);
    try {
      await api(google ? '/platforms/google/select-location' : '/platforms/facebook/select-page', { method: 'POST', body: JSON.stringify({ establishmentId: negocio ?? undefined, [google ? 'locationId' : 'pageId']: escolha }) });
      if (desde !== epocaAtual()) return;
      if (aberto.current) router.back();
      pedir({ acao: google ? 'importar' : 'atualizar', negocio }); // mesmo que já tenha voltado atrás
    } catch (e) {
      const texto = textoDoErro(e, t('Não foi possível ligar. Tente outra vez.', 'Could not connect. Try again.', 'No se pudo conectar. Inténtelo de nuevo.'));
      setALigar(false);
      await carregar(); // outro negócio pode ter ficado com este local entretanto
      setErro(texto);
    }
  };

  const n = opcoes?.length ?? 0;
  const titulo = google ? t('Escolha o local', 'Choose the location', 'Elija la ubicación') : t('Escolha a página', 'Choose the page', 'Elija la página');
  return (
    <View style={{ flex: 1, backgroundColor: colors.fundo }}>
      <CabecalhoVoltar titulo={titulo} rotuloVoltar={t('Voltar', 'Back', 'Volver')} onVoltar={() => router.back()}
        subtitulo={n < 2 ? undefined : google ? t(`A sua conta Google tem ${n} locais`, `Your Google account has ${n} locations`, `Su cuenta de Google tiene ${n} ubicaciones`) : t(`A sua conta do Facebook tem ${n} páginas`, `Your Facebook account has ${n} pages`, `Su cuenta de Facebook tiene ${n} páginas`)} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }}>
        <Text style={{ lineHeight: 23 }}>{google ? t('Cada negócio fica com um só local, para as avaliações não se misturarem.', 'Each business has a single location, so reviews do not get mixed up.', 'Cada negocio tiene una sola ubicación, para que las reseñas no se mezclen.') : t('Escolha a página deste negócio.', 'Choose the page of this business.', 'Elija la página de este negocio.')}</Text>
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        {!opcoes && !erro ? <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar', 'Loading', 'Cargando')} /> : null}
        {!opcoes && erro ? <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={carregar} /> : null}
        {opcoes && !n ? <Text style={{ color: colors.textoSecundario }}>{t('Não há nada por escolher. Volte a Plataformas.', 'There is nothing to choose. Go back to Platforms.', 'No hay nada por elegir. Vuelva a Plataformas.')}</Text> : null}
        {n ? (
          <Cartao style={{ paddingVertical: 2 }}>
            <View accessibilityRole="radiogroup" accessibilityLabel={titulo}>
              {opcoes!.map((o, i) => <Escolha key={o.id} opcao={o} escolhida={o.id === escolha} ultima={i === n - 1} onEscolher={() => { setEscolha(o.id); setErro(null); }} />)}
            </View>
          </Cartao>
        ) : null}
        {n ? <Botao titulo={google ? t('Ligar este local', 'Connect this location', 'Conectar esta ubicación') : t('Ligar esta página', 'Connect this page', 'Conectar esta página')} onPress={ligar} aCarregar={aLigar} /> : null}
        {google && opcoes ? <Botao titulo={t('Usar outra conta Google', 'Use another Google account', 'Usar otra cuenta de Google')} variante="contorno" desativado={aLigar} onPress={() => { router.back(); pedir({ acao: 'ligar', negocio }); }} /> : null}
      </ScrollView>
    </View>
  );
}

function Escolha({ opcao, escolhida, ultima, onEscolher }: { opcao: Opcao; escolhida: boolean; ultima: boolean; onEscolher: () => void }) {
  const usado = opcao.usedBy ? t(`Já ligado a «${opcao.usedBy}»`, `Already connected to “${opcao.usedBy}”`, `Ya conectado a «${opcao.usedBy}»`) : null;
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: escolhida, disabled: !!usado }} accessibilityLabel={[opcao.name, usado].filter(Boolean).join('. ')} onPress={usado ? undefined : onEscolher}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: 10, borderBottomWidth: ultima ? 0 : 1, borderColor: colors.linha }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: escolhida ? colors.bordaMarca : colors.textoSecundario, alignItems: 'center', justifyContent: 'center' }}>
        {escolhida ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.bordaMarca }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: usado ? colors.textoSecundario : colors.texto }}>{opcao.name}</Text>
        {usado ? <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{usado}</Text> : null}
      </View>
    </Pressable>
  );
}
