import { router } from 'expo-router';
import { Image, Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import { avisosPorLer } from '@/lib/sofia';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { fundoPerigo } from '@/theme';

/** A mesma fotografia do site. Guardada na app: aparece sem rede e sem pedidos a outros servidores. */
export function FotoSofia({ tamanho }: { tamanho: number }) {
  return <Image accessibilityElementsHidden importantForAccessibility="no" source={require('../../assets/images/sofia.jpg')} style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, borderWidth: 2, borderColor: '#FFFFFF' }} />;
}

/** No cimo dos quatro separadores de cliente. O número são os avisos por ler. */
export function BotaoSofia() {
  useAparencia();
  const n = avisosPorLer();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/sofia')} style={{ minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel={n ? t(`Falar com a Sofia, assistente de IA. ${n} ${n === 1 ? 'aviso' : 'avisos'} por ler`, `Talk to Sofia, AI assistant. ${n} unread ${n === 1 ? 'notice' : 'notices'}`, `Hablar con Sofia, asistente de IA. ${n} ${n === 1 ? 'aviso' : 'avisos'} sin leer`)
        : t('Falar com a Sofia, assistente de IA', 'Talk to Sofia, AI assistant', 'Hablar con Sofia, asistente de IA')}>
      <FotoSofia tamanho={42} />
      {n ? (
        <View style={{ position: 'absolute', top: 0, right: 0, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: fundoPerigo, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 12 }}>{n}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
