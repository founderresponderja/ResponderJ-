import { epocaAtual } from '@/lib/epoca-conta';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';

import { useFotosVideos, ZonaFotosVideos } from '@/components/fotos-videos';
import { EscolherNegocio, useNegocios } from '@/components/negocios';
import { BotaoSofia } from '@/components/sofia';
import { Botao, Cabecalho, Cartao, Icone, Pilula, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { linguaAtual, localeAtual, t } from '@/lib/i18n';
import {
  foraDoPlano, guardarGeracao, IDEIA_MAX, limiteAtingido, linguaPorOmissao, linguas, ordenar, proximoMes, quantasRedes, REDES, textoUso, tons,
  type FicheiroDoPost, type Geracao, type Rascunho, type Rede, type Uso,
} from '@/lib/social';
import { colors, espaco, fonte, raio } from '@/theme';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('social');

// Maqueta 6A (aprovada a 23/12/2026): no Gratuito o separador fica, fechado e com a explicação.
function ForaDoPlano() {
  useAparencia();
  const inclui = [
    t('Textos para 5 redes', 'Texts for 5 networks', 'Textos para 5 redes'),
    t('Imagens criadas com IA', 'Images created with AI', 'Imágenes creadas con IA'),
    t('Fotografias e vídeos seus', 'Your own photos and videos', 'Sus propias fotos y vídeos'),
    t('Carrossel e vídeo com IA no Profissional', 'Carousel and AI video in Profissional', 'Carrusel y vídeo con IA en Profissional'),
  ];
  return (
    <>
      <Cabecalho titulo={t('Redes sociais', 'Social media', 'Redes sociales')} acao={<BotaoSofia />} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ padding: espaco.lg }}>
        <Cartao style={{ alignItems: 'center', gap: espaco.md, paddingVertical: espaco.xl }}>
          <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.iniciais, alignItems: 'center', justifyContent: 'center' }}>
            <Icone nome={{ ios: 'lock.fill', android: 'lock' }} cor={colors.iniciaisTexto} tamanho={28} />
          </View>
          <Text accessibilityRole="header" style={{ fontSize: 19, textAlign: 'center' }}>{t('Não está no plano Gratuito', 'Not in the Gratuito plan', 'No está en el plan Gratuito')}</Text>
          <Text style={{ textAlign: 'center', lineHeight: 23 }}>{t('As redes sociais estão disponíveis a partir do plano Essencial:', 'Social media is available from the Essencial plan:', 'Las redes sociales están disponibles a partir del plan Essencial:')}</Text>
          <View style={{ alignSelf: 'stretch', gap: espaco.md }}>
            {inclui.map((x) => (
              <View key={x} style={{ flexDirection: 'row', gap: espaco.md, alignItems: 'center' }}>
                <Icone nome={{ ios: 'checkmark', android: 'check' }} cor={colors.sucesso} />
                <Text style={{ flex: 1 }}>{x}</Text>
              </View>
            ))}
          </View>
          {/* A Apple não deixa mandar comprar fora da app (regra 3.1.1). */}
          {Platform.OS === 'ios' ? null : <Text style={{ fontSize: 13, textAlign: 'center', color: colors.textoSecundario }}>{t('Os planos mudam-se no site responderja.pt, no computador.', 'Plans are changed on responderja.pt, on a computer.', 'Los planes se cambian en responderja.pt, en el ordenador.')}</Text>}
        </Cartao>
      </ScrollView>
    </>
  );
}

