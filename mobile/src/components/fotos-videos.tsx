import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { Botao, Icone, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { criarEnvio, prepararFoto, tamanho } from '@/lib/ficheiros';
import { t } from '@/lib/i18n';
import { erroDoConjunto, erroDoFicheiro, especieDe, LIMITES, tipoDe, type Especie } from '@/lib/social-media';
import type { FicheiroDoPost } from '@/lib/social';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, raio } from '@/theme';

type Item = { id: number; nome: string; especie: Especie; uri: string; estado: 'a-enviar' | 'pronto' | 'erro'; progresso: number; ficheiro?: FicheiroDoPost };
let proximo = 1;
/** Para um envio que a própria pessoa cancelou: não é um erro a mostrar. */
class Cancelado extends Error {}

/** Os ficheiros de uma publicação: escolher, enviar logo (um de cada vez) e retirar. */
export function useFotosVideos() {
  const api = useApi();
  const [itens, setItens] = useState<Item[]>([]);
  const [erro, setErro, vez] = useErro();
  // Os que ainda interessam: nem retirados, nem de um ecrã já fechado.
  const vivos = useRef(new Set<number>());
  const envios = useRef(new Map<number, { cancel: () => void }>());
  const fila = useRef<Promise<void>>(Promise.resolve());
  const mudar = useCallback((id: number, m: Partial<Item>) => setItens((l) => l.map((x) => (x.id === id ? { ...x, ...m } : x))), []);

  const largar = useCallback((id: number) => { vivos.current.delete(id); envios.current.get(id)?.cancel(); envios.current.delete(id); }, []);
  useEffect(() => { const v = vivos.current; return () => { for (const id of [...v]) largar(id); }; }, [largar]);
  const retirar = useCallback((id: number) => { largar(id); setItens((l) => l.filter((x) => x.id !== id)); setErro(null); }, [largar, setErro]);
  const limpar = useCallback(() => { for (const id of [...vivos.current]) largar(id); setItens([]); setErro(null); }, [largar, setErro]);

  const enviar = useCallback(async (item: Item, tipoInicial: string, segundos?: number) => {
    const seguir = () => { if (!vivos.current.has(item.id)) throw new Cancelado(); };
    try {
      seguir();
      const pronto = item.especie === 'foto' ? await prepararFoto(item.uri, tipoInicial) : { uri: item.uri, type: tipoInicial, bytes: tamanho(item.uri) };
      const problema = erroDoFicheiro({ especie: item.especie, bytes: pronto.bytes, segundos });
      if (problema) { mudar(item.id, { estado: 'erro' }); setErro(problema); return; }
      seguir();
      const extensao = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/quicktime': 'mov' }[pronto.type] ?? 'mp4';
      const nome = `${item.nome.replace(/\.[^.]*$/, '')}.${extensao}`;
      const s = await api<{ uploadUrl: string; objectName: string; type: string }>('/social/media/upload-url', { method: 'POST', body: JSON.stringify({ name: nome, type: pronto.type, size: pronto.bytes, durationSec: segundos }) });
      seguir();
      const envio = criarEnvio(pronto.uri, s.uploadUrl, s.type, (p) => mudar(item.id, { progresso: p }));
      envios.current.set(item.id, envio);
      const { status } = await envio.uploadAsync();
      envios.current.delete(item.id);
      seguir();
      if (status < 200 || status > 299) throw new Error(`envio: ${status}`);
      mudar(item.id, { estado: 'pronto', progresso: 1, ficheiro: { objectName: s.objectName, type: s.type, name: nome, local: pronto.uri } });
    } catch (e) {
      envios.current.delete(item.id);
      if (!vivos.current.has(item.id)) return;
      mudar(item.id, { estado: 'erro' });
      setErro(textoDoErro(e, t('Um ficheiro não foi enviado. Retire-o e tente outra vez.', 'A file was not sent. Remove it and try again.', 'Un archivo no se ha enviado. Quítelo e inténtelo de nuevo.')));
    }
  }, [api, mudar, setErro]);

  const juntar = useCallback((escolhidos: ImagePicker.ImagePickerAsset[]) => {
    setErro(null);
    const novos = escolhidos.map((a) => {
      const nome = a.fileName || a.uri.split('/').pop() || 'ficheiro';
      return { a, nome, tipo: tipoDe(nome, a.mimeType) };
    });
    const problema = erroDoConjunto([...itens.map((x) => (x.especie === 'video' ? 'video/mp4' : 'image/jpeg')), ...novos.map((n) => n.tipo)]);
    if (problema) return setErro(problema);
    for (const { a, nome, tipo } of novos) {
      const item: Item = { id: proximo++, nome, especie: especieDe(tipo!), uri: a.uri, estado: 'a-enviar', progresso: 0 };
      vivos.current.add(item.id);
      setItens((l) => [...l, item]);
      fila.current = fila.current.then(() => enviar(item, tipo!, a.duration ? a.duration / 1000 : undefined));
    }
  }, [enviar, itens, setErro]);

  return {
    itens, erro, vez, setErro, juntar, retirar, limpar,
    aEnviar: itens.some((x) => x.estado === 'a-enviar'), comErro: itens.some((x) => x.estado === 'erro'),
    ficheiros: itens.flatMap((x) => (x.ficheiro ? [x.ficheiro] : [])),
  };
}

