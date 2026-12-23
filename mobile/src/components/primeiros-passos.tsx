import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Botao, Cartao, Icone, Text } from '@/components/ui';
import { useApi } from '@/lib/api';
import { t } from '@/lib/i18n';
import { perfilFeito, type PerfilNegocio } from '@/lib/passos';
import { useAparencia } from '@/lib/preferencias';
import { tokenGuardado } from '@/lib/push';
import { colors, espaco } from '@/theme';

// Maqueta 1C (aprovada a 23/12/2026): enquanto a caixa estiver vazia. Cada passo abre o ecrã certo; com os quatro feitos, a lista sai.
export function PrimeirosPassos() {
  useAparencia();
  const api = useApi();
  const [feito, setFeito] = useState<{ google: boolean; perfil: boolean; avisos: boolean } | null>(null);
  useFocusEffect(useCallback(() => {
    let ativo = true;
    Promise.all([
      api<{ google?: { connected?: boolean } }>('/platforms/status').then((s) => !!s?.google?.connected),
      api<PerfilNegocio>('/business-profile').then(perfilFeito),
      tokenGuardado().then((x) => !!x).catch(() => false),
    ]).then(([google, perfil, avisos]) => { if (ativo) setFeito({ google, perfil, avisos }); }).catch(() => undefined);
    return () => { ativo = false; };
  }, [api]));

  const passos: { feito: boolean; titulo: string; detalhe?: string; acao?: string; rota?: Href }[] = feito ? [
    { feito: true, titulo: t('Criar a conta', 'Create the account', 'Crear la cuenta') },
    { feito: feito.google, titulo: t('Ligar o Google', 'Connect Google', 'Conectar Google'), detalhe: t('As avaliações passam a chegar sozinhas.', 'Reviews start arriving by themselves.', 'Las reseñas llegan solas.'), acao: t('Ligar', 'Connect', 'Conectar'), rota: '/platforms' },
    { feito: feito.perfil, titulo: t('Dizer como fala o seu negócio', 'Say how your business talks', 'Decir cómo habla su negocio'), detalhe: t('A IA escreve no seu tom.', 'The AI writes in your tone.', 'La IA escribe en su tono.'), acao: t('Abrir', 'Open', 'Abrir'), rota: '/negocio' },
    { feito: feito.avisos, titulo: t('Ligar as notificações', 'Turn on notifications', 'Activar las notificaciones'), detalhe: t('Um aviso quando chega uma avaliação.', 'A notice when a review arrives.', 'Un aviso cuando llega una reseña.'), acao: t('Ligar', 'Turn on', 'Activar'), rota: '/settings' },
  ] : [];
  const n = passos.filter((p) => p.feito).length;

  return (
    <View style={{ gap: espaco.lg }}>
      {passos.length && n < passos.length ? (
        <Cartao style={{ paddingBottom: 4 }}>
          <Text accessibilityRole="header" style={{ fontSize: 17 }}>{t('Comece por aqui', 'Start here', 'Empiece por aquí')}</Text>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 6, borderRadius: 3, backgroundColor: colors.linha, marginTop: espaco.md, marginBottom: 6 }}>
            <View style={{ width: `${(n / passos.length) * 100}%`, height: 6, borderRadius: 3, backgroundColor: colors.bordaMarca }} />
          </View>
          <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t(`${n} de ${passos.length} passos`, `${n} of ${passos.length} steps`, `${n} de ${passos.length} pasos`)}</Text>
          {passos.map((p, i) => (
            <Pressable key={p.titulo} accessible accessibilityRole={p.feito ? undefined : 'button'} onPress={p.feito || !p.rota ? undefined : () => router.navigate(p.rota as Href)}
              accessibilityLabel={`${p.titulo}. ${p.feito ? t('Feito', 'Done', 'Hecho') : p.detalhe}`} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: 9, borderBottomWidth: i === passos.length - 1 ? 0 : 1, borderColor: colors.linha }}>
              <Icone tamanho={24} cor={p.feito ? colors.sucesso : colors.textoSecundario} nome={p.feito ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'circle', android: 'radio_button_unchecked' }} />
              <View style={{ flex: 1 }}>
                <Text style={p.feito ? { color: colors.textoSecundario, textDecorationLine: 'line-through' } : undefined}>{p.titulo}</Text>
                {p.feito || !p.detalhe ? null : <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{p.detalhe}</Text>}
              </View>
              {p.feito ? null : <Text style={{ color: colors.marca }}>{p.acao}</Text>}
            </Pressable>
          ))}
        </Cartao>
      ) : null}
      <Text style={{ color: colors.textoSecundario, textAlign: 'center' }}>{t('Ainda não há avaliações. Pode escrever uma à mão para experimentar.', 'No reviews yet. You can add one by hand to try it out.', 'Aún no hay reseñas. Puede escribir una a mano para probar.')}</Text>
      <Botao variante="contorno" icone={{ ios: 'pencil', android: 'edit' }} titulo={t('Escrever uma avaliação', 'Add a review', 'Escribir una reseña')} onPress={() => router.push('/escrever')} />
    </View>
  );
}