// Maquetas A (30/11/2026) e 3A (23/12/2026): fotografias ou vídeo, ideia, redes, tom, língua e publicações anteriores.
export default function RedesSociais() {
  useAparencia();
  const api = useApi();
  const [ideia, setIdeia] = useState('');
  const [tom, setTom] = useState('warm');
  // Enquanto a pessoa não escolher, os textos seguem a língua da app.
  const [linguaDoPost, setLingua] = useState<string | null>(null);
  const lingua = linguaDoPost ?? linguaPorOmissao(linguaAtual());
  const [maisTons, setMaisTons] = useState(false);
  const [maisLinguas, setMaisLinguas] = useState(false);
  const [uso, setUso] = useState<Uso | null>(null);
  const [anteriores, setAnteriores] = useState<Geracao[]>([]);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [aGerar, setAGerar] = useState(false);
  const fotos = useFotosVideos();
  const { negocios } = useNegocios(); // agência: sem negócio escolhido, usa o perfil base da conta, como no site
  const [negocio, setNegocio] = useState<number | null>(null);
  const [escolher, setEscolher] = useState(false);
  const [escolhidas, setEscolhidas] = useState<Rede[]>([]);
  const redes = escolher ? REDES.map((r) => r.valor).filter((r) => escolhidas.includes(r)) : REDES.map((r) => r.valor);
  const [erro, setErro, vezErro] = useErro();

  const carregar = useCallback(async () => {
    setAAtualizar(true);
    try {
      const [u, h] = await Promise.all([api<Uso>('/social/usage'), api<Geracao[]>('/social/history?limit=10')]);
      setUso(u); setAnteriores(h || []);
    } catch (e) {
      setErro(textoDoErro(e, t('Sem ligação ao servidor.', 'No connection to the server.', 'Sin conexión con el servidor.')));
    } finally { setAAtualizar(false); }
  }, [api]);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const esgotado = limiteAtingido(uso);
  const listaTons = tons();
  const listaLinguas = linguas();
  const tonsVisiveis = maisTons ? listaTons : listaTons.filter((x, i) => i < 3 || x.valor === tom);
  const linguasVisiveis = maisLinguas ? listaLinguas : listaLinguas.filter((x, i) => i < 2 || x.valor === lingua);

  const abrir = (g: Geracao, desde?: number) => { if (guardarGeracao(g, desde)) router.push(`/social/${g.id}`); };

  const gerar = async () => {
    if (fotos.aEnviar) return setErro(t('Espere que os ficheiros acabem de ser enviados.', 'Wait for the files to finish sending.', 'Espere a que los archivos terminen de enviarse.'));
    if (fotos.comErro) return setErro(t('Retire o ficheiro que não foi enviado.', 'Remove the file that was not sent.', 'Quite el archivo que no se ha enviado.'));
    const enviados = fotos.ficheiros;
    if (ideia.trim().length < 3 && !enviados.length) return setErro(t('Escreva sobre o que é a publicação, ou junte uma fotografia.', 'Write what the post is about, or add a photo.', 'Escriba de qué trata la publicación, o añada una foto.'));
    if (!redes.length) return setErro(t('Escolha pelo menos uma rede.', 'Choose at least one network.', 'Elija al menos una red.'));
    setAGerar(true); setErro(null);
    AccessibilityInfo.announceForAccessibility(demora(enviados.length > 0));
    const desde = epocaAtual();
    try {
      const r = await api<{ id: number; createdAt: string; drafts: Rascunho[]; media?: FicheiroDoPost[]; mediaDescription?: string }>('/social/generate', {
        method: 'POST', body: JSON.stringify({ idea: ideia.trim(), tone: tom, language: lingua, platforms: redes, establishmentId: negocio ?? undefined, media: enviados.map(({ objectName, type, name }) => ({ objectName, type, name })) }),
      });
      const g: Geracao = { id: r.id, createdAt: r.createdAt, idea: ideia.trim(), tone: tom, language: lingua, drafts: ordenar(r.drafts), mediaDescription: r.mediaDescription,
        media: r.media?.map((m) => ({ ...m, local: enviados.find((x) => x.objectName === m.objectName)?.local })) };
      setAnteriores((a) => [g, ...a]);
      setUso((u) => (u ? { ...u, used: u.used + 1, remaining: u.remaining === -1 ? -1 : Math.max(0, u.remaining - 1) } : u));
      setIdeia(''); fotos.limpar();
      abrir(g, desde);
    } catch (e) {
      const msg = textoDoErro(e, t('Não foi possível gerar agora.', 'Could not generate right now.', 'No se pudo generar ahora.'));
      setErro(`${msg} ${t('Não foi descontada nenhuma geração.', 'No generation was charged.', 'No se ha descontado ninguna generación.')}`);
    } finally { setAGerar(false); }
  };

  if (foraDoPlano(uso)) return <ForaDoPlano />;

  const nomeTom = (v: string) => listaTons.find((x) => x.valor === v)?.rotulo || v;

  return (
    <>
      <Cabecalho titulo={t('Redes sociais', 'Social media', 'Redes sociales')} acao={<BotaoSofia />} subtitulo={textoUso(uso)} />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.fundo }}
        contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={aAtualizar} onRefresh={carregar} tintColor={colors.marca} />}>
        {uso?.mediaEnabled ? <ZonaFotosVideos fotos={fotos} desativada={aGerar || esgotado} /> : null}
        <View style={{ gap: espaco.xs }}>
          <Text nativeID="rotulo-ideia" style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Sobre o que é a publicação?', 'What is the post about?', '¿De qué trata la publicación?')}</Text>
          <TextInput
            accessibilityLabel={t('Sobre o que é a publicação?', 'What is the post about?', '¿De qué trata la publicación?')}
            accessibilityLabelledBy="rotulo-ideia"
            value={ideia}
            onChangeText={setIdeia}
            maxLength={IDEIA_MAX}
            multiline
            placeholder={t('Ex.: Menu especial de Natal, reservas até dia 20', 'E.g.: Christmas special menu, book by the 20th', 'Ej.: Menú especial de Navidad, reservas hasta el día 20')}
            placeholderTextColor={colors.textoSecundario}
            style={{ minHeight: 96, textAlignVertical: 'top', backgroundColor: colors.cartao, borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }}
          />
        </View>

        <EscolherNegocio negocios={negocios} escolhido={negocio} onEscolher={(id) => setNegocio((n) => (n === id ? null : id))} />

        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Para que redes', 'For which networks', 'Para qué redes')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          <Pilula rotulo={t('As 5 redes', 'All 5 networks', 'Las 5 redes')} ativa={!escolher} onPress={() => setEscolher(false)} />
          <Pilula rotulo={t('Escolher…', 'Choose…', 'Elegir…')} ativa={escolher} onPress={() => setEscolher(true)} />
        </View>
        {escolher ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
            {REDES.map((r) => <Pilula key={r.valor} varias rotulo={r.nome} ativa={escolhidas.includes(r.valor)} onPress={() => setEscolhidas((l) => (l.includes(r.valor) ? l.filter((x) => x !== r.valor) : [...l, r.valor]))} />)}
          </View>
        ) : null}

        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Tom', 'Tone', 'Tono')}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          {tonsVisiveis.map((x) => <Pilula key={x.valor} rotulo={x.rotulo} ativa={tom === x.valor} onPress={() => setTom(x.valor)} />)}
          {!maisTons ? <Pilula acao rotulo={t('Mais…', 'More…', 'Más…')} ativa={false} onPress={() => setMaisTons(true)} /> : null}
        </View>

        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Língua', 'Language', 'Idioma')}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          {linguasVisiveis.map((x) => <Pilula key={x.valor} rotulo={x.rotulo} ativa={lingua === x.valor} onPress={() => setLingua(x.valor)} />)}
          {!maisLinguas ? <Pilula acao rotulo={t('Mais…', 'More…', 'Más…')} ativa={false} onPress={() => setMaisLinguas(true)} /> : null}
        </View>

        {esgotado && uso ? (
          <Text accessibilityRole="alert" style={{ color: colors.aviso }}>
            {t(`Chegou às ${uso.limit} gerações do seu plano este mês. Volta a ter ${uso.limit} a ${proximoMes(uso.periodStart)}.`,
              `You have used your plan's ${uso.limit} generations this month. You get ${uso.limit} again on ${proximoMes(uso.periodStart)}.`,
              `Ha usado las ${uso.limit} generaciones de su plan este mes. Vuelve a tener ${uso.limit} el ${proximoMes(uso.periodStart)}.`)}
          </Text>
        ) : (
          <Botao titulo={t('Criar publicações · 1 geração', 'Create posts · 1 generation', 'Crear publicaciones · 1 generación')} onPress={gerar} aCarregar={aGerar} />
        )}
        {aGerar ? <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{demora(fotos.itens.length > 0)}</Text> : null}
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}

        {anteriores.length ? <Text accessibilityRole="header" style={{ fontSize: 13, color: colors.textoSecundario, marginTop: espaco.md }}>{t('Anteriores', 'Previous', 'Anteriores')}</Text> : null}
        {anteriores.map((g) => (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            accessibilityHint={t('Abre os textos desta publicação', 'Opens the texts of this post', 'Abre los textos de esta publicación')}
            onPress={() => abrir({ ...g, drafts: ordenar(g.drafts) })}
            style={({ pressed }) => ({ backgroundColor: colors.cartao, borderRadius: raio.cartao, borderWidth: 1, borderColor: colors.linha, padding: 14, gap: 4, opacity: pressed ? 0.85 : 1 })}>
            <Text numberOfLines={2}>{g.idea || g.mediaDescription || t('Fotografias', 'Photos', 'Fotos')}</Text>
            <Text style={{ fontSize: 12, color: colors.textoSecundario }}>
              {new Date(g.createdAt).toLocaleDateString(localeAtual(), { day: '2-digit', month: '2-digit' })} · {nomeTom(g.tone)} · {quantasRedes(g.drafts.length)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </>
  );
}

const demora = (comFicheiros: boolean) => (comFicheiros
  ? t('A IA está a ver os ficheiros. Pode demorar até 1 minuto.', 'The AI is looking at the files. It can take up to 1 minute.', 'La IA está viendo los archivos. Puede tardar hasta 1 minuto.')
  : t('A preparar os textos. Costuma demorar 10 a 20 segundos.', 'Preparing the texts. It usually takes 10 to 20 seconds.', 'Preparando los textos. Suele tardar de 10 a 20 segundos.'));
