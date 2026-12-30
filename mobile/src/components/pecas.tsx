import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { Icone, Text } from '@/components/ui';
import { t } from '@/lib/i18n';
import { colors, espaco, raio } from '@/theme';

/** Vídeo com os comandos do sistema (tocar, parar, ecrã inteiro). */
export function Video({ url, proporcao, rotulo, visivel = true, onErro }: { url: string; proporcao: number; rotulo: string; /** Escondido, para: senão o som continuava. */ visivel?: boolean; onErro: () => void }) {
  const leitor = useVideoPlayer(url);
  useEffect(() => { if (!visivel) leitor.pause(); }, [visivel, leitor]);
  useEventListener(leitor, 'statusChange', ({ status }) => { if (status === 'error') onErro(); });
  return <VideoView player={leitor} accessibilityLabel={rotulo} contentFit="contain" style={{ alignSelf: 'center', width: proporcao < 1 ? 220 : '100%', aspectRatio: proporcao, borderRadius: raio.cartao, backgroundColor: '#000000' }} />;
}

export type Folha = { url: string | null; alt: string; estado?: 'pronta' | 'a-fazer' | 'erro' };

/** Uma ou várias imagens: a grande e, em baixo, as miniaturas pela ordem (maqueta 3B). */
export function Folhas({ folhas, atual, onMudar, proporcao, onErro }: { folhas: Folha[]; atual: number; onMudar: (i: number) => void; proporcao: number; onErro?: () => void }) {
  const f = folhas[atual];
  const n = folhas.length;
  if (!f) return null;
  const dizer = (x: Folha) => (x.url ? x.alt : x.estado === 'erro' ? t('Esta imagem não foi feita.', 'This image was not made.', 'Esta imagen no se ha hecho.') : t('A preparar…', 'Preparing…', 'Preparando…'));
  return (
    <View style={{ gap: espaco.md }}>
      <View accessible accessibilityRole="image" accessibilityLabel={[n > 1 ? t(`Imagem ${atual + 1} de ${n}`, `Image ${atual + 1} of ${n}`, `Imagen ${atual + 1} de ${n}`) : '', dizer(f)].filter(Boolean).join('. ')}
        style={{ alignSelf: 'center', width: proporcao < 1 ? 240 : '100%', aspectRatio: proporcao, borderRadius: raio.cartao, overflow: 'hidden', backgroundColor: colors.linha, alignItems: 'center', justifyContent: 'center', gap: espaco.sm }}>
        {f.url ? <Image source={{ uri: f.url }} onError={onErro} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : (<>
          {f.estado === 'erro' ? <Icone nome={{ ios: 'exclamationmark.triangle', android: 'warning' }} cor={colors.textoSecundario} /> : <ActivityIndicator color={colors.marca} />}
          <Text style={{ fontSize: 13, color: colors.textoSecundario, textAlign: 'center', paddingHorizontal: espaco.md }}>{dizer(f)}</Text>
        </>)}
        {n > 1 ? <View style={{ position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 3 }}><Text style={{ color: '#FFFFFF', fontSize: 13 }}>{atual + 1} / {n}</Text></View> : null}
      </View>
      {n > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco.sm, flexGrow: 1, justifyContent: 'center' }}>
          {/* Altura fixa: com minHeight, os 100 % da imagem são os do ecrã inteiro e a miniatura estica até ao fundo (30/12/2026). */}
          {folhas.map((x, i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: i === atual }} accessibilityLabel={t(`Ver a imagem ${i + 1}`, `See image ${i + 1}`, `Ver la imagen ${i + 1}`)} onPress={() => onMudar(i)}
              style={{ height: 58, width: 46, borderRadius: 8, overflow: 'hidden', borderWidth: 2, borderColor: i === atual ? colors.bordaMarca : 'transparent', backgroundColor: colors.linha, alignItems: 'center', justifyContent: 'center' }}>
              {x.url ? <Image source={{ uri: x.url }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{x.estado === 'erro' ? '!' : i + 1}</Text>}
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
