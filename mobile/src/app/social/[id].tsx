import * as Clipboard from 'expo-clipboard';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { captureRef } from 'react-native-view-shot';
import { AccessibilityInfo, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, TextInput, View } from 'react-native';

import { Carrossel } from '@/components/carrossel';
import { FicheirosDoPost } from '@/components/ficheiros-do-post';
import { Folhas } from '@/components/pecas';
import { Botao, CabecalhoVoltar, CartaoAvaliacao, Segmentos, Text } from '@/components/ui';
import { VideoIA } from '@/components/video-ia';
import { API_URL, useApi } from '@/lib/api';
import { epocaAtual } from '@/lib/epoca-conta';
import { textoDoErro } from '@/lib/errors';
import { cortar, descarregar } from '@/lib/ficheiros';
import { t } from '@/lib/i18n';
import { comAvisoDeDeslizar, geracaoEmCache, guardarGeracao, MAX_CARACTERES, modosDe, SEM_PECAS, urlAbsoluta, type ImagemGerada, type Modo, type Peca, type Pecas, type Rede, type Uso } from '@/lib/social';
import { proporcao } from '@/lib/social-media';
import { colors, espaco, fonte, raio } from '@/theme';
import { useAparencia } from '@/lib/preferencias';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('publicacao');

// Maquetas B (30/11/2026), 3B e 3C (23/12/2026): os textos de cada rede com a imagem, o carrossel ou o vídeo; copiar, partilhar e guardar.
export default function Post() {
  useAparencia();
  const { id } = useLocalSearchParams<{ id: string }>();
  const geracao = geracaoEmCache(Number(id));
  const api = useApi();
  const [rede, setRede] = useState<Rede>(geracao?.drafts[0]?.platform || 'instagram');
  const [textos, setTextos] = useState<Record<string, string>>(() => Object.fromEntries((geracao?.drafts || []).map((d) => [d.platform, d.content])));
  const [imagens, setImagens] = useState<Record<string, ImagemGerada>>({});
  const [ocupado, setOcupado] = useState<null | 'imagem' | 'partilhar' | 'galeria'>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [uso, setUso] = useState<Uso | null>(null);
  const [pedido, setPedido] = useState<Modo>(geracao?.carouselId ? 'carrossel' : 'imagem');
  const [abertos, setAbertos] = useState<string[]>([]);
  const [pecas, setPecas] = useState<Pecas>(SEM_PECAS);
  // A conta com que se abriu.
  const desde = useRef(epocaAtual());
  // Ficheiros já descarregados ou cortados.
  const feitos = useRef(new Map<string, string>());

  const lerUso = useCallback(() => { api<Uso>('/social/usage').then(setUso).catch(() => { /* sem contadores: fica só a imagem */ }); }, [api]);
  const comModos = !!geracao && !geracao.cartao && !geracao.media?.length;
  useEffect(() => { if (comModos) lerUso(); }, [comModos, lerUso]);

  const modos = geracao ? modosDe(geracao, rede, uso) : [];
  const modo: Modo = modos.includes(pedido) ? pedido : 'imagem';
  const imagem = imagens[rede];
  // O carrossel e o vídeo continuam a trabalhar quando se muda de rede ou de vista: ficam escondidos, e não desmontados.
  const painel = modo === 'imagem' ? null : `${modo}:${rede}`;
  useEffect(() => { if (painel) setAbertos((l) => (l.includes(painel) ? l : [...l, painel])); }, [painel]);
  useEffect(() => {
    if (!comModos || painel) return;
    setPecas(imagem ? { lista: [{ chave: `imagem-${imagem.id}`, url: urlAbsoluta(imagem.imageUrl, API_URL) }], atual: 0 } : SEM_PECAS);
  }, [comModos, painel, imagem]);

  const cartaoRef = useRef<ComponentRef<typeof View>>(null);
  const anunciar = (msg: string) => { setAviso(msg); AccessibilityInfo.announceForAccessibility(msg); };
  const voltar = () => router.back();
  const rotuloVoltar = t('Voltar', 'Back', 'Volver');

  if (!geracao) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.fundo }}>
        <CabecalhoVoltar titulo={t('Publicação', 'Post', 'Publicación')} rotuloVoltar={rotuloVoltar} onVoltar={voltar} />
        <View style={{ padding: espaco.lg, gap: espaco.md }}>
          <Text>{t('Abra a publicação a partir de Redes sociais.', 'Open the post from Social media.', 'Abra la publicación desde Redes sociales.')}</Text>
          <Botao titulo={rotuloVoltar} variante="contorno" onPress={voltar} />
        </View>
      </View>
    );
  }

  const rascunho = geracao.drafts.find((d) => d.platform === rede) || geracao.drafts[0];
  const texto = textos[rede] ?? '';
  const max = MAX_CARACTERES[rede];
  const passa = texto.length > max;

  const copiar = async () => {
    await Clipboard.setStringAsync(texto);
    anunciar(t('Texto copiado.', 'Text copied.', 'Texto copiado.'));
  };

  /** O ficheiro no telemóvel, pronto a sair: descarregado e, nas fotografias da pessoa, cortado para a rede. Uma vez cada. */
  const ficheiroDe = async (p: Peca): Promise<string> => {
    const feito = feitos.current.get(p.chave);
    if (feito) return feito;
    const extensao = /\.(png|mov)\b/.exec(p.chave)?.[1] ?? (p.video ? 'mp4' : p.cortar ? 'jpg' : 'png');
    const nome = `${p.chave.replace(/[^a-zA-Z0-9]+/g, '-')}.${extensao}`;
    let uri = p.url;
    if (!uri.startsWith('file:')) uri = await descarregar(p.renovar ? await p.renovar() : p.url, nome);
    if (p.cortar) uri = await cortar(uri, p.cortar);
    feitos.current.set(p.chave, uri);
    return uri;
  };

  /** Cartão da avaliação (RJ-16.1) como imagem PNG no telemóvel. */
  const ficheiroCartao = () => captureRef(cartaoRef, { format: 'png', quality: 1, width: 1080, height: 1080 });
  const aVista = pecas.lista[pecas.atual];
  const quantas = geracao.cartao ? 1 : pecas.lista.length;
  const semImagem = pecas.lista.length > 0 && !aVista;

  const partilhar = async () => {
    setOcupado('partilhar'); setAviso(null);
    try {
      if (quantas && (await Sharing.isAvailableAsync())) {
        const uri = geracao.cartao ? await ficheiroCartao() : await ficheiroDe(aVista!);
        // O Instagram e o Facebook não aceitam texto vindo de outra app: fica copiado para colar na legenda.
        await Clipboard.setStringAsync(texto);
        anunciar(quantas > 1
          ? t('Texto copiado. Segue a imagem que está à vista; para publicar todas, guarde-as na galeria.', 'Text copied. The image you see is shared; to post them all, save them to the gallery.', 'Texto copiado. Se comparte la imagen que está a la vista; para publicarlas todas, guárdelas en la galería.')
          : t('Texto copiado: cole-o na legenda.', 'Text copied: paste it into the caption.', 'Texto copiado: péguelo en el pie de foto.'));
        await Sharing.shareAsync(uri, { mimeType: aVista?.video ? (/\.mov$/i.test(uri) ? 'video/quicktime' : 'video/mp4') : /\.jpe?g$/i.test(uri) ? 'image/jpeg' : 'image/png', dialogTitle: rascunho.label });
      } else {
        await Share.share({ message: texto });
      }
    } catch (e) {
      anunciar(textoDoErro(e, t('Não foi possível partilhar.', 'Could not share.', 'No se pudo compartir.')));
    } finally { setOcupado(null); }
  };

  const gerarImagem = async () => {
    setOcupado('imagem'); setAviso(null);
    AccessibilityInfo.announceForAccessibility(t('A criar a imagem.', 'Creating the image.', 'Creando la imagen.'));
    try {
      const r = await api<ImagemGerada>('/social/image', {
        method: 'POST',
        body: JSON.stringify({ prompt: rascunho.imagePrompt, aspectRatio: rascunho.aspectRatio, language: geracao.language, network: rascunho.label }),
      });
      setImagens((m) => ({ ...m, [rede]: r }));
      lerUso();
      anunciar(t('Imagem pronta.', 'Image ready.', 'Imagen lista.'));
    } catch (e) {
      anunciar(textoDoErro(e, t('Não foi possível gerar a imagem.', 'Could not generate the image.', 'No se pudo generar la imagen.')));
    } finally { setOcupado(null); }
  };

  const guardarNaGaleria = async () => {
    setOcupado('galeria'); setAviso(null);
    let guardadas = 0;
    try {
      const perm = await requestPermissionsAsync(true);
      if (!perm.granted) return anunciar(t('Sem autorização para guardar na galeria. Pode dá-la nas definições do telemóvel.', 'No permission to save to the gallery. You can allow it in the phone settings.', 'Sin permiso para guardar en la galería. Puede darlo en los ajustes del móvil.'));
      if (geracao.cartao) { await Asset.create(await ficheiroCartao()); guardadas = 1; }
      else for (const p of pecas.lista) { await Asset.create(await ficheiroDe(p)); guardadas++; } // uma a uma, para ficarem pela ordem
      anunciar(pecas.lista[0]?.video ? t('Vídeo guardado na galeria.', 'Video saved to the gallery.', 'Vídeo guardado en la galería.')
        : guardadas > 1 ? t(`${guardadas} imagens guardadas na galeria, pela ordem.`, `${guardadas} images saved to the gallery, in order.`, `${guardadas} imágenes guardadas en la galería, por orden.`)
        : t('Imagem guardada na galeria.', 'Image saved to the gallery.', 'Imagen guardada en la galería.'));
    } catch (e) {
      anunciar(guardadas
        ? t(`Só ficaram guardadas ${guardadas} de ${quantas}. Tente outra vez.`, `Only ${guardadas} of ${quantas} were saved. Try again.`, `Solo se guardaron ${guardadas} de ${quantas}. Inténtelo de nuevo.`)
        : textoDoErro(e, t('Não foi possível guardar.', 'Could not save.', 'No se pudo guardar.')));
    } finally { setOcupado(null); }
  };

  const carrosselCriado = (carrossel: number) => {
    guardarGeracao({ ...geracao, carouselId: carrossel }, desde.current);
    setTextos((m) => ({ ...m, instagram: comAvisoDeDeslizar(m.instagram ?? '', geracao.language) }));
  };
  const nomes: Record<Modo, string> = { imagem: t('Imagem', 'Image', 'Imagen'), carrossel: t('Carrossel', 'Carousel', 'Carrusel'), video: t('Vídeo', 'Video', 'Vídeo') };
  const n = geracao.drafts.length;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <CabecalhoVoltar titulo={t('Publicação', 'Post', 'Publicación')} subtitulo={n === 1 ? t('1 texto pronto. Reveja e partilhe.', '1 text ready. Review and share.', '1 texto listo. Revise y comparta.') : t(`${n} textos prontos. Reveja e partilhe.`, `${n} texts ready. Review and share.`, `${n} textos listos. Revise y comparta.`)} rotuloVoltar={rotuloVoltar} onVoltar={voltar} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{ flexGrow: 0, borderBottomWidth: 1, borderColor: colors.linha }} contentContainerStyle={{ paddingHorizontal: espaco.lg }}>
        {geracao.drafts.map((d) => {
          const ativa = d.platform === rede;
          return (
            <Pressable key={d.platform} accessibilityRole="tab" accessibilityState={{ selected: ativa }} onPress={() => { setRede(d.platform); setAviso(null); }}
              style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderBottomWidth: 2, borderColor: ativa ? colors.marca : 'transparent' }}>
              <Text style={{ fontSize: 14, color: ativa ? colors.marca : colors.textoSecundario }}>{d.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }} keyboardShouldPersistTaps="handled">
        {modos.length > 1 ? <Segmentos atual={modo} onMudar={(m) => { setPedido(m); setAviso(null); }} opcoes={modos.map((m) => [m, nomes[m]] as const)} /> : null}
        {geracao.cartao ? (
          <View style={{ alignItems: 'center', gap: espaco.sm }}>
            <CartaoAvaliacao ref={cartaoRef} {...geracao.cartao} />
            <Text style={{ fontSize: 13, textAlign: 'center', color: colors.textoSecundario }}>
              {t('Imagem com as estrelas e a frase da avaliação, sem custo.', 'Image with the stars and the review quote, at no cost.', 'Imagen con las estrellas y la frase de la reseña, sin coste.')}
            </Text>
          </View>
        ) : null}
        {geracao.media?.length ? <FicheirosDoPost ficheiros={geracao.media} rede={rede} descricao={geracao.mediaDescription} onPecas={setPecas} /> : null}
        {comModos && uso ? [...new Set([...abertos, ...(painel ? [painel] : [])])].map((chave) => {
          const [qual, daRede] = chave.split(':') as [Modo, Rede];
          const visivel = chave === painel;
          const props = { geracao, uso, visivel, legenda: textos[daRede] ?? '', onGastou: lerUso, onPecas: setPecas };
          return (
            <View key={chave} style={{ display: visivel ? 'flex' : 'none' }}>
              {qual === 'carrossel' ? <Carrossel {...props} onCriado={carrosselCriado} /> : <VideoIA {...props} rede={daRede} />}
            </View>
          );
        }) : null}
        {comModos && modo === 'imagem' && rascunho.imagePrompt ? (<>
          {imagem ? <Folhas proporcao={proporcao(rascunho.aspectRatio)} atual={0} onMudar={() => {}} folhas={[{ url: urlAbsoluta(imagem.imageUrl, API_URL), alt: imagem.altText || t('Imagem gerada para a publicação', 'Image generated for the post', 'Imagen generada para la publicación') }]} />
            : rascunho.imageDescription ? <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Imagem proposta', 'Proposed image', 'Imagen propuesta')}: {rascunho.imageDescription}</Text> : null}
          <Botao titulo={imagem ? t('Outra imagem · 1 geração', 'Another image · 1 generation', 'Otra imagen · 1 generación') : t('Criar imagem · 1 geração', 'Create image · 1 generation', 'Crear imagen · 1 generación')} variante="contorno" onPress={gerarImagem} aCarregar={ocupado === 'imagem'} />
        </>) : null}

        <TextInput
          accessibilityLabel={t(`Texto para ${rascunho.label}`, `Text for ${rascunho.label}`, `Texto para ${rascunho.label}`)}
          multiline
          value={texto}
          onChangeText={(v) => setTextos((m) => ({ ...m, [rede]: v }))}
          style={{ minHeight: 130, textAlignVertical: 'top', backgroundColor: colors.cartao, borderRadius: raio.controlo, borderWidth: 1, borderColor: passa ? colors.perigo : colors.linha, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }}
        />
        <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, textAlign: 'right', color: passa ? colors.perigo : colors.textoSecundario }}>
          {passa ? t(`${texto.length} / ${max}: encurte antes de publicar`, `${texto.length} / ${max}: shorten before posting`, `${texto.length} / ${max}: acorte antes de publicar`) : `${texto.length} / ${max}`}
        </Text>

        <View style={{ flexDirection: 'row', gap: espaco.sm }}>
          <Botao titulo={t('Copiar texto', 'Copy text', 'Copiar texto')} icone={{ ios: 'doc.on.doc', android: 'content_copy' }} onPress={copiar} style={{ flex: 1 }} />
          <Botao titulo={t('Partilhar…', 'Share…', 'Compartir…')} variante="contorno" icone={{ ios: 'square.and.arrow.up', android: 'share' }} onPress={partilhar} aCarregar={ocupado === 'partilhar'} desativado={semImagem} style={{ flex: 1 }} />
        </View>

        {quantas ? (
          <Botao icone={{ ios: 'square.and.arrow.down', android: 'download' }} variante="contorno" onPress={guardarNaGaleria} aCarregar={ocupado === 'galeria'}
            titulo={quantas > 1 ? t(`Guardar as ${quantas} na galeria`, `Save all ${quantas} to the gallery`, `Guardar las ${quantas} en la galería`) : t('Guardar na galeria', 'Save to gallery', 'Guardar en la galería')} />
        ) : null}

        {aviso ? <Text accessibilityLiveRegion="polite" style={{ color: colors.marca }}>{aviso}</Text> : null}
        <Text style={{ fontSize: 12, color: colors.textoSecundario }}>
          {t('«Partilhar…» abre o Instagram, o Facebook ou outra app do telemóvel com a imagem; o texto fica copiado para colar. Publicar direto nas redes chega depois da aprovação de cada rede.',
            '«Share…» opens Instagram, Facebook or another app on your phone with the image; the text is copied so you can paste it. Posting directly comes after each network approves the app.',
            '«Compartir…» abre Instagram, Facebook u otra app del móvil con la imagen; el texto queda copiado para pegarlo. Publicar directamente llegará cuando cada red apruebe la app.')}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
