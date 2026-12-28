import { useUser } from '@clerk/expo';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { epocaAtual } from '@/lib/epoca-conta';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';

import { EmAdministracao } from '@/components/em-administracao';
import { Saude } from '@/components/saude';
import { BotaoSofia } from '@/components/sofia';
import { PrimeirosPassos } from '@/components/primeiros-passos';
import { Cabecalho, FaixaSemRede, Icone, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import {
  dataCurta, estadoDe, estrelas, guardarItens, nomePlataforma, rotuloEstado,
  type Filtro, type InboxItem, type InboxPage,
} from '@/lib/inbox';
import { colors, espaco, raio } from '@/theme';
import { demoAtual, donoDosDados } from '@/lib/demo';
import { useAparencia } from '@/lib/preferencias';
import { nomeSaudacao, t } from '@/lib/i18n';
import { useErro } from '@/lib/use-erro';
import { PARAM_SEM_REDE, eSemRede, horaGuardada } from '@/lib/sem-rede';
import { guardarCaixa, lerCaixa, limparSeOutraConta } from '@/lib/sem-rede-disco';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('inicio');

const POR_PAGINA = 25;
const filtros = (): { valor: Filtro; rotulo: string }[] => [
  { valor: 'pending', rotulo: t('Por responder', 'Awaiting reply', 'Por responder') },
  { valor: '', rotulo: t('Todas', 'All', 'Todas') },
  { valor: 'responded', rotulo: t('Respondidas', 'Replied', 'Respondidas') },
];

// Maqueta 2 (aprovada a 25/11/2026): lista de avaliações, filtros, puxar para atualizar.
function CaixaDeEntrada() {
  useAparencia();
  const api = useApi();
  const { user } = useUser();
  const nome = demoAtual() ? '' : nomeSaudacao(user?.firstName, user?.fullName, user?.primaryEmailAddress?.emailAddress);
  const dono = donoDosDados(user?.id);
  const [filtro, setFiltro] = useState<Filtro>('pending');
  const [itens, setItens] = useState<InboxItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [aCarregarMais, setACarregarMais] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  // Sem rede: hora da lista guardada no telemóvel que está a ser mostrada (maqueta de 21/12/2026).
  const [guardadaAs, setGuardadaAs] = useState<string | null>(null);
  // A conta não tem avaliação nenhuma (não é só este filtro que está vazio).
  const [semNenhuma, setSemNenhuma] = useState(false);
  const pedido = useRef(0);
  const itensRef = useRef<InboxItem[]>([]);
  itensRef.current = itens;

  const carregar = useCallback(async (f: Filtro, p: number) => {
    const meu = ++pedido.current;
    const desde = epocaAtual();
    p === 1 ? setAAtualizar(true) : setACarregarMais(true);
    setErro(null);
    try {
      const q = `?page=${p}&pageSize=${POR_PAGINA}${f ? `&status=${f}` : ''}`;
      const data = await api<InboxPage>(`/inbox${q}`);
      if (meu !== pedido.current) return;
      const todas = data.total || !f ? data.total : (await api<InboxPage>('/inbox?page=1&pageSize=1').catch(() => ({ total: 1 }))).total;
      if (meu !== pedido.current) return;
      setSemNenhuma(!todas);
      if (!guardarItens(data.items, desde)) return; // a conta mudou durante o pedido
      const lista = p === 1 ? data.items : [...itensRef.current, ...data.items];
      setItens(lista);
      setTotal(data.total);
      setPagina(p);
      setGuardadaAs(null);
      if (dono) void guardarCaixa(dono, f, lista, data.total);
    } catch (e) {
      if (meu !== pedido.current) return;
      if (eSemRede(e)) {
        // Sem rede: mostra a última lista guardada desta conta, se houver; senão o erro de sempre.
        const g = await lerCaixa(dono, f);
        if (meu !== pedido.current || desde !== epocaAtual()) return;
        if (g) {
          guardarItens(g.itens, desde);
          setItens(g.itens); setTotal(g.total); setPagina(Math.ceil(g.itens.length / POR_PAGINA) || 1);
          setGuardadaAs(horaGuardada(g.guardadoEm));
          return;
        }
      }
      // Sem lista guardada para mostrar (ou erro do servidor): a faixa sai e aparece o erro verdadeiro (revisão do #190).
      setGuardadaAs(null);
      setErro(textoDoErro(e, t('Sem ligação ao servidor.', 'No connection to the server.', 'Sin conexión con el servidor.')));
    } finally {
      if (meu === pedido.current) { setAAtualizar(false); setACarregarMais(false); }
    }
  }, [api, dono]);

  // Avaliações guardadas de outra conta (sessão expirada com a app fechada): apaga ao abrir.
  useEffect(() => { if (dono) void limparSeOutraConta(dono); }, [dono]);

  // Recarrega ao voltar do ecrã da avaliação (o estado pode ter mudado).
  useFocusEffect(useCallback(() => { carregar(filtro, 1); }, [carregar, filtro]));

  const mudarFiltro = (f: Filtro) => { if (f !== filtro) { setItens([]); setTotal(0); setGuardadaAs(null); setFiltro(f); } };
  const haMais = itens.length < total;

  return (
    <>
      <Cabecalho
        acao={<>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Escrever uma avaliação', 'Add a review', 'Escribir una reseña')} onPress={() => router.push('/escrever')} style={{ minHeight: 48, width: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' }}>
            <Icone nome={{ ios: 'plus', android: 'add' }} cor="#FFFFFF" />
          </Pressable>
          <BotaoSofia />
        </>}
        saudacao={nome ? t(`Olá, ${nome}`, `Hello, ${nome}`, `Hola, ${nome}`) : undefined}
        titulo={t('Caixa de entrada', 'Inbox', 'Bandeja de entrada')}
        subtitulo={total ? `${total} ${total === 1 ? t('avaliação', 'review', 'reseña') : t('avaliações', 'reviews', 'reseñas')}` : undefined}
      />
      <View style={{ flexDirection: 'row', gap: espaco.sm, padding: espaco.lg, paddingBottom: espaco.sm, backgroundColor: colors.fundo }} accessibilityRole="tablist">
        {filtros().map((f) => {
          const ativo = f.valor === filtro;
          return (
            <Pressable
              key={f.rotulo}
              accessibilityRole="tab"
              accessibilityState={{ selected: ativo }}
              onPress={() => mudarFiltro(f.valor)}
              style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: ativo ? colors.bordaMarca : colors.linha, backgroundColor: ativo ? colors.fundoMarca : colors.cartao }}>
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
        onEndReached={() => { if (haMais && !guardadaAs && !aCarregarMais && !aAtualizar) carregar(filtro, pagina + 1); }}
        ListHeaderComponent={guardadaAs ? (
          <FaixaSemRede>{t(`Sem rede. A mostrar as avaliações guardadas às ${guardadaAs}. Puxe para baixo para tentar de novo.`, `No connection. Showing the reviews saved at ${guardadaAs}. Pull down to try again.`, `Sin conexión. Se muestran las reseñas guardadas a las ${guardadaAs}. Deslice hacia abajo para volver a intentarlo.`)}</FaixaSemRede>
        ) : erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : undefined}
        ListEmptyComponent={aAtualizar ? undefined : semNenhuma && !erro && !guardadaAs ? <PrimeirosPassos /> : (
          <Text style={{ color: colors.textoSecundario, textAlign: 'center', marginTop: espaco.xl }}>
            {filtro === 'pending' ? t('Não há avaliações por responder.', 'No reviews awaiting a reply.', 'No hay reseñas por responder.') : t('Ainda não há avaliações.', 'No reviews yet.', 'Aún no hay reseñas.')}
          </Text>
        )}
        ListFooterComponent={aCarregarMais ? <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar mais avaliações', 'Loading more reviews', 'Cargando más reseñas')} /> : undefined}
        renderItem={({ item }) => <Cartao item={item} semRede={!!guardadaAs} />}
      />
    </>
  );
}

function Cartao({ item, semRede }: { item: InboxItem; semRede: boolean }) {
  const e = estrelas(item.rating);
  const estado = estadoDe(item);
  const autor = item.author_name || t('Cliente', 'Customer', 'Cliente');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${autor}, ${item.kind === 'comentario' ? t('comentário', 'comment', 'comentario') : e.falado}, ${nomePlataforma(item.platform)}. ${rotuloEstado(estado)}. ${item.review_text || t('Sem texto.', 'No text.', 'Sin texto.')}`}
      accessibilityHint={item.kind === 'comentario'
        ? t('Abre o comentário para gerar e publicar a resposta', 'Opens the comment to generate and post the reply', 'Abre el comentario para generar y publicar la respuesta')
        : t('Abre a avaliação para gerar e publicar a resposta', 'Opens the review to generate and post the reply', 'Abre la reseña para generar y publicar la respuesta')}
      // Aberta a partir da lista guardada: a avaliação mostra a faixa e desliga os botões (só nesse caso).
      onPress={() => router.push(semRede ? `/review/${item.id}?${PARAM_SEM_REDE}=1` : `/review/${item.id}`)}
      style={({ pressed }) => ({ backgroundColor: colors.cartao, borderRadius: raio.cartao, borderWidth: 1, borderColor: colors.linha, padding: 14, gap: 6, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 15, flexShrink: 1 }} numberOfLines={1}>{autor}</Text>
        {item.kind === 'comentario' ? null : <Text style={{ color: colors.destaque, fontSize: 15 }}>{e.visivel}</Text>}
      </View>
      <Text style={{ fontSize: 12, color: colors.textoSecundario }}>
        {item.kind === 'comentario' ? `${t('Comentário', 'Comment', 'Comentario')} · ` : ''}{nomePlataforma(item.platform)}{item.establishment_name ? ` · ${item.establishment_name}` : ''}{item.review_date ? ` · ${dataCurta(item.review_date)}` : ''}
      </Text>
      {item.review_text ? <Text style={{ fontSize: 14 }} numberOfLines={3}>{item.review_text}</Text> : null}
      <Text style={{ fontSize: 12, color: estado === 'publicada' ? colors.sucesso : estado === 'por-responder' ? colors.aviso : colors.marca }}>
        {rotuloEstado(estado)}
      </Text>
    </Pressable>
  );
}

/** Primeiro separador: «Saúde» na conta de administração, a Caixa de entrada nas outras. */
export default function PrimeiroSeparador() {
  return useContext(EmAdministracao) ? <Saude /> : <CaixaDeEntrada />;
}
