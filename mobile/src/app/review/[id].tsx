import { useAuth } from '@clerk/expo';
import * as Clipboard from 'expo-clipboard';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { AccessibilityInfo, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Botao, Cartao, Text } from '@/components/ui';
import { useApi } from '@/lib/api';
import {
  atualizarItem, dataCurta, estadoDe, estrelas, itemEmCache, modoPublicacao, nomePlataforma, ROTULO_ESTADO, urlAssistido,
  type InboxItem,
} from '@/lib/inbox';
import { colors, espaco, fonte, raio } from '@/theme';

type Resposta = { id: number; responseText?: string; generatedResponse?: string; approvalStatus?: string; attemptsCount?: number };

// Maqueta 3 (aprovada a 25/11/2026): gerar a resposta com IA, editar, aprovar e publicar;
// TripAdvisor, Booking e avaliações manuais em modo assistido (copiar, abrir a plataforma, «Já publiquei»).
export default function Avaliacao() {
  const { isLoaded, isSignedIn } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState<InboxItem | undefined>(() => itemEmCache(Number(id)));
  const [texto, setTexto] = useState(item?.response_text || '');
  const [ocupado, setOcupado] = useState<null | 'gerar' | 'refazer' | 'aprovar' | 'publicar'>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (isLoaded && !isSignedIn) return <Redirect href="/sign-in" />;

  const mudar = (patch: Partial<InboxItem>) => {
    if (!item) return;
    atualizarItem(item.id, patch);
    setItem({ ...item, ...patch });
  };
  const anunciar = (msg: string) => { setAviso(msg); AccessibilityInfo.announceForAccessibility(msg); };
  const falhou = (e: unknown, msg: string) => anunciar(e instanceof Error && e.message ? e.message : msg);

  if (!item) {
    return (
      <Ecra topo={insets.top} titulo="Avaliação">
        <Text>Abra a avaliação a partir da Caixa de entrada.</Text>
        <Botao titulo="Voltar" variante="contorno" onPress={() => router.back()} />
      </Ecra>
    );
  }

  const estado = estadoDe(item);
  const modo = modoPublicacao(item.platform, item.external_id);
  const e = estrelas(item.rating);
  const editavel = estado === 'rascunho';

  const gerar = async () => {
    setOcupado('gerar'); setAviso(null);
    try {
      const r = await api<Resposta>('/generate-response', {
        method: 'POST',
        body: JSON.stringify({
          platform: item.platform, originalMessage: item.review_text || '', tone: 'Profissional', language: null,
          customerName: item.author_name || 'Cliente', reviewId: item.id,
        }),
      });
      const t = r.responseText || r.generatedResponse || '';
      setTexto(t);
      mudar({ response_id: r.id, response_text: t, approval_status: r.approvalStatus || 'pending', attempts_count: r.attemptsCount ?? 1 });
      anunciar('Resposta gerada. Reveja o texto antes de aprovar.');
    } catch (err) { falhou(err, 'Não foi possível gerar a resposta.'); } finally { setOcupado(null); }
  };

  const refazer = async () => {
    if (!item.response_id) return;
    setOcupado('refazer'); setAviso(null);
    try {
      const r = await api<Resposta>(`/responses/${item.response_id}/regenerate`, { method: 'POST' });
      const t = r.responseText || '';
      setTexto(t);
      mudar({ response_text: t, attempts_count: r.attemptsCount ?? item.attempts_count });
      anunciar('Nova versão da resposta.');
    } catch (err) { falhou(err, 'Não foi possível refazer a resposta.'); } finally { setOcupado(null); }
  };

  const aprovar = () => {
    if (!item.response_id || !texto.trim()) return;
    Alert.alert('Aprovar a resposta?', 'Gasta 1 resposta do seu plano.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Aprovar',
        onPress: async () => {
          setOcupado('aprovar'); setAviso(null);
          try {
            const r = await api<Resposta>(`/responses/${item.response_id}/accept`, { method: 'POST', body: JSON.stringify({ responseText: texto.trim() }) });
            mudar({ approval_status: r.approvalStatus || 'approved', response_text: texto.trim() });
            anunciar(modo === 'assisted' ? 'Aprovada. Copie a resposta e publique-a na plataforma.' : 'Aprovada. Pode publicar.');
          } catch (err) { falhou(err, 'Não foi possível aprovar.'); } finally { setOcupado(null); }
        },
      },
    ]);
  };

  const publicar = async (manual: boolean) => {
    if (!item.response_id) return;
    setOcupado('publicar'); setAviso(null);
    try {
      await api(`/inbox/${item.id}/publish`, { method: 'POST', body: JSON.stringify({ responseId: item.response_id, ...(manual ? { manual: true } : {}) }) });
      mudar({ is_published: true });
      anunciar(manual ? 'Marcada como publicada.' : `Publicada no ${nomePlataforma(item.platform)}.`);
    } catch (err) { falhou(err, 'Não foi possível publicar.'); } finally { setOcupado(null); }
  };

  const copiarEAbrir = async () => {
    await Clipboard.setStringAsync(item.response_text || texto);
    anunciar('Resposta copiada. Cole-a na plataforma e volte para marcar como publicada.');
    await WebBrowser.openBrowserAsync(urlAssistido(item.platform));
  };

  return (
    <Ecra topo={insets.top} titulo={item.author_name || 'Cliente'} subtitulo={`${nomePlataforma(item.platform)}${item.review_date ? ` · ${dataCurta(item.review_date)}` : ''}`}>
      <Cartao style={{ gap: 6 }}>
        <Text style={{ color: colors.destaque, fontSize: 18 }} accessibilityLabel={e.falado}>{e.visivel}</Text>
        <Text>{item.review_text || 'Avaliação sem texto.'}</Text>
        {item.establishment_name ? <Text style={{ fontSize: 12, color: colors.textoSecundario }}>{item.establishment_name}</Text> : null}
      </Cartao>

      <Text style={{ fontSize: 13, color: colors.textoSecundario }} accessibilityRole="header">Resposta · {ROTULO_ESTADO[estado]}</Text>

      {item.external_response_text && !item.response_id ? (
        <Cartao><Text>{item.external_response_text}</Text></Cartao>
      ) : estado === 'por-responder' ? (
        <Botao titulo="Gerar resposta com IA" onPress={gerar} aCarregar={ocupado === 'gerar'} />
      ) : (
        <>
          <TextInput
            accessibilityLabel="Texto da resposta"
            editable={editavel && !ocupado}
            multiline
            value={texto}
            onChangeText={setTexto}
            style={{ minHeight: 160, textAlignVertical: 'top', backgroundColor: '#FFFFFF', borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }}
          />
          {estado === 'rascunho' ? (
            <View style={{ gap: espaco.sm }}>
              <Botao titulo="Aprovar resposta" onPress={aprovar} aCarregar={ocupado === 'aprovar'} />
              <Botao titulo="Refazer" variante="contorno" onPress={refazer} aCarregar={ocupado === 'refazer'} />
            </View>
          ) : null}
          {estado === 'aprovada' && modo !== 'assisted' ? (
            <Botao titulo={`Publicar no ${nomePlataforma(item.platform)}`} onPress={() => publicar(false)} aCarregar={ocupado === 'publicar'} />
          ) : null}
          {estado === 'aprovada' && modo === 'assisted' ? (
            <View style={{ gap: espaco.sm }}>
              <Text style={{ fontSize: 13, color: colors.textoSecundario }}>
                {nomePlataforma(item.platform)} não deixa publicar pela app: copie a resposta, cole-a na plataforma e depois marque como publicada.
              </Text>
              <Botao titulo={`Copiar resposta e abrir ${nomePlataforma(item.platform)}`} onPress={copiarEAbrir} />
              <Botao titulo="Já publiquei" variante="contorno" onPress={() => publicar(true)} aCarregar={ocupado === 'publicar'} />
            </View>
          ) : null}
        </>
      )}

      {aviso ? <Text accessibilityLiveRegion="polite" style={{ color: colors.marca }}>{aviso}</Text> : null}
    </Ecra>
  );
}

function Ecra({ topo, titulo, subtitulo, children }: { topo: number; titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ backgroundColor: colors.marca, paddingTop: topo + espaco.sm, paddingBottom: 14, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} hitSlop={12} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 24 }}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 20 }} accessibilityRole="header" numberOfLines={1}>{titulo}</Text>
          {subtitulo ? <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginTop: 2 }}>{subtitulo}</Text> : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: espaco.lg, gap: espaco.md }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
