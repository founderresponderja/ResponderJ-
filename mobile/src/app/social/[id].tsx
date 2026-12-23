import * as Clipboard from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { type ComponentRef, useRef, useState } from 'react';
import { captureRef } from 'react-native-view-shot';
import { AccessibilityInfo, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, TextInput, View } from 'react-native';

import { Botao, CabecalhoVoltar, CartaoAvaliacao, Text } from '@/components/ui';
import { API_URL, useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { geracaoEmCache, MAX_CARACTERES, urlAbsoluta, type ImagemGerada, type Rede } from '@/lib/social';
import { colors, espaco, fonte, raio } from '@/theme';
import { useAparencia } from '@/lib/preferencias';

const PROPORCAO: Record<string, number> = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '9:16': 9 / 16 };

// Maqueta B (aprovada a 30/11/2026): 5 textos por rede, copiar, partilhar e imagem (guardar na galeria).
export default function Post() {
  useAparencia();
  const { id } = useLocalSearchParams<{ id: string }>();
  const geracao = geracaoEmCache(Number(id));
  const api = useApi();
  const [rede, setRede] = useState<Rede>(geracao?.drafts[0]?.platform || 'instagram');
  const [textos, setTextos] = useState<Record<string, string>>(() => Object.fromEntries((geracao?.drafts || []).map((d) => [d.platform, d.content])));
  const [imagens, setImagens] = useState<Record<string, ImagemGerada & { local?: string }>>({});
  const [ocupado, setOcupado] = useState<null | 'imagem' | 'partilhar' | 'galeria'>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cartaoRef = useRef<ComponentRef<typeof View>>(null);
  const anunciar = (msg: string) => { setAviso(msg); AccessibilityInfo.announceForAccessibility(msg); };
  const voltar = () => router.back();
  const rotuloVoltar = t('Voltar', 'Back', 'Volver');

  if (!geracao) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.fundo }}>
        <CabecalhoVoltar titulo={t('Post', 'Post', 'Post')} rotuloVoltar={rotuloVoltar} onVoltar={voltar} />
        <View style={{ padding: espaco.lg, gap: espaco.md }}>
          <Text>{t('Abra o post a partir de Redes sociais.', 'Open the post from Social media.', 'Abra el post desde Redes sociales.')}</Text>
          <Botao titulo={rotuloVoltar} variante="contorno" onPress={voltar} />
        </View>
      </View>
    );
  }

  const rascunho = geracao.drafts.find((d) => d.platform === rede) || geracao.drafts[0];
  const texto = textos[rede] ?? '';
  const max = MAX_CARACTERES[rede];
  const passa = texto.length > max;
  const imagem = imagens[rede];

  const copiar = async () => {
    await Clipboard.setStringAsync(texto);
    anunciar(t('Texto copiado.', 'Text copied.', 'Texto copiado.'));
  };

  /** Descarrega a imagem para o telemóvel (uma vez por imagem). */
  const ficheiroLocal = async (img: ImagemGerada & { local?: string }) => {
    if (img.local) return img.local;
    const pasta = new Directory(Paths.cache, 'social');
    if (!pasta.exists) pasta.create({ intermediates: true });
    const destino = new File(pasta, `post-${img.id}.png`);
    if (destino.exists) destino.delete();
    const f = await File.downloadFileAsync(urlAbsoluta(img.imageUrl, API_URL), destino);
    setImagens((m) => ({ ...m, [rede]: { ...img, local: f.uri } }));
    return f.uri;
  };

  /** Cartão da avaliação (RJ-16.1) como imagem PNG no telemóvel. */
  const ficheiroCartao = () => captureRef(cartaoRef, { format: 'png', quality: 1, width: 1080, height: 1080 });

  const partilhar = async () => {
    setOcupado('partilhar'); setAviso(null);
    try {
      if (geracao.cartao && (await Sharing.isAvailableAsync())) {
        await Clipboard.setStringAsync(texto);
        anunciar(t('Texto copiado: cole-o na legenda.', 'Text copied: paste it into the caption.', 'Texto copiado: péguelo en el pie de foto.'));
        await Sharing.shareAsync(await ficheiroCartao(), { mimeType: 'image/png', dialogTitle: rascunho.label });
      } else if (imagem && (await Sharing.isAvailableAsync())) {
        // O Instagram e o Facebook não aceitam texto vindo de outra app: fica copiado para colar na legenda.
        await Clipboard.setStringAsync(texto);
        anunciar(t('Texto copiado: cole-o na legenda.', 'Text copied: paste it into the caption.', 'Texto copiado: péguelo en el pie de foto.'));
        await Sharing.shareAsync(await ficheiroLocal(imagem), { mimeType: 'image/png', dialogTitle: rascunho.label });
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
      anunciar(t('Imagem pronta.', 'Image ready.', 'Imagen lista.'));
    } catch (e) {
      anunciar(textoDoErro(e, t('Não foi possível gerar a imagem.', 'Could not generate the image.', 'No se pudo generar la imagen.')));
    } finally { setOcupado(null); }
  };

  const guardarNaGaleria = async () => {
    if (!imagem && !geracao.cartao) return;
    setOcupado('galeria'); setAviso(null);
    try {
      const perm = await requestPermissionsAsync(true);
      if (!perm.granted) {
        anunciar(t('Sem autorização para guardar fotografias. Pode dá-la nas definições do telemóvel.', 'No permission to save photos. You can allow it in the phone settings.', 'Sin permiso para guardar fotos. Puede darlo en los ajustes del móvil.'));
        return;
      }
      await Asset.create(geracao.cartao ? await ficheiroCartao() : await ficheiroLocal(imagem!));
      anunciar(t('Imagem guardada na galeria.', 'Image saved to the gallery.', 'Imagen guardada en la galería.'));
    } catch (e) {
      anunciar(textoDoErro(e, t('Não foi possível guardar a imagem.', 'Could not save the image.', 'No se pudo guardar la imagen.')));
    } finally { setOcupado(null); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <CabecalhoVoltar titulo={t('Post', 'Post', 'Post')} subtitulo={t('5 textos prontos. Reveja e partilhe.', '5 texts ready. Review and share.', '5 textos listos. Revise y comparta.')} rotuloVoltar={rotuloVoltar} onVoltar={voltar} />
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
        <TextInput
          accessibilityLabel={t(`Texto para ${rascunho.label}`, `Text for ${rascunho.label}`, `Texto para ${rascunho.label}`)}
          multiline
          value={texto}
          onChangeText={(v) => setTextos((m) => ({ ...m, [rede]: v }))}
          style={{ minHeight: 160, textAlignVertical: 'top', backgroundColor: colors.cartao, borderRadius: raio.controlo, borderWidth: 1, borderColor: passa ? colors.perigo : colors.linha, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }}
        />
        <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, textAlign: 'right', color: passa ? colors.perigo : colors.textoSecundario }}>
          {passa ? t(`${texto.length} / ${max}: encurte antes de publicar`, `${texto.length} / ${max}: shorten before posting`, `${texto.length} / ${max}: acorte antes de publicar`) : `${texto.length} / ${max}`}
        </Text>

        <View style={{ flexDirection: 'row', gap: espaco.sm }}>
          <Botao titulo={t('Copiar texto', 'Copy text', 'Copiar texto')} onPress={copiar} style={{ flex: 1 }} />
          <Botao titulo={t('Partilhar…', 'Share…', 'Compartir…')} variante="contorno" onPress={partilhar} aCarregar={ocupado === 'partilhar'} style={{ flex: 1 }} />
        </View>

        {geracao.cartao ? (
          <View style={{ flexDirection: 'row', gap: espaco.md }}>
            <CartaoAvaliacao ref={cartaoRef} largura={150} {...geracao.cartao} />
            <View style={{ flex: 1, gap: espaco.sm }}>
              <Text style={{ fontSize: 12, color: colors.textoSecundario }}>
                {t('Imagem com as estrelas e a frase da avaliação, sem custo.', 'Image with the stars and the review quote, at no cost.', 'Imagen con las estrellas y la frase de la reseña, sin coste.')}
              </Text>
              <Botao titulo={t('Guardar na galeria', 'Save to gallery', 'Guardar en la galería')} variante="contorno" onPress={guardarNaGaleria} aCarregar={ocupado === 'galeria'} />
            </View>
          </View>
        ) : !rascunho.imagePrompt ? null : imagem ? (
          <View style={{ flexDirection: 'row', gap: espaco.md }}>
            <Image
              source={{ uri: imagem.local || urlAbsoluta(imagem.imageUrl, API_URL) }}
              accessibilityLabel={imagem.altText || t('Imagem gerada para o post', 'Image generated for the post', 'Imagen generada para el post')}
              style={{ width: 140, aspectRatio: PROPORCAO[rascunho.aspectRatio] || 1, borderRadius: raio.cartao, backgroundColor: colors.linha }}
              contentFit="cover"
            />
            <View style={{ flex: 1, gap: espaco.sm }}>
              <Text style={{ fontSize: 12, color: colors.textoSecundario }}>
                {t(`Imagem ${rascunho.aspectRatio} · com texto alternativo`, `Image ${rascunho.aspectRatio} · with alt text`, `Imagen ${rascunho.aspectRatio} · con texto alternativo`)}
              </Text>
              <Botao titulo={t('Guardar na galeria', 'Save to gallery', 'Guardar en la galería')} variante="contorno" onPress={guardarNaGaleria} aCarregar={ocupado === 'galeria'} />
              <Botao titulo={t('Outra imagem · 1 geração', 'Another image · 1 generation', 'Otra imagen · 1 generación')} variante="contorno" onPress={gerarImagem} aCarregar={ocupado === 'imagem'} />
            </View>
          </View>
        ) : (
          <Botao titulo={t('Criar imagem · 1 geração', 'Create image · 1 generation', 'Crear imagen · 1 generación')} variante="contorno" onPress={gerarImagem} aCarregar={ocupado === 'imagem'} />
        )}
        {rascunho.imageDescription && !imagem ? (
          <Text style={{ fontSize: 12, color: colors.textoSecundario }}>{t('Imagem proposta', 'Proposed image', 'Imagen propuesta')}: {rascunho.imageDescription}</Text>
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
