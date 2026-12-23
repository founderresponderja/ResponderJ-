import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icone, Text } from '@/components/ui';
import { mudarDemo } from '@/lib/conta';
import { demoAtual } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { colors, espaco } from '@/theme';

/** Maqueta 6C: por cima de todos os ecrãs enquanto a administração vê a app como cliente. */
export function FaixaDemo() {
  useAparencia();
  const { top } = useSafeAreaInsets();
  const demo = demoAtual();
  if (!demo) return null;
  const sair = () => {
    if (router.canDismiss()) router.dismissAll(); // fecha a avaliação ou o post da demonstração
    mudarDemo(null);
  };
  return (
    <View style={{ backgroundColor: colors.faixa, paddingTop: top, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', gap: espaco.sm, borderBottomWidth: 1, borderColor: colors.faixaLinha }}>
      <Icone nome={{ ios: 'eye.fill', android: 'visibility' }} cor={colors.faixaTexto} tamanho={20} />
      <Text style={{ flex: 1, fontSize: 14, color: colors.faixaTexto }}>{t(`A ver como ${demo.label}`, `Viewing as ${demo.label}`, `Viendo como ${demo.label}`)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Sair da demonstração', 'Leave the demo', 'Salir de la demostración')} onPress={sair} style={{ minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end' }}>
        <Text style={{ color: colors.faixaTexto, textDecorationLine: 'underline' }}>{t('Sair', 'Exit', 'Salir')}</Text>
      </Pressable>
    </View>
  );
}
