import { useUser } from '@clerk/expo';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { Cabecalho, Pilula, Text, TextoErro } from '@/components/ui';
import { corGravidade, definirBugsPorResolver, estadoDoBug, imagens, prazo, quando, rotuloGravidade, tituloDoBug, type Bug } from '@/lib/administracao';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, raio } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('bugs');

type Filtro = 'active' | 'resolved';

// Maqueta 11B (aprovada a 23/12/2026): os reportes dos clientes, primeiro os de prazo mais perto. Só a administração vê este separador.
export default function Bugs() {
  useAparencia();
  const api = useApi();
  const { user } = useUser();
  const eu = user?.primaryEmailAddress?.emailAddress;
  const [filtro, setFiltro] = useState<Filtro>('active');
  const [lista, setLista] = useState<Bug[] | null>(null);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  const pedido = useRef(0);

  const carregar = useCallback(async () => {
    const meu = ++pedido.current;
    setAAtualizar(true); setErro(null);
    try {
      const r = await api<Bug[]>(`/backoffice/incidents?status=${filtro}`);
      if (meu !== pedido.current) return; // entretanto mudou de filtro
      setLista(r);
      if (filtro === 'active') definirBugsPorResolver(r.length);
    } catch (e) {
      if (meu === pedido.current) setErro(textoDoErro(e, t('Não foi possível carregar os bugs.', 'Could not load the bugs.', 'No se pudieron cargar los errores.')));
    } finally { if (meu === pedido.current) setAAtualizar(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, filtro]);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const escolher = (f: Filtro) => { if (f !== filtro) { setLista(null); setFiltro(f); } };
  const n = lista?.length ?? 0;

  return (
    <>
      <Cabecalho titulo={t('Bugs recebidos', 'Bugs received', 'Errores recibidos')} subtitulo={lista && filtro === 'active' ? t(`${n} por resolver`, `${n} to solve`, `${n} por resolver`) : undefined} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }}
        refreshControl={<RefreshControl refreshing={aAtualizar} onRefresh={carregar} tintColor={colors.marca} />}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: espaco.sm }}>
          <Pilula rotulo={t('Por resolver', 'To solve', 'Por resolver')} ativa={filtro === 'active'} onPress={() => escolher('active')} />
          <Pilula rotulo={t('Resolvidos', 'Solved', 'Resueltos')} ativa={filtro === 'resolved'} onPress={() => escolher('resolved')} />
        </View>
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        {!lista && !erro ? <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar os bugs', 'Loading the bugs', 'Cargando los errores')} /> : null}
        {lista && !n ? <Text style={{ color: colors.textoSecundario }}>{filtro === 'active' ? t('Nenhum bug por resolver.', 'No bugs to solve.', 'Ningún error por resolver.') : t('Ainda não há bugs resolvidos.', 'No solved bugs yet.', 'Todavía no hay errores resueltos.')}</Text> : null}
        {lista?.map((b) => {
          const p = prazo(b);
          return (
            <Pressable key={b.id} accessibilityRole="button" onPress={() => router.push(`/bug/${b.id}`)}
              style={({ pressed }) => ({ backgroundColor: colors.cartao, borderRadius: raio.cartao, borderWidth: 1, borderColor: colors.linha, padding: 14, gap: 4, opacity: pressed ? 0.85 : 1 })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espaco.md }}>
                <Text style={{ fontSize: 13, color: colors[corGravidade(b.severity)] }}>{rotuloGravidade(b.severity)}</Text>
                <Text style={{ fontSize: 13, color: p.passou ? colors.perigo : colors.textoSecundario }}>{p.texto}</Text>
              </View>
              <Text style={{ fontSize: 17, lineHeight: 23 }}>{tituloDoBug(b)}</Text>
              <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{[b.reporterEmail, quando(b.createdAt), b.attachments ? imagens(b.attachments) : ''].filter(Boolean).join(' · ')}</Text>
              <Text style={{ fontSize: 13, color: colors.marca }}>{estadoDoBug(b, eu)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
}
