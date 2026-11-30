import { useAuth } from '@clerk/expo';
import * as Notifications from 'expo-notifications';
import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { NativeTabs } from 'expo-router/native-tabs';

import { colors } from '@/theme';

export default function AppLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  // RJ-11.4: tocar numa notificação abre a Caixa de entrada (também com a app fechada).
  useEffect(() => {
    if (!isSignedIn) return;
    const abrir = () => router.navigate('/');
    if (Notifications.getLastNotificationResponse()) abrir();
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, [isSignedIn]);

  if (!isLoaded) return null;
  if (!isSignedIn) return <Redirect href="/sign-in" />;

  return (
    <NativeTabs tintColor={colors.marca} backgroundColor="#FFFFFF">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Caixa de entrada</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tray.fill" md="inbox" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="platforms">
        <NativeTabs.Trigger.Label>Plataformas</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="link" md="link" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Definições</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