// Maqueta 3A (aprovada a 23/12/2026): galeria ou câmara. A galeria é a janela do próprio sistema: a app só recebe o que a pessoa escolher.
export function ZonaFotosVideos({ fotos, desativada }: { fotos: ReturnType<typeof useFotosVideos>; desativada: boolean }) {
  const { itens, erro, vez, setErro, juntar, retirar } = fotos;
  const falhou = () => setErro(t('Não foi possível abrir. Tente outra vez.', 'Could not open it. Try again.', 'No se pudo abrir. Inténtelo de nuevo.'));

  const galeria = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: LIMITES.fotos, orderedSelection: true, quality: 1, exif: false, videoExportPreset: ImagePicker.VideoExportPreset.H264_1920x1080 });
      if (!r.canceled) juntar(r.assets);
    } catch { falhou(); }
  };
  const camara = async (qual: 'images' | 'videos') => {
    try {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) return setErro(t('Sem autorização para usar a câmara. Pode dá-la nas definições do telemóvel.', 'No permission to use the camera. You can allow it in the phone settings.', 'Sin permiso para usar la cámara. Puede darlo en los ajustes del móvil.'));
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: [qual], quality: 1, exif: false, videoMaxDuration: LIMITES.videoSegundos });
      if (!r.canceled) juntar(r.assets);
    } catch { falhou(); }
  };
  const abrirCamara = () => Alert.alert(t('Câmara', 'Camera', 'Cámara'), undefined, [
    { text: t('Tirar fotografia', 'Take photo', 'Hacer foto'), onPress: () => camara('images') },
    { text: t('Gravar vídeo', 'Record video', 'Grabar vídeo'), onPress: () => camara('videos') },
    { text: t('Cancelar', 'Cancel', 'Cancelar'), style: 'cancel' },
  ], { cancelable: true });

  return (
    <View style={{ gap: espaco.sm }}>
      <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t(`Fotos e vídeos (opcional · até ${LIMITES.fotos} fotos ou 1 vídeo)`, `Photos and videos (optional · up to ${LIMITES.fotos} photos or 1 video)`, `Fotos y vídeos (opcional · hasta ${LIMITES.fotos} fotos o 1 vídeo)`)}</Text>
      <View style={{ gap: espaco.md, padding: espaco.md, borderRadius: raio.cartao, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.bordaMarca }}>
        <View style={{ flexDirection: 'row', gap: espaco.sm }}>
          <Botao titulo={t('Galeria', 'Gallery', 'Galería')} icone={{ ios: 'photo.on.rectangle', android: 'photo_library' }} onPress={galeria} desativado={desativada} style={{ flex: 1 }} />
          <Botao titulo={t('Câmara', 'Camera', 'Cámara')} variante="contorno" icone={{ ios: 'camera', android: 'photo_camera' }} onPress={abrirCamara} desativado={desativada} style={{ flex: 1 }} />
        </View>
        {itens.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
            {itens.map((x, i) => <Miniatura key={x.id} item={x} numero={i + 1} onRetirar={desativada ? undefined : () => retirar(x.id)} />)}
          </View>
        ) : null}
      </View>
      {erro ? <TextoErro vez={vez}>{erro}</TextoErro> : null}
    </View>
  );
}

function Miniatura({ item, numero, onRetirar }: { item: Item; numero: number; onRetirar?: () => void }) {
  const nome = item.especie === 'video' ? t('Vídeo', 'Video', 'Vídeo') : t(`Fotografia ${numero}`, `Photo ${numero}`, `Foto ${numero}`);
  const pc = Math.round(item.progresso * 100);
  const estado = item.estado === 'a-enviar' ? t(`a enviar, ${pc} %`, `sending, ${pc}%`, `enviando, ${pc} %`) : item.estado === 'erro' ? t('não foi enviada', 'not sent', 'no enviada') : t('enviada', 'sent', 'enviada');
  return (
    <View style={{ width: 88, height: 88, borderRadius: raio.controlo, overflow: 'hidden', backgroundColor: colors.linha, borderWidth: item.estado === 'erro' ? 2 : 0, borderColor: colors.perigo }}>
      <View accessible accessibilityLabel={`${nome}: ${estado}`} style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
        {item.especie === 'foto' ? <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Icone nome={{ ios: 'film', android: 'movie' }} cor={colors.textoSecundario} tamanho={32} />}
        {item.estado === 'pronto' ? null : (
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,45,49,0.6)' }}>
            {item.estado === 'erro' ? <Icone nome={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }} cor="#FFFFFF" /> : <Text style={{ color: '#FFFFFF' }}>{pc} %</Text>}
          </View>
        )}
      </View>
      {onRetirar ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t(`Retirar: ${nome}`, `Remove: ${nome}`, `Quitar: ${nome}`)} onPress={onRetirar} style={{ position: 'absolute', top: 0, right: 0, minHeight: 44, width: 44, alignItems: 'flex-end', padding: 4 }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' }}><Icone nome={{ ios: 'xmark', android: 'close' }} cor="#FFFFFF" tamanho={16} /></View>
        </Pressable>
      ) : null}
    </View>
  );
}
