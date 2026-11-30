import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';

import { Cabecalho, Text } from '@/components/ui';
import { useApi } from '@/lib/api';
import {
  dataCurta, estadoDe, estrelas, guardarItens, nomePlataforma, ROTULO_ESTADO,
  type Filtro, type InboxItem, type InboxPage,
} from '@/lib/inbox';
import { colors, espaco, ouro, raio } from '@/theme';

const POR_PAGINA = 25;
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'pending', rotulo: 'Por responder' },
  { valor: '', rotulo: 'Todas' },
  { valor: 'responded', rotulo: 'Respondidas' },
];

// Maqueta 2 (aprovada a 25/11/2026): lista de avaliações, filtros, puxar para atualizar.
export default function CaixaDeEntrada() {
  const api = useApi();
  const [filtro, setFiltro] = useState<Filtro>('pending');
  const [itens, setItens] = useState<InboxItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [aCarregarMais, setACarregarMais] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pedido = useRef(0);

  const carregar = useCallback(async (f: Filtro, p: number) => {
    const meu = ++pedido.current;
    p === 1 ? setAAtualizar(true) : setACarregarMais(true);
    setErro(null);
    try {
      const q = `?page=${p}&pageSize=${POR_PAGINA}${f ? `&status=${f}` : ''}`;
      const data = await api<InboxPage>(`/inbox${q}`);
      if (meu !== pedido.current) return;
      guardarItens(data.items);
      setItens((atual) => (p === 1 ? data.items : [...atual, ...data.items]));
      setTotal(data.total);
      setPagina(p);
    } catch (e) {
      if (meu === pedido.current) setErro(e instanceof Error ? e.message : 'Sem ligação ao servidor.');
    } finally {
      if (meu === pedido.current) { setAAtualizar(false); setACarregarMais(false); }
    }
  }, [api]);

  // Recarrega ao voltar do ecrã da avaliação (o estado pode ter mudado).
  useFocusEffect(useCallback(() => { carregar(filtro, 1); }, [carregar, filtro]));

  const mudarFiltro = (f: Filtro) => { if (f !== filtro) { setItens([]); setFiltro(f); } };
  const haMais = itens.length < total;

  return (
    <>
      <Cabecalho titulo="Caixa de entrada" subtitulo={total ? `${total} ${total === 1 ? 'avaliação' : 'avaliações'}` : undefined} />
      <View style={{ flexDirection: 'row', gap: espaco.sm, padding: espaco.lg, paddingBottom: espaco.sm, backgroundColor: colors.fundo }} accessibilityRole="tablist">
        {FILTROS.map((f) => {
          const ativo = f.valor === filtro;
          return (
            <Pressable
              key={f.rotulo}
              accessibilityRole="tab"
              accessibilityState={{ selected: ativo }}
              onPress={() => mudarFiltro(f.valor)}
              style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: ativo ? colors.marca : colors.linha, backgroundColor: ativo ? colors.marca : colors.cartao }}>
              <Text style={{ fontSize: 14, color: ativo ? '#FFFFFF' : colors.texto }}>{f.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>
      <FlatList
        style={{ flex: 1, backgroundColor: colors.fundo }}
        contentContainerStyle={{ padding: espaco.lg, paddingTop: espaco.sm, gap: espaco.md }}
        data={itens}
        keyExtractor={(i) => String(i.id)}
        refreshControl={<RefreshControl refreshing={aAtualizar} onRefresh={() => carregar(filtro, 1)} tintColor={colors.marca} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => { if (haMais && !aCarregarMais && !aAtualizar) carregar(filtro, pagina + 1); }}
        ListHeaderComponent={erro ? <Text style={{ color: colors.perigo }} accessibilityRole="alert">{erro}</Text> : undefined}
        ListEmptyComponent={aAtualizar ? undefined : (
          <Text style={{ color: colors.textoSecundario, textAlign: 'center', marginTop: espaco.xl }}>
            {filtro === 'pending' ? 'Não há avaliações por responder.' : 'Ainda não há avaliações.'}
          </Text>
        )}
        ListFooterComponent={aCarregarMais ? <ActivityIndicator color={colors.marca} accessibilityLabel="A carregar mais avaliações" /> : undefined}
        renderItem={({ item }) => <Cartao item={item} />}
      />
    </>
  );
}

function Cartao({ item }: { item: InboxItem }) {
  const e = estrelas(item.rating);
  const estado = estadoDe(item);
  const autor = item.author_name || 'Cliente';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${autor}, ${e.falado}, ${nomePlataforma(item.platform)}. ${ROTULO_ESTADO[estado]}. ${item.review_text || 'Sem texto.'}`}
      accessibilityHint="Abre a avaliação para gerar e publicar a resposta"
      onPress={() => router.push(`/review/${item.id}`)}
      style={({ pressed }) => ({ backgroundColor: colors.cartao, borderRadius: raio.cartao, borderWidth: 1, borderColor: colors.linha, padding: 14, gap: 6, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 15, flexShrink: 1 }} numberOfLines={1}>{autor}</Text>
        <Text style={{ color: colors.destaque, fontSize: 15 }}>{e.visivel}</Text>
      </View>
      <Text style={{ fontSize: 12, color: colors.textoSecundario }}>
        {nomePlataforma(item.platform)}{item.establishment_name ? ` · ${item.establishment_name}` : ''}{item.review_date ? ` · ${dataCurta(item.review_date)}` : ''}
      </Text>
      {item.review_text ? <Text style={{ fontSize: 14 }} numberOfLines={3}>{item.review_text}</Text> : null}
      <Text style={{ fontSize: 12, color: estado === 'publicada' ? colors.sucesso : estado === 'por-responder' ? ouro[700] : colors.marca }}>
        {ROTULO_ESTADO[estado]}
      </Text>
    </Pressable>
  );
}
