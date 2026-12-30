import { useAuth } from '@clerk/expo';
import { Redirect, router, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FotoSofia } from '@/components/sofia';
import { Botao, Icone, Text, useTopo } from '@/components/ui';
import { SITE_URL, useApi } from '@/lib/api';
import { epocaAtual } from '@/lib/epoca-conta';
import { textoDoErro } from '@/lib/errors';
import { linguaAtual, t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { aPensarAgora, avisosAtuais, conversaAtual, definirConversa, destinoDaSofia, historico, marcarAvisosLidos, novaFala, perguntas, rotuloDestino, type Destino, type Fala, type Proposta } from '@/lib/sofia';
import { colors, espaco, fonte, raio } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('sofia');

const ESPERA_MS = 60_000;

// Maqueta 2C (aprovada a 23/12/2026): a mesma Sofia do site. Vê os dados da conta, avisa e propõe; nada muda sem um toque.
export default function Sofia() {
  useAparencia();
  const { isLoaded, isSignedIn } = useAuth();
  const api = useApi();
  const topo = useTopo();
  const { bottom } = useSafeAreaInsets();
  const falas = conversaAtual();
  const aPensar = aPensarAgora();
  const [texto, setTexto] = useState('');
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const avisos = avisosAtuais();
  useEffect(() => { marcarAvisosLidos(); }, [avisos.length]);

  const perguntar = async (pergunta: string) => {
    const p = pergunta.trim();
    if (!p || aPensarAgora()) return;
    const antes = conversaAtual();
    const desde = epocaAtual();
    definirConversa([...antes, novaFala({ de: 'pessoa', texto: p })], true);
    setTexto('');
    let resposta: Omit<Fala, 'id'>;
    // O servidor responde em 50 s. Numa rede que cai a meio, o Android esperava sem fim e a conversa ficava presa.
    const parar = new AbortController();
    const relogio = setTimeout(() => parar.abort(), ESPERA_MS);
    try {
      const r = await api<{ response?: string; proposals?: Proposta[] }>('/sofia/chat', { method: 'POST', signal: parar.signal, body: JSON.stringify({ message: p, history: historico(antes), language: linguaAtual(), client: `app-${Platform.OS}` }) });
      resposta = { de: 'sofia', texto: r.response || t('Não consegui responder a isso. Pode reformular?', 'I could not answer that. Could you rephrase it?', 'No he podido responder a eso. ¿Puede reformularlo?'), propostas: r.proposals ?? [] };
    } catch (e) {
      resposta = { de: 'sofia', erro: true, texto: textoDoErro(e, t('Não consegui ligar-me agora. Tente outra vez daqui a pouco.', 'I could not connect right now. Try again in a moment.', 'No he podido conectarme ahora. Inténtelo de nuevo en un momento.')) };
    } finally { clearTimeout(relogio); }
    if (desde !== epocaAtual()) return; // a conta mudou durante a resposta
    definirConversa([...conversaAtual(), novaFala(resposta)]);
    AccessibilityInfo.announceForAccessibility(`Sofia: ${resposta.texto}`);
  };
  const abrir = (d: Destino) => {
    if (d.rota) { if (router.canDismiss()) router.dismissAll(); router.navigate(d.rota as Href); }
    else if (d.url) Linking.openURL(d.url).catch(() => undefined);
    else WebBrowser.openBrowserAsync(SITE_URL);
  };

  if (isLoaded && !isSignedIn) return <Redirect href="/sign-in" />;
  const boasVindas = t('Olá! Sou a Sofia, uma assistente de inteligência artificial, e posso enganar-me. Para falar com a equipa: geral@responderja.pt.', 'Hi! I am Sofia, an artificial intelligence assistant, and I can make mistakes. To talk to the team: geral@responderja.pt.', '¡Hola! Soy Sofia, una asistente de inteligencia artificial, y puedo equivocarme. Para hablar con el equipo: geral@responderja.pt.');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior="padding">
      <View style={{ backgroundColor: colors.cabecalho, paddingTop: topo + espaco.sm, paddingBottom: 14, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Voltar', 'Back', 'Volver')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={12} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 24 }}>‹</Text>
        </Pressable>
        <FotoSofia tamanho={44} />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 20 }}>Sofia</Text>
          <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginTop: 2 }}>{t('Assistente de inteligência artificial', 'Artificial intelligence assistant', 'Asistente de inteligencia artificial')}</Text>
        </View>
      </View>

      <ScrollView ref={lista} style={{ flex: 1 }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => { if (falas.length) lista.current?.scrollToEnd({ animated: true }); }}>
        {avisos.map((a) => {
          const d = destinoDaSofia(a.destination, Platform.OS);
          return (
            <View key={a.id} style={{ flexDirection: 'row', gap: espaco.md, padding: 14, borderRadius: raio.cartao, borderWidth: 1, backgroundColor: colors.faixa, borderColor: colors.faixaLinha }}>
              <Icone nome={{ ios: 'bell.fill', android: 'notifications' }} cor={colors.faixaTexto} tamanho={20} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, color: colors.faixaTexto }}>{a.text}</Text>
                {d ? (
                  <Pressable accessibilityRole="button" onPress={() => abrir(d)} style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Text style={{ fontSize: 14, color: colors.faixaTexto, textDecorationLine: 'underline' }}>{rotuloDestino(d)}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
        <Balao de="sofia" texto={boasVindas} />
        {falas.map((f) => (
          <Balao key={f.id} de={f.de} texto={f.texto}>
            {(f.propostas ?? []).map((p, i) => {
              const d = p.kind === 'navigate' ? destinoDaSofia(p.tab, Platform.OS) : null;
              return d ? <Botao key={i} titulo={rotuloDestino(d)} onPress={() => abrir(d)} style={{ marginTop: espaco.sm, paddingHorizontal: espaco.md }} /> : null;
            })}
          </Balao>
        ))}
        {aPensar ? <ActivityIndicator style={{ alignSelf: 'flex-start', marginLeft: espaco.md }} color={colors.marca} accessibilityLabel={t('A Sofia está a escrever', 'Sofia is typing', 'Sofia está escribiendo')} /> : null}
        {!falas.length ? (
          <View style={{ gap: espaco.sm, alignItems: 'flex-start' }}>
            {perguntas().map((p) => (
              <Pressable key={p} accessibilityRole="button" onPress={() => perguntar(p)} style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.cartao }}>
                <Text style={{ fontSize: 14 }}>{p}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: espaco.sm, padding: espaco.md, paddingBottom: espaco.md + bottom, borderTopWidth: 1, borderColor: colors.linha, backgroundColor: colors.cartao }}>
        <TextInput accessibilityLabel={t('Pergunta para a Sofia', 'Question for Sofia', 'Pregunta para Sofia')} placeholder={t('Pergunte algo…', 'Ask something…', 'Pregunte algo…')} placeholderTextColor={colors.textoSecundario}
          value={texto} onChangeText={setTexto} multiline maxLength={2000}
          style={{ flex: 1, minHeight: 48, maxHeight: 120, borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.fundo, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonte, fontSize: 16, color: colors.texto }} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Enviar', 'Send', 'Enviar')} accessibilityState={{ disabled: !texto.trim() || aPensar }} onPress={() => perguntar(texto)}
          style={{ minHeight: 48, width: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fundoMarca, opacity: texto.trim() && !aPensar ? 1 : 0.5 }}>
          <Icone nome={{ ios: 'paperplane.fill', android: 'send' }} cor="#FFFFFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Balao({ de, texto, children }: { de: Fala['de']; texto: string; children?: ReactNode }) {
  const minha = de === 'pessoa';
  return (
    <View style={{ alignSelf: minha ? 'flex-end' : 'flex-start', maxWidth: '88%', padding: 14, borderRadius: 16, borderTopRightRadius: minha ? 2 : 16, borderTopLeftRadius: minha ? 16 : 2, borderWidth: minha ? 0 : 1, borderColor: colors.linha, backgroundColor: minha ? colors.fundoMarca : colors.cartao }}>
      <Text selectable style={{ lineHeight: 23, color: minha ? '#FFFFFF' : colors.texto }}>{texto}</Text>
      {children}
    </View>
  );
}
