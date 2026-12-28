import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FotoSofia } from '@/components/sofia';
import { Botao, CartaoAvaliacao, Text, useTopo } from '@/components/ui';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { colors, espaco, raio } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('guia');

function Exemplo({ resposta }: { resposta?: boolean }) {
  return (
    <View style={{ alignSelf: 'stretch', gap: espaco.md }}>
      <View style={{ backgroundColor: colors.cartao, borderRadius: raio.cartao, padding: 14, gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>Joana Lopes</Text><Text style={{ color: colors.destaque }}>★★★★★</Text></View>
        <Text>{t('«O melhor pastel de nata de Belém.»', '“The best custard tart in Belém.”', '«El mejor pastel de nata de Belém.»')}</Text>
      </View>
      {resposta ? (
        <View style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.iniciais, borderRadius: raio.cartao, borderBottomRightRadius: 2, padding: 14 }}>
          <Text style={{ color: colors.iniciaisTexto }}>{t('Muito obrigado, Joana! Esperamos por si em breve.', 'Thank you so much, Joana! See you soon.', '¡Muchas gracias, Joana! Le esperamos pronto.')}</Text>
        </View>
      ) : null}
    </View>
  );
}

// Maqueta 1B (aprovada a 23/12/2026): quatro cartões, depois de aceitar os Termos. Volta a abrir-se em Definições.
export default function Guia() {
  useAparencia();
  const topo = useTopo();
  const { bottom } = useSafeAreaInsets();
  const [n, setN] = useState(0);
  const cartoes: { titulo: string; texto: string; imagem: ReactNode }[] = [
    { titulo: t('As avaliações chegam aqui', 'Your reviews arrive here', 'Las reseñas llegan aquí'), imagem: <Exemplo />,
      texto: t('Ligue o Google uma vez. De hora a hora, das 8h às 22h, as avaliações novas aparecem na Caixa de entrada.', 'Connect Google once. Every hour, from 8 am to 10 pm, new reviews appear in the Inbox.', 'Conecte Google una vez. Cada hora, de 8 a 22 h, las reseñas nuevas aparecen en la Bandeja de entrada.') },
    { titulo: t('A IA escreve, você decide', 'AI writes, you decide', 'La IA escribe, usted decide'), imagem: <Exemplo resposta />,
      texto: t('Peça a resposta, reveja-a e mude o que quiser. Só é publicada quando a aprovar.', 'Ask for the reply, review it and change what you want. It is only posted when you approve it.', 'Pida la respuesta, revísela y cambie lo que quiera. Solo se publica cuando la apruebe.') },
    { titulo: t('De um elogio a uma publicação', 'From praise to a post', 'De un elogio a una publicación'), imagem: <CartaoAvaliacao rating={5} quote={t('O melhor pastel de nata de Belém.', 'The best custard tart in Belém.', 'El mejor pastel de nata de Belém.')} signature="Joana L." largura={200} />,
      texto: t('Transforme uma boa avaliação numa publicação para as suas redes, já com texto e imagem. A partir do plano Essencial.', 'Turn a good review into a post for your networks, with text and image ready. From the Essencial plan.', 'Convierta una buena reseña en una publicación para sus redes, con texto e imagen. A partir del plan Essencial.') },
    { titulo: t('A Sofia ajuda', 'Sofia helps', 'Sofia ayuda'), imagem: <FotoSofia tamanho={150} />,
      texto: t('Carregue na fotografia dela, no cimo, para tirar dúvidas e saber o que falta. É uma assistente de inteligência artificial e pode enganar-se.', 'Tap her photo at the top to ask questions and see what is missing. She is an artificial intelligence assistant and can make mistakes.', 'Toque su foto, arriba, para resolver dudas y saber qué falta. Es una asistente de inteligencia artificial y puede equivocarse.') },
  ];
  const c = cartoes[n];
  const ultimo = n === cartoes.length - 1;
  // O VoiceOver não lê sozinho o cartão novo (no Android, a accessibilityLiveRegion lê).
  const seguinte = () => {
    const p = cartoes[n + 1];
    setN(n + 1);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${p.titulo}. ${p.texto}`);
  };
  const fechar = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: colors.fundo }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ backgroundColor: colors.cabecalho, paddingTop: topo + espaco.sm, paddingHorizontal: espaco.xl, paddingBottom: espaco.xl, minHeight: 330 }}>
          <Pressable accessibilityRole="button" onPress={fechar} style={{ alignSelf: 'flex-end', minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end' }}>
            <Text style={{ color: '#FFFFFF' }}>{t('Saltar', 'Skip', 'Saltar')}</Text>
          </Pressable>
          {/* A imagem é um exemplo: o texto por baixo diz o mesmo. */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{c.imagem}</View>
        </View>
        <View accessibilityLiveRegion="polite" style={{ padding: espaco.xl, gap: espaco.md }}>
          <Text accessibilityRole="header" style={{ fontSize: 24, textAlign: 'center' }}>{c.titulo}</Text>
          <Text style={{ textAlign: 'center', lineHeight: 24 }}>{c.texto}</Text>
        </View>
      </ScrollView>
      <View style={{ padding: espaco.xl, paddingBottom: espaco.xl + bottom, gap: espaco.lg }}>
        <View accessible accessibilityLabel={t(`Cartão ${n + 1} de ${cartoes.length}`, `Card ${n + 1} of ${cartoes.length}`, `Tarjeta ${n + 1} de ${cartoes.length}`)} style={{ flexDirection: 'row', justifyContent: 'center', gap: espaco.sm }}>
          {cartoes.map((x, i) => <View key={x.titulo} style={{ width: i === n ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: i === n ? colors.bordaMarca : colors.linha }} />)}
        </View>
        <Botao titulo={ultimo ? t('Começar', 'Start', 'Empezar') : t('Seguinte', 'Next', 'Siguiente')} onPress={() => (ultimo ? fechar() : seguinte())} />
      </View>
    </View>
  );
}
