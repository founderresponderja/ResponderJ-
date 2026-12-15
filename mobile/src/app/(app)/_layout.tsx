import { useAuth } from '@clerk/expo';
import * as Notifications from 'expo-notifications';
import { Redirect, router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { NativeTabs } from 'expo-router/native-tabs';

import { colors } from '@/theme';
import { t } from '@/lib/i18n';
import { useApi } from '@/lib/api';
import { atualizarLinguaNotificacoes } from '@/lib/push';
import { destinoDaNotificacao } from '@/lib/push-destino';

export default function AppLayout() {
  const { isLoaded, isSignedIn } = useAuth();
  const api = useApi();

  // As notificações chegam na língua do telemóvel: ao abrir a app volta a enviar a língua atual.
  useEffect(() => {
    if (isSignedIn) atualizarLinguaNotificacoes(api);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]);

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

  return (
    <NativeTabs tintColor={colors.marca} backgroundColor="#FFFFFF">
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
