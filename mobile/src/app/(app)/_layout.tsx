import { useAuth } from '@clerk/expo';
import * as Notifications from 'expo-notifications';
import { Redirect, router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';

import { colors } from '@/theme';
import { Administracao } from '@/components/administracao';
import { demoAtual } from '@/lib/demo';
import { linguaAtual, t } from '@/lib/i18n';
import { usePapel } from '@/lib/papel';
import { useAparencia } from '@/lib/preferencias';
import { useApi } from '@/lib/api';
import { atualizarLinguaNotificacoes } from '@/lib/push';
import { destinoDaNotificacao } from '@/lib/push-destino';

export default function AppLayout() {
  useAparencia();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const api = useApi();
  const papel = usePapel(userId);
  const demo = demoAtual();

  // As notificações chegam na língua da app: ao abrir, e quando a língua muda, volta a enviá-la.
  useEffect(() => {
    if (isSignedIn) atualizarLinguaNotificacoes(api);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, linguaAtual()]);

  // RJ-11.4: tocar numa notificação abre a avaliação (uma) ou a Caixa de entrada (várias),
  // também com a app fechada. A última resposta é limpa depois de usada: sem isso, voltar a
  // entrar na conta reabria a mesma avaliação.
  useEffect(() => {
    if (!isSignedIn) return;
    const abrir = (r: Notifications.NotificationResponse) => {
      Notifications.clearLastNotificationResponse();
      router.navigate(destinoDaNotificacao(r.notification.request.content.data) as Href);
    };
    const ultima = Notifications.getLastNotificationResponse();
    if (ultima) abrir(ultima);
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, [isSignedIn]);

  if (!isLoaded) return null;
  if (!isSignedIn) return <Redirect href="/sign-in" />;

  if (!papel) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.fundo }}>
        <ActivityIndicator color={colors.marca} accessibilityLabel={t('A abrir a conta', 'Opening the account', 'Abriendo la cuenta')} />
      </View>
    );
  }
  // A administração não tem plano nem avaliações: só vê os separadores numa conta de demonstração.
  if (papel === 'administracao' && !demo) return <Administracao />;

  return (
    <NativeTabs key={demo?.userId ?? 'conta'} tintColor={colors.marca} iconColor={{ default: colors.separador, selected: colors.marca }}
      labelStyle={{ default: { color: colors.separador }, selected: { color: colors.marca } }} indicatorColor={colors.separadorAtivo} backgroundColor={colors.cartao}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('Caixa de entrada', 'Inbox', 'Bandeja')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tray.fill" md="inbox" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="social">
        <NativeTabs.Trigger.Label>{t('Redes sociais', 'Social', 'Redes')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sparkles" md="auto_awesome" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="platforms">
        <NativeTabs.Trigger.Label>{t('Plataformas', 'Platforms', 'Plataformas')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="link" md="link" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>{t('Definições', 'Settings', 'Ajustes')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
