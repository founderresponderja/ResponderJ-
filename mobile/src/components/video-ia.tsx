import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, View } from 'react-native';

import { Video } from '@/components/pecas';
import { Botao, Campo, Nota, Pilula, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { ApiError, textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { falhouLogo, SEM_PECAS, type Geracao, type Pecas, type Rede, type Uso } from '@/lib/social';
import { useErro } from '@/lib/use-erro';
import { colors, espaco } from '@/theme';

type Trabalho = { id: number; step: 1 | 2; done: boolean; failed: boolean; aspectRatio?: string; url: string | null; message: string | null };
const ESPERA = 10_000;

// Maqueta 3C (aprovada a 23/12/2026): os pedidos e as regras são os do site (components/SocialVideoPanel.tsx). O vídeo faz-se no
// servidor: pode fechar-se o ecrã, e ao voltar retoma-se o mesmo.
export function VideoIA({ geracao, rede, legenda, uso, visivel, onGastou, onPecas }: {
  geracao: Geracao; rede: Rede; legenda: string; uso: Uso; visivel: boolean; onGastou: () => void; onPecas: (p: Pecas) => void;
}) {
  const api = useApi();
  const v = uso.video!;
  const [formato, setFormato] = useState<'9:16' | '16:9'>('9:16');
  const [pista, setPista] = useState('');
  const [trabalho, setTrabalho] = useState<Trabalho | null>(null);
  const [aProcurar, setAProcurar] = useState(v.allowed);
  const [aPedir, setAPedir] = useState(false);
  const [erro, setErro, vez] = useErro();
  const aberto = useRef(true);
  useEffect(() => { aberto.current = true; return () => { aberto.current = false; }; }, []);

  /** Há um vídeo desta publicação? Sem resposta não se mostra o formulário: um vídeo já feito podia ser pago outra vez. */
  const [semResposta, setSemResposta] = useState(false);
  const procurar = useCallback(async (): Promise<number | null> => {
    setAProcurar(true); setSemResposta(false);
    try {
      const { video } = await api<{ video: Trabalho | null }>(`/social/video?draftsId=${geracao.id}&network=${rede}`);
      if (!aberto.current || !video || video.failed) return null;
      setTrabalho(video);
      return video.id;
    } catch { if (aberto.current) setSemResposta(true); return null; }
    finally { if (aberto.current) setAProcurar(false); }
  }, [api, geracao.id, rede]);
  useEffect(() => { if (v.allowed) procurar(); }, [procurar, v.allowed]);

  // Enquanto não está pronto, pergunta ao servidor; é a pergunta que faz avançar as partes do vídeo.
  useEffect(() => {
    if (!trabalho || trabalho.done || trabalho.failed) return;
    const espera = setTimeout(async () => {
      try {
        const novo = await api<Trabalho>(`/social/video/${trabalho.id}`);
        if (!aberto.current) return;
        setTrabalho(novo);
        if (novo.done) AccessibilityInfo.announceForAccessibility(t('Vídeo pronto.', 'Video ready.', 'Vídeo listo.'));
        if (novo.failed) onGastou(); // as gerações voltam
      } catch { if (aberto.current) setTrabalho((j) => (j ? { ...j } : j)); }
    }, ESPERA);
    return () => clearTimeout(espera);
  }, [api, trabalho, onGastou]);

  const renovar = useCallback(async (id: number, antes: string) => (await api<Trabalho>(`/social/video/${id}`)).url ?? antes, [api]);
  // O endereço dura 15 minutos: se deixar de abrir, pede-se outro. Só se desiste se o novo também falhar logo.
  const renovadoEm = useRef(0);
  const [perdido, setPerdido] = useState<number | null>(null);
  const novoEndereco = async () => {
    if (!trabalho?.url) return;
    renovadoEm.current = Date.now(); setPerdido(null);
    try { const url = await renovar(trabalho.id, trabalho.url); if (aberto.current) setTrabalho((j) => (j?.id === trabalho.id ? { ...j, url } : j)); }
    catch { if (aberto.current) setPerdido(trabalho.id); }
  };
  const naoAbriu = () => { if (!trabalho) return; if (falhouLogo(renovadoEm.current)) setPerdido(trabalho.id); else novoEndereco(); };
  const pronto = trabalho?.done && trabalho.url ? trabalho : null;
  useEffect(() => {
    if (!visivel) return;
    onPecas(pronto ? { lista: [{ chave: `video-${pronto.id}`, url: pronto.url!, video: true, renovar: () => renovar(pronto.id, pronto.url!) }], atual: 0 } : SEM_PECAS);
  }, [visivel, pronto, renovar, onPecas]);

  if (!v.allowed) return <Text style={{ color: colors.textoSecundario }}>{t('O vídeo com IA está nos planos Profissional e Agência.', 'AI video is in the Profissional and Agência plans.', 'El vídeo con IA está en los planes Profissional y Agência.')}</Text>;
  if (semResposta) return (
    <View style={{ gap: espaco.md }}>
      <TextoErro vez={0}>{t('Não foi possível saber se já há um vídeo desta publicação. Confirme a ligação à internet.', 'Could not check whether this post already has a video. Check your internet connection.', 'No se pudo saber si ya hay un vídeo de esta publicación. Compruebe la conexión a internet.')}</TextoErro>
      <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={procurar} />
    </View>
  );
  if (aProcurar) return <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar', 'Loading', 'Cargando')} />;

  const pedir = async () => {
    setAPedir(true); setErro(null);
    try {
      const novo = await api<Trabalho>('/social/video', { method: 'POST', body: JSON.stringify({ draftsId: geracao.id, network: rede, idea: geracao.idea, caption: legenda, hint: pista.trim(), aspectRatio: formato, language: geracao.language }) });
      onGastou();
      if (aberto.current) setTrabalho({ ...novo, aspectRatio: formato, url: null, message: null });
    } catch (e) {
      if (!aberto.current) return;
      setErro(textoDoErro(e, t('Não foi possível pedir o vídeo.', 'Could not request the video.', 'No se pudo pedir el vídeo.')));
      // A resposta pode ter-se perdido com o vídeo já a ser feito.
      if (e instanceof ApiError) return;
      const achado = await procurar();
      if (achado && achado !== trabalho?.id) { setErro(null); onGastou(); }
    }
    finally { if (aberto.current) setAPedir(false); }
  };
  const semVideos = v.cap !== -1 && v.remaining <= 0;
  const bloqueado = semVideos || (uso.remaining !== -1 && uso.remaining < v.cost);
  const custo = [
    t(`1 vídeo gasta ${v.cost} gerações.`, `1 video uses ${v.cost} generations.`, `1 vídeo gasta ${v.cost} generaciones.`),
    v.cap === -1 ? '' : v.remaining === 1 ? t('Resta 1 vídeo este mês.', '1 video left this month.', 'Queda 1 vídeo este mes.') : t(`Restam ${Math.max(0, v.remaining)} vídeos este mês.`, `${Math.max(0, v.remaining)} videos left this month.`, `Quedan ${Math.max(0, v.remaining)} vídeos este mes.`),
    bloqueado && !semVideos ? t('Não tem gerações que cheguem.', 'You do not have enough generations.', 'No tiene suficientes generaciones.') : '',
    t('Demora 1 a 3 minutos; pode sair deste ecrã, que o vídeo fica guardado.', 'It takes 1 to 3 minutes; you can leave this screen, the video is kept.', 'Tarda de 1 a 3 minutos; puede salir de esta pantalla, el vídeo queda guardado.'),
  ].filter(Boolean).join(' ');
  const rodape = <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{custo}</Text>;
  const mensagem = erro ? <TextoErro vez={vez}>{erro}</TextoErro> : null;

  if (trabalho?.done) return (
    <View style={{ gap: espaco.md }}>
      {perdido === trabalho.id ? (<>
        <TextoErro vez={trabalho.id}>{t('Não foi possível abrir o vídeo. Os vídeos ficam guardados 30 dias.', 'Could not open the video. Videos are kept for 30 days.', 'No se pudo abrir el vídeo. Los vídeos se guardan 30 días.')}</TextoErro>
        <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={novoEndereco} />
      </>) : trabalho.url ? <Video key={trabalho.url} visivel={visivel} onErro={naoAbriu} url={trabalho.url} proporcao={trabalho.aspectRatio === '16:9' ? 16 / 9 : 9 / 16} rotulo={t('Vídeo criado por IA para esta publicação', 'AI-made video for this post', 'Vídeo creado por IA para esta publicación')} /> : null}
      <Text style={{ fontSize: 13, textAlign: 'center', color: colors.textoSecundario }}>{t('Vídeo pronto: cerca de 15 segundos, com som ambiente.', 'Video ready: about 15 seconds, with ambient sound.', 'Vídeo listo: unos 15 segundos, con sonido ambiente.')}</Text>
      <Nota>{t('Feito por IA: ao publicar, marque «Conteúdo gerado por IA» na rede.', 'Made by AI: when posting, tick “AI-generated content” on the network.', 'Hecho por IA: al publicar, marque «Contenido generado por IA» en la red.')}</Nota>
      <Botao titulo={t(`Refazer · ${v.cost} gerações`, `Redo · ${v.cost} generations`, `Rehacer · ${v.cost} generaciones`)} variante="contorno" onPress={pedir} aCarregar={aPedir} desativado={bloqueado} />
      {mensagem}{rodape}
    </View>
  );
  if (trabalho && !trabalho.failed) return (
    <View style={{ gap: espaco.md, alignItems: 'center', paddingVertical: espaco.lg }}>
      <ActivityIndicator color={colors.marca} />
      <Text accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{t(`A fazer o vídeo: parte ${trabalho.step} de 2…`, `Making the video: part ${trabalho.step} of 2…`, `Haciendo el vídeo: parte ${trabalho.step} de 2…`)}</Text>
      {rodape}
    </View>
  );
  return (
    <View style={{ gap: espaco.md }}>
      {trabalho?.failed ? <TextoErro vez={trabalho.id}>{trabalho.message || t('O vídeo falhou. As gerações foram devolvidas.', 'The video failed. The generations were returned.', 'El vídeo ha fallado. Se han devuelto las generaciones.')}</TextoErro> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Formato', 'Format', 'Formato')} style={{ flexDirection: 'row', gap: espaco.sm }}>
        <Pilula rotulo={t('Vertical', 'Vertical', 'Vertical')} ativa={formato === '9:16'} onPress={() => setFormato('9:16')} />
        <Pilula rotulo={t('Horizontal', 'Horizontal', 'Horizontal')} ativa={formato === '16:9'} onPress={() => setFormato('16:9')} />
      </View>
      <Campo rotulo={t('O que deve mostrar? (opcional)', 'What should it show? (optional)', '¿Qué debe mostrar? (opcional)')} value={pista} onChangeText={setPista} maxLength={300} />
      <Botao titulo={t(`Criar vídeo · ${v.cost} gerações`, `Create video · ${v.cost} generations`, `Crear vídeo · ${v.cost} generaciones`)} onPress={pedir} aCarregar={aPedir} desativado={bloqueado} />
      {mensagem}{rodape}
    </View>
  );
}
