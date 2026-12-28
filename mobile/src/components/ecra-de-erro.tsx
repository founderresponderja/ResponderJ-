import { router, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Linking, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Botao, Cartao, Icone, Text } from '@/components/ui';
import { demoAtual } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { registarErro } from '@/lib/registar-erro';
import { colors, espaco } from '@/theme';

// Ecrã de erro (maqueta aprovada a 28/12/2026), como no site. Antes, um erro ao desenhar fechava a app.
// Cada ecrã exporta o seu como `ErrorBoundary`, o nome que o expo-router procura.

const EMAIL_EQUIPA = 'geral@responderja.pt';

function CartaoDeErro({ titulo, texto, children }: { titulo: string; texto: ReactNode; children: ReactNode }) {
  useAparencia();
  const { top, bottom } = useSafeAreaInsets();
  // No iPhone o VoiceOver não lê sozinho um texto com «alert» (ver TextoErro); no Android a liveRegion chega.
  useEffect(() => { if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(titulo); }, [titulo]);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: espaco.lg, paddingTop: top + espaco.lg, paddingBottom: bottom + espaco.lg }}>
      <Cartao style={{ padding: espaco.xl, gap: espaco.md }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iniciais }}>
          <Icone nome={{ ios: 'exclamationmark.triangle', android: 'warning' }} cor={colors.iniciaisTexto} tamanho={26} />
        </View>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{ fontSize: 18, lineHeight: 24 }}>{titulo}</Text>
        <Text style={{ fontSize: 15, lineHeight: 22, color: colors.textoSecundario }}>{texto}</Text>
        {children}
      </Cartao>
    </ScrollView>
  );
}

const SEPARADORES = ['inicio', 'bugs', 'demonstracao', 'social', 'platforms', 'settings'];

/**
 * A. Falhou um ecrã: os separadores continuam a funcionar. Cada ecrã diz o seu nome, porque o usePathname dá o ecrã que está
 * à vista e não o que falhou (o mesmo erro ia para «Saúde» outra vez a cada mudança de ecrã; revisão do #235).
 */
export const ecraDeErro = (ecra: string) => function EcraDeErro({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { registarErro(error, ecra); }, [error]);
  return (
    <CartaoDeErro
      titulo={t('Não foi possível mostrar este ecrã', 'This screen could not be shown', 'No se pudo mostrar esta pantalla')}
      texto={t(
        'A falha é nossa e já ficou registada. O que estava guardado não se perdeu. O texto que ainda não tinha guardado pode ter-se perdido.',
        'This is our fault and it has been logged. Everything you had saved is safe. Text you had not saved yet may be lost.',
        'El fallo es nuestro y ya ha quedado registrado. Lo que estaba guardado no se ha perdido. El texto que aún no había guardado puede haberse perdido.',
      )}>
      <Botao titulo={t('Tentar novamente', 'Try again', 'Intentar de nuevo')} onPress={() => { void retry(); }} />
      {/* Na demonstração não se reporta (como nas Definições): ficava em nome da conta de demonstração. */}
      {ecra === 'reportar' || demoAtual() ? null : (
        <Botao titulo={t('Reportar o erro', 'Report the problem', 'Informar del error')} variante="contorno" onPress={() => router.push({ pathname: '/reportar', params: { ecra } })} />
      )}
      {/* Os ecrãs abertos por cima dos separadores não têm menu: sem isto, no iPhone, não havia saída. */}
      {SEPARADORES.includes(ecra) ? null : (
        <Botao titulo={t('Voltar', 'Back', 'Volver')} variante="contorno" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      )}
    </CartaoDeErro>
  );
};

/** B. Falhou a app inteira, ou a entrada: não há sessão nem separadores com que contar. */
export function ErroDaApp({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { registarErro(error, 'inteira'); }, [error]);
  return (
    <CartaoDeErro
      titulo={t('Algo correu mal', 'Something went wrong', 'Algo ha ido mal')}
      texto={<>
        {t('A falha é nossa e já ficou registada. Tente novamente. Se continuar, escreva-nos para', 'This is our fault and it has been logged. Please try again. If it keeps happening, write to us at', 'El fallo es nuestro y ya ha quedado registrado. Inténtelo de nuevo. Si continúa, escríbanos a')}{' '}
        <Text accessibilityRole="link" onPress={() => { Linking.openURL(`mailto:${EMAIL_EQUIPA}`).catch(() => undefined); }}
          style={{ fontSize: 15, color: colors.marca, textDecorationLine: 'underline' }}>{EMAIL_EQUIPA}</Text>.
      </>}>
      <Botao titulo={t('Tentar novamente', 'Try again', 'Intentar de nuevo')} onPress={() => { void retry(); }} />
    </CartaoDeErro>
  );
}
