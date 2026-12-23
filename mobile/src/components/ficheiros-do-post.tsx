import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Folhas, Video } from '@/components/pecas';
import { Botao, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { especieDe, FOTO_NA_REDE, LIMITES, proporcao } from '@/lib/social-media';
import { falhouLogo, type FicheiroDoPost, type Pecas, type Rede } from '@/lib/social';
import { useErro } from '@/lib/use-erro';
import { colors, espaco } from '@/theme';

/** As fotografias (no formato da rede) ou o vídeo que a pessoa enviou, já na publicação. */
export function FicheirosDoPost({ ficheiros, rede, descricao, onPecas }: { ficheiros: FicheiroDoPost[]; rede: Rede; descricao?: string; onPecas: (p: Pecas) => void }) {
  const api = useApi();
  const [urls, setUrls] = useState<(string | null)[]>(() => ficheiros.map((f) => f.local ?? null));
  const [atual, setAtual] = useState(0);
  const [erro, setErro, vez] = useErro();
  const lerUrl = useCallback(async (nome: string) => (await api<{ url: string }>(`/social/media/url?objectName=${encodeURIComponent(nome)}`)).url, [api]);

  const ler = useCallback(async (semLocal = false) => {
    setErro(null);
    try { setUrls(await Promise.all(ficheiros.map((f) => (semLocal ? undefined : f.local) ?? lerUrl(f.objectName)))); }
    catch (e) { setErro(textoDoErro(e, t('Não foi possível abrir os ficheiros.', 'Could not open the files.', 'No se pudieron abrir los archivos.'))); }
  }, [ficheiros, lerUrl, setErro]);
  useEffect(() => { ler(); }, [ler]);
  // O endereço dura 15 minutos: se um ficheiro deixar de abrir, pedem-se outros. Se os novos falharem logo, já foi apagado.
  const renovadoEm = useRef(0);
  const naoAbriu = () => {
    if (!falhouLogo(renovadoEm.current)) { renovadoEm.current = Date.now(); ler(true); return; }
    setErro(t(`Estes ficheiros já não estão disponíveis: são apagados ao fim de ${LIMITES.dias} dias.`, `These files are no longer available: they are deleted after ${LIMITES.dias} days.`, `Estos archivos ya no están disponibles: se borran a los ${LIMITES.dias} días.`));
  };

  const video = especieDe(ficheiros[0].type) === 'video';
  const formato = FOTO_NA_REDE[rede];
  const prontos = urls.every((u) => u);
  useEffect(() => {
    if (!prontos) return;
    onPecas({
      atual,
      lista: ficheiros.map((f, i) => ({
        chave: `${f.objectName}-${video ? 'inteiro' : formato}`, url: urls[i]!, video, cortar: video ? undefined : formato,
        renovar: urls[i] === f.local ? undefined : () => lerUrl(f.objectName),
      })),
    });
  }, [atual, ficheiros, formato, lerUrl, onPecas, prontos, urls, video]);

  if (erro) return <View style={{ gap: espaco.md }}><TextoErro vez={vez}>{erro}</TextoErro><Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={() => ler()} /></View>;
  if (!prontos) return <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar', 'Loading', 'Cargando')} />;
  const nota = video
    ? t('O seu vídeo segue inteiro, sem cortes.', 'Your video goes as it is, uncut.', 'Su vídeo va entero, sin cortes.')
    : t(`Fotografias no formato desta rede (${formato}), cortadas ao centro.`, `Photos in this network's format (${formato}), cropped to the centre.`, `Fotos en el formato de esta red (${formato}), recortadas al centro.`);
  return (
    <View style={{ gap: espaco.sm }}>
      {video ? <Video key={urls[0]} onErro={naoAbriu} url={urls[0]!} proporcao={9 / 16} rotulo={descricao || t('O seu vídeo', 'Your video', 'Su vídeo')} />
        : <Folhas onErro={naoAbriu} proporcao={proporcao(formato)} atual={atual} onMudar={setAtual} folhas={urls.map((u, i) => ({ url: u, alt: (ficheiros.length === 1 && descricao) || t(`A sua fotografia ${i + 1}`, `Your photo ${i + 1}`, `Su foto ${i + 1}`) }))} />}
      <Text style={{ fontSize: 13, textAlign: 'center', color: colors.textoSecundario }}>{nota} {t(`No Responder Já ficam ${LIMITES.dias} dias.`, `They stay in Responder Já for ${LIMITES.dias} days.`, `En Responder Já quedan ${LIMITES.dias} días.`)}</Text>
    </View>
  );
}
